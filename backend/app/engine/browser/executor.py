"""Action executor for browser automation.

Orchestrates the action lifecycle: validate → resolve → emit → execute → emit.
"""

import asyncio
import logging
import os
import tempfile
import uuid
from typing import Any

from playwright.async_api import Page

from app.engine.browser.actions import (
    Action,
    ActionExecutionError,
    ActionType,
    ActionValidationError,
    sanitize_for_log,
    validate_action,
)
from app.engine.browser.resolver import (
    AmbiguousTargetError,
    ResolutionStrategy,
    TargetNotFoundError,
    TargetResolver,
)
from app.engine.credentials.store import CredentialStore

logger = logging.getLogger(__name__)

# Bounded retries for transient action failures (flaky APIs, timing, etc.).
MAX_ACTION_RETRIES = 3
RETRY_BACKOFF_BASE_SECONDS = 0.4

# Error types that are transient and worth retrying with backoff.
RETRYABLE_ERROR_TYPES = frozenset({
    "target_not_found",
    "execution_error",
    "network_error",
    "timeout",
    "action_error",
})

# Errors that reflect a problem with the application under test (rather than
# automation timing) and should NOT be retried blindly.
APP_ERROR_TYPES = frozenset({
    "validation_error",
    "credential_error",
    "unsafe_navigation",
})


def classify_error_category(error_type: str, message: str = "") -> str:
    """Classify an action error as 'app' or 'automation'.

    'app' errors indicate a problem with the application under test (bad input,
    rejected credentials, blocked navigation). 'automation' errors indicate the
    automation could not complete the action (target missing, flaky click).
    """
    et = (error_type or "").lower()
    if et in APP_ERROR_TYPES:
        return "app"
    msg = (message or "").lower()
    if any(k in msg for k in ("500", "502", "503", "server error", "internal server")):
        return "app"
    if "credential" in msg or "validation" in et:
        return "app"
    return "automation"


class ActionExecutor:
    """Executes structured browser actions.

    Lifecycle for each action:
        1. Validate action schema
        2. Resolve credential references (if any)
        3. Resolve target to locator
        4. Emit action.started event
        5. Execute browser action
        6. Emit action.completed event
        7. Return result

    On failure: returns structured ActionExecutionError.

    Credentials are NEVER logged, included in event payloads, or exposed in errors.
    """

    def __init__(
        self,
        page: Page,
        event_recorder: Any | None = None,
        credential_store: CredentialStore | None = None,
    ):
        """Initialize the executor.

        Args:
            page: Playwright page to execute actions on.
            event_recorder: Optional callable(event_type, payload) for events.
                If None, events are skipped (useful for testing).
            credential_store: Optional store for credential resolution.
                If None, credential references will fail with a clear error.
        """
        self.page = page
        self.resolver = TargetResolver(page)
        self._event_recorder = event_recorder
        self._credential_store = credential_store or CredentialStore()

    async def execute(
        self,
        raw_action: dict,
        execution_id: uuid.UUID | None = None,
    ) -> dict[str, Any]:
        """Execute a raw action dict.

        Args:
            raw_action: Raw action dictionary from flow steps.
                May contain 'credential_id' to reference stored credentials.
                The credential_id is resolved to actual values before execution.
            execution_id: Optional execution ID for event recording.

        Returns:
            {"success": True, "action": {...}, "result": {...}}
            or {"success": False, "error": {...}}
        """
        # Step 1: Validate
        try:
            if isinstance(raw_action, Action):
                action = raw_action
            else:
                action = validate_action(raw_action)
        except ActionValidationError as e:
            logger.warning("Action validation failed: %s", e)
            return {
                "success": False,
                "error": {
                    "type": "validation_error",
                    "message": str(e),
                    "action_type": e.action_type,
                    "errors": e.errors,
                },
            }

        # Step 2: Resolve credential reference (if present)
        credential_id = raw_action.get("credential_id") if isinstance(raw_action, dict) else getattr(raw_action, "credential_id", None)
        if credential_id:
            credential_field = raw_action.get("credential_field", "password") if isinstance(raw_action, dict) else getattr(raw_action, "credential_field", "password")
            try:
                resolved_value = await self._resolve_credential(
                    credential_id, action, field=credential_field
                )
                if resolved_value is not None:
                    action.value = resolved_value
            except ActionExecutionError as e:
                logger.warning("Credential resolution failed: %s", e.message)
                return {
                    "success": False,
                    "error": {
                        "type": "credential_error",
                        "message": e.message,
                        "action_type": e.action_type,
                        "error_code": e.error_code,
                    },
                }

        action_dict = sanitize_for_log(action.to_dict())
        logger.debug("Executing action: %s", action_dict)

        # Step 3: Emit action.started (never include value/password in payload)
        emit_payload: dict[str, Any] = {
            "action": action.type.value,
            "target": action.target.to_dict(),
        }
        if credential_id:
            emit_payload["credential_id"] = credential_id
        await self._emit(execution_id, "action.started", emit_payload)

        # Step 4: Resolve target (if needed) and execute, with bounded retries.
        locator = None
        result: dict[str, Any] = {}
        actions_needing_target = {
            ActionType.CLICK,
            ActionType.TYPE,
            ActionType.CLEAR,
            ActionType.SELECT,
            ActionType.CHECK,
            ActionType.UNCHECK,
            ActionType.UPLOAD,
        }
        if action.type in actions_needing_target:
            try:
                locator, result = await self._resolve_and_execute_with_retries(action)
            except TargetNotFoundError as e:
                safe_error = _safe_error_message(e)
                logger.warning("Target not found: %s", safe_error)
                category = classify_error_category("target_not_found", safe_error)
                await self._emit(
                    execution_id,
                    "action.failed",
                    {
                        "action": action.type.value,
                        "error": "target_not_found",
                        "message": safe_error,
                        "category": category,
                    },
                )
                return {
                    "success": False,
                    "error": {
                        "type": "target_not_found",
                        "message": safe_error,
                        "action_type": action.type.value,
                        "category": category,
                        "target": action.target.to_dict(),
                    },
                }
            except Exception as e:
                safe_error = _safe_error_message(e)
                logger.warning("Action execution failed: %s", safe_error)
                error_type = getattr(e, "error_code", None) or type(e).__name__
                category = classify_error_category(error_type, safe_error)
                await self._emit(
                    execution_id,
                    "action.failed",
                    {
                        "action": action.type.value,
                        "error": error_type,
                        "message": safe_error,
                        "category": category,
                    },
                )
                return {
                    "success": False,
                    "error": {
                        "type": error_type,
                        "message": safe_error,
                        "action_type": action.type.value,
                        "category": category,
                        "target": action.target.to_dict(),
                    },
                }
        else:
            # Actions without a target (navigate, wait, press, scroll, etc.)
            try:
                result = await self._execute_action(action, None)
            except Exception as e:
                safe_error = _safe_error_message(e)
                logger.warning("Action execution failed: %s", safe_error)
                error_type = getattr(e, "error_code", None) or type(e).__name__
                category = classify_error_category(error_type, safe_error)
                await self._emit(
                    execution_id,
                    "action.failed",
                    {
                        "action": action.type.value,
                        "error": error_type,
                        "message": safe_error,
                        "category": category,
                    },
                )
                return {
                    "success": False,
                    "error": {
                        "type": error_type,
                        "message": safe_error,
                        "action_type": action.type.value,
                        "category": category,
                    },
                }

        # Step 5: Emit action.completed
        await self._emit(
            execution_id,
            "action.completed",
            {"action": action.type.value, "target": action.target.to_dict()},
        )

        logger.debug("Action completed: %s", action_dict)
        return {
            "success": True,
            "action": action_dict,
            "result": result,
        }

    async def _resolve_credential(
        self, credential_id: str, action: Action, field: str = "password"
    ) -> str | None:
        """Resolve a credential reference to a value.

        For 'type' actions with credential_id, returns the credential's password
        or email depending on `field`. The secret is NEVER logged or included in
        payloads.
        """
        try:
            credential = self._credential_store.get(credential_id)
            if field == "email":
                return credential.email
            raw_password = credential.get_password()
            if raw_password and raw_password.startswith("gAAAAA"):
                from app.modules.credentials.crypto import decrypt_credential
                return decrypt_credential(raw_password)
            return raw_password
        except Exception:
            # Never expose credential details in error
            logger.warning("Credential resolution failed for %s", credential_id)
            raise ActionExecutionError(
                action_type=action.type.value,
                message=f"Credential not found: {credential_id}",
                error_code="credential_not_found",
            ) from None

    async def _resolve_target(self, action: Action):
        """Resolve action target to a Playwright Locator with resilient multi-strategy fallback."""
        target = action.target

        # Ranked candidate specifications from most specific to broadest
        candidates: list[tuple[str, dict[str, Any]]] = []
        if target.test_id:
            candidates.append((target.test_id, {"strategy": ResolutionStrategy.TEST_ID}))
        if target.role and target.name:
            candidates.append((target.name, {"role": target.role, "strategy": ResolutionStrategy.ROLE_NAME}))
        if target.label:
            candidates.append((target.label, {"strategy": ResolutionStrategy.LABEL}))
        if target.text:
            candidates.append((target.text, {"strategy": ResolutionStrategy.TEXT}))
        if target.name:
            candidates.append((target.name, {}))
        if target.css:
            candidates.append((target.css, {"strategy": ResolutionStrategy.CSS}))

        # 1. Primary pass: try candidates in prioritized order
        last_ambiguous_err: AmbiguousTargetError | None = None
        for target_val, kwargs in candidates:
            try:
                return await self.resolver.resolve(target_val, **kwargs)
            except AmbiguousTargetError as amb_err:
                last_ambiguous_err = amb_err
                # Attempt first visible element for this candidate
                try:
                    return await self.resolver.resolve_first_visible(target_val, **kwargs)
                except Exception as swallowed:
                    logger.debug("Ignored %s in _resolve_target", type(swallowed).__name__)
            except TargetNotFoundError:
                continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _resolve_target", type(swallowed).__name__)
                continue

        # 2. Resilient fallback pass: unconstrained resolution across any available identifiers
        fallback_targets = [t for t in [target.test_id, target.name, target.text, target.label, target.css] if t]
        for ft in fallback_targets:
            try:
                return await self.resolver.resolve_first_visible(ft)
            except Exception as swallowed:
                logger.debug("Ignored %s in _resolve_target", type(swallowed).__name__)
                continue

        if last_ambiguous_err:
            logger.info(
                "Target resolution ambiguous across all candidates: %s",
                last_ambiguous_err,
            )

        raise TargetNotFoundError(str(target.to_dict()))

    async def _resolve_and_execute_with_retries(
        self, action: Action
    ) -> tuple[Any, dict[str, Any]]:
        """Resolve target and execute the action with bounded retries.

        Transient failures (target not found, flaky click, network blip) are
        retried with exponential backoff up to MAX_ACTION_RETRIES. Non-transient
        errors (validation, credential, unsafe navigation) are returned
        immediately without retry.

        Returns (locator, result) on success, or raises the last error on
        exhaustion so the caller can emit a structured failure.
        """
        last_error: Exception | None = None
        for attempt in range(MAX_ACTION_RETRIES):
            locator = None
            if action.type in {
                ActionType.CLICK, ActionType.TYPE, ActionType.CLEAR,
                ActionType.SELECT, ActionType.CHECK, ActionType.UNCHECK,
                ActionType.UPLOAD,
            }:
                try:
                    locator = await self._resolve_target(action)
                except TargetNotFoundError as e:
                    last_error = e
                    if attempt < MAX_ACTION_RETRIES - 1:
                        await asyncio.sleep(
                            RETRY_BACKOFF_BASE_SECONDS * (2 ** attempt)
                        )
                        continue
                    raise
                except Exception:
                    # Non-target resolution errors: do not retry.
                    raise

            try:
                result = await self._execute_action(action, locator)
                return locator, result
            except Exception as e:
                last_error = e
                error_type = getattr(e, "error_code", None) or type(e).__name__
                if error_type in RETRYABLE_ERROR_TYPES and attempt < MAX_ACTION_RETRIES - 1:
                    await asyncio.sleep(RETRY_BACKOFF_BASE_SECONDS * (2 ** attempt))
                    continue
                raise
        # Unreachable, but satisfy type checkers.
        raise last_error or TargetNotFoundError(str(action.target.to_dict()))

    async def _execute_action(self, action: Action, locator=None) -> dict[str, Any]:
        """Execute the browser action."""
        if action.type == ActionType.NAVIGATE:
            from app.engine.browser.session import _is_safe_url
            if not _is_safe_url(action.value or ""):
                raise ActionValidationError(
                    "navigate",
                    [f"Blocked navigation to unsafe URL: {action.value}"],
                )
            await self.page.goto(action.value, wait_until="domcontentloaded", timeout=45000)
            final_url = self.page.url or ""
            if final_url and not _is_safe_url(final_url):
                raise ActionValidationError(
                    "navigate",
                    [f"Blocked post-redirect navigation to unsafe URL: {final_url}"],
                )
            return {"url": final_url, "title": await self.page.title()}

        elif action.type == ActionType.CLICK:
            try:
                await locator.scroll_into_view_if_needed(timeout=2000)
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)

            # Click immediately without stalling on 5s navigation timeout
            initial_url = self.page.url
            try:
                await locator.click(timeout=3000)
            except Exception:
                try:
                    await locator.click(force=True, timeout=2000)
                except Exception:
                    await locator.dispatch_event("click")

            navigation_occurred = False
            if self.page.url != initial_url:
                navigation_occurred = True
                try:
                    await self.page.wait_for_load_state("domcontentloaded", timeout=3000)
                except Exception as swallowed:
                    logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            else:
                # Brief check for asynchronous URL change triggered by click
                try:
                    await self.page.wait_for_url(lambda u: u != initial_url, timeout=300)
                    navigation_occurred = True
                    await self.page.wait_for_load_state("domcontentloaded", timeout=3000)
                except Exception as swallowed:
                    # Non-navigating click completes quickly without 5s stall
                    logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)

            return {"clicked": True, "navigation": navigation_occurred}

        elif action.type == ActionType.TYPE:
            try:
                await locator.scroll_into_view_if_needed(timeout=2000)
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            try:
                await locator.focus()
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            await locator.fill(action.value or "")
            try:
                await locator.evaluate(
                    "el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            return {"typed": True}

        elif action.type == ActionType.CLEAR:
            try:
                await locator.scroll_into_view_if_needed(timeout=2000)
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            await locator.fill("")
            try:
                await locator.evaluate(
                    "el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }"
                )
            except Exception as swallowed:
                logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
            return {"cleared": True}

        elif action.type == ActionType.SELECT:
            # Try native select first; fall back to click-through for custom
            # date pickers / custom selects that are not real <select> elements.
            try:
                await locator.select_option(action.value)
                return {"selected": action.value}
            except Exception:
                # Click-through: open the select, then click the matching option.
                try:
                    await locator.click()
                    option_locator = self.page.locator(
                        f"[role='option'], li, div.option:has-text('{action.value}')"
                    )
                    count = await option_locator.count()
                    for i in range(count):
                        nth = option_locator.nth(i)
                        try:
                            if await nth.is_visible():
                                txt = (await nth.inner_text()).strip()
                                if txt and action.value in txt:
                                    await nth.click()
                                    return {"selected": action.value, "via": "click_through"}
                        except Exception as swallowed:
                            logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
                            continue
                except Exception as swallowed:
                    logger.debug("Ignored %s in _execute_action", type(swallowed).__name__)
                raise

        elif action.type == ActionType.CHECK:
            await locator.check()
            return {"checked": True}

        elif action.type == ActionType.UNCHECK:
            await locator.uncheck()
            return {"unchecked": True}

        elif action.type == ActionType.UPLOAD:
            file_path = action.value
            if not file_path:
                # Generate a safe, small test file so file-input flows can be
                # exercised without depending on user-provided fixtures.
                file_path = _write_safe_test_file()
            await locator.set_input_files(file_path)
            return {"uploaded": True, "file": os.path.basename(file_path)}

        elif action.type == ActionType.WAIT:
            duration = 1.0
            if action.value:
                try:
                    val = float(action.value)
                    duration = val / 1000.0 if val >= 50.0 else val
                except ValueError:
                    duration = 1.0
            elif action.amount:
                duration = action.amount / 1000.0
            await asyncio.sleep(min(duration, 30.0))
            return {"waited_s": duration}

        elif action.type == ActionType.PRESS:
            await self.page.keyboard.press(action.key)
            return {"pressed": action.key}

        elif action.type == ActionType.SCROLL:
            direction = action.direction or "down"
            amount = action.amount or 500
            delta = amount if direction == "down" else -amount
            await self.page.mouse.wheel(0, delta)
            return {"scrolled": direction, "amount": amount}

        elif action.type == ActionType.BACK:
            await self.page.go_back(wait_until="domcontentloaded")
            return {"url": self.page.url, "title": await self.page.title()}

        elif action.type == ActionType.FORWARD:
            await self.page.go_forward(wait_until="domcontentloaded")
            return {"url": self.page.url, "title": await self.page.title()}

        elif action.type == ActionType.RELOAD:
            await self.page.reload(wait_until="domcontentloaded")
            return {"url": self.page.url, "title": await self.page.title()}

        return {}

    async def _emit(
        self,
        execution_id: uuid.UUID | None,
        event_type: str,
        payload: dict,
    ):
        """Emit an event if recorder is configured."""
        if self._event_recorder and execution_id:
            try:
                await self._event_recorder(execution_id, event_type, payload)
            except Exception as e:
                logger.warning("Failed to emit event %s: %s", event_type, e)


def _safe_error_message(exc: Exception) -> str:
    """Create an error message that never includes sensitive values.

    Replaces any potential password/secret values with masks.
    """
    msg = str(exc)
    # If message contains common password patterns, mask them
    if any(s in msg.lower() for s in ["password", "secret", "credential"]):
        return "An error occurred during action execution"
    return msg


def _write_safe_test_file() -> str:
    """Write a small, safe test file to the OS temp dir for file-input flows.

    Returns the absolute path of the generated file. The file is a tiny PNG-like
    text fixture that is safe to upload and contains no sensitive data.
    """
    content = b"Kova test fixture - safe upload file (1x1 transparent placeholder)"
    fd, path = tempfile.mkstemp(suffix=".png", prefix="kova-upload-")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(content)
    except Exception:
        # If we cannot write, return a path that will surface a clear error.
        return path
    return path
