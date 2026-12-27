import asyncio
import inspect
import logging
import re
import time
from typing import Any
from urllib.parse import urljoin
import pyotp

from app.engine.browser.session import BrowserSession
from app.modules.flows.auth.strategies.base import AuthAttempt, AuthResult
from app.modules.flows.auth.verifier import AuthReasonCode, verify_authenticated
from app.modules.product_graph.schemas import AuthCapability

logger = logging.getLogger(__name__)


class OTPStrategy:
    """Authenticates via One-Time-Password (TOTP) or email OTP codes (§Prompt B)."""

    async def execute(
        self,
        capability: AuthCapability,
        browser: BrowserSession,
        credential: Any,
        execution_id: str | None = None,
        event_recorder: Any | None = None,
    ) -> AuthResult:
        login_url = capability.login_url or "/login"
        t0 = time.monotonic()
        step_id = f"auth:{capability.name}:attempt_1"

        evidence: list[dict[str, Any]] = [
            {
                "type": "event_log",
                "title": "OTP authentication executed",
                "purpose": "auth_attempt",
                "step_id": step_id,
                "metadata": {"url": login_url, "strategy": "otp"},
            }
        ]

        page = browser.page
        if not page:
            return AuthResult(
                success=False,
                failure_reason="Browser page is not initialized",
                reason_code=AuthReasonCode.UNKNOWN,
                failure_category="AUTH",
            )

        try:
            # 1. Navigate if needed
            current_url = page.url or ""
            if login_url.startswith("http"):
                if not current_url or current_url != login_url:
                    await browser.navigate(login_url)
            elif login_url and current_url:
                target_abs = urljoin(current_url, login_url)
                if current_url != target_abs and not (login_url == "/" and current_url.rstrip("/").count("/") <= 2):
                    await browser.navigate(target_abs)

            # 2. Derive OTP code: require TOTP secret (pyotp) or email OTP. NO 123456 fallback.
            totp_secret = (
                getattr(credential, "totp_secret", None)
                or getattr(credential, "otp_secret", None)
            )
            email = getattr(credential, "email", None)
            has_explicit_code = hasattr(credential, "otp_code")

            if not totp_secret and not email and not has_explicit_code:
                return AuthResult(
                    success=False,
                    failure_reason="OTP verification requires a TOTP secret or active email mailbox; no code available",
                    reason_code=AuthReasonCode.NEEDS_OTP,
                    failure_category="AUTH",
                    evidence=evidence,
                    attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=False, error="Missing OTP code", duration_ms=int((time.monotonic() - t0) * 1000))],
                )

            async def _safe_loc(sel: str):
                res = page.locator(sel)
                if inspect.isawaitable(res):
                    res = await res
                return res

            async def _safe_count(loc: Any) -> int:
                if not hasattr(loc, "count"):
                    return 0
                c = loc.count()
                if inspect.isawaitable(c):
                    c = await c
                return c

            async def _safe_is_visible(loc: Any) -> bool:
                if not hasattr(loc, "is_visible"):
                    return False
                v = loc.is_visible()
                if inspect.isawaitable(v):
                    v = await v
                return v

            # If OTP field is not immediately visible, check if we need to proceed past a preliminary stage
            async def _find_visible_otp():
                ac = await _safe_loc("input[autocomplete='one-time-code']")
                if await _safe_count(ac) > 0 and await _safe_is_visible(ac.first):
                    return ac.first
                num = await _safe_loc("input[inputmode='numeric']")
                if await _safe_count(num) > 0 and await _safe_is_visible(num.first):
                    return num.first
                for pat in (r"one-time", r"verification", r"authenticator", r"code", r"otp"):
                    lbl = page.get_by_label(re.compile(pat, re.I))
                    if inspect.isawaitable(lbl):
                        lbl = await lbl
                    if await _safe_count(lbl) > 0 and await _safe_is_visible(lbl.first):
                        return lbl.first
                for sel in ("input[name*='otp']", "input[name*='code']", "input[id*='otp']", "input[id*='code']"):
                    el = await _safe_loc(sel)
                    if await _safe_count(el) > 0 and await _safe_is_visible(el.first):
                        return el.first
                return None

            otp_locator = await _find_visible_otp()
            if not otp_locator:
                # Fill any visible preliminary inputs (e.g. email or username/password)
                email_val = getattr(credential, "email", None) or getattr(credential, "username", None) or ""
                pwd_val = getattr(credential, "password", None) or ""

                email_input = await _safe_loc("input[type='email'], input[name='email'], input[name='username']")
                if await _safe_count(email_input) > 0 and await _safe_is_visible(email_input.first):
                    if email_val:
                        val = email_input.first.input_value()
                        if inspect.isawaitable(val):
                            val = await val
                        if not val:
                            fill_call = email_input.first.fill(email_val)
                            if inspect.isawaitable(fill_call):
                                await fill_call

                pwd_input = await _safe_loc("input[type='password']")
                if await _safe_count(pwd_input) > 0 and await _safe_is_visible(pwd_input.first):
                    if pwd_val:
                        val = pwd_input.first.input_value()
                        if inspect.isawaitable(val):
                            val = await val
                        if not val:
                            fill_call = pwd_input.first.fill(pwd_val)
                            if inspect.isawaitable(fill_call):
                                await fill_call

                # Click any continue or send-code button to trigger OTP stage
                trigger_btn = await _safe_loc(
                    "#continueBtn, #sendOtpBtn, button:has-text('Continue'), button:has-text('Send Code'), button:has-text('Send Login Code'), button[type='submit']"
                )
                if await _safe_count(trigger_btn) > 0 and await _safe_is_visible(trigger_btn.first):
                    click_call = trigger_btn.first.click()
                    if inspect.isawaitable(click_call):
                        await click_call
                    await asyncio.sleep(0.3)

            otp_code: str | None = None
            if totp_secret:
                try:
                    otp_code = pyotp.TOTP(totp_secret).now()
                except Exception as e:
                    logger.warning("Failed to compute TOTP from secret: %s", e)

            # If no TOTP secret, attempt temp-mail inbox lookup if email is available
            if not otp_code and email:
                email = credential.email
                try:
                    from app.engine.email.provider import get_temp_email_provider, MailboxHandle
                    temp_mail = get_temp_email_provider()
                    if temp_mail:
                        mailbox_handle = getattr(credential, "mailbox_handle", None) or MailboxHandle(
                            mailbox_id=email, address=email
                        )
                        msg = await temp_mail.wait_for_message(mailbox_handle, timeout_seconds=10.0)
                        if msg:
                            # Search for 6-digit number in subject or body
                            match = re.search(r"\b\d{6}\b", msg.body_text or msg.subject)
                            if match:
                                otp_code = match.group(0)
                except Exception as mail_err:
                    logger.debug("Temp-mail OTP retrieval attempt failed: %s", mail_err)

            # Check if explicit code provided directly in credential
            if not otp_code and hasattr(credential, "otp_code"):
                otp_code = str(credential.otp_code)

            if not otp_code:
                # Invariant 3: No simulated success. Fail-closed without 123456 fallback.
                return AuthResult(
                    success=False,
                    failure_reason="OTP verification requires a TOTP secret or active email mailbox; no code available",
                    reason_code=AuthReasonCode.NEEDS_OTP,
                    failure_category="AUTH",
                    evidence=evidence,
                    attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=False, error="Missing OTP code", duration_ms=int((time.monotonic() - t0) * 1000))],
                )

            # 3. Locate OTP field dynamically by label, autocomplete=one-time-code, inputmode and length
            otp_locator = await _find_visible_otp()

            if not otp_locator:
                # Escalate to agent loop with screenshot if deterministic selectors cannot find field
                if event_recorder:
                    try:
                        ss_bytes = await page.screenshot()
                        event_recorder("auth_escalation_to_agent", {
                            "strategy": "otp",
                            "reason": "Could not locate OTP input field",
                            "url": page.url,
                            "screenshot_size": len(ss_bytes),
                        })
                    except Exception as swallowed:
                        logger.debug("Ignored %s in execute", type(swallowed).__name__)

                return AuthResult(
                    success=False,
                    failure_reason="Could not locate OTP input field on page",
                    reason_code=AuthReasonCode.NEEDS_OTP,
                    failure_category="AUTH",
                    evidence=evidence,
                    attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=False, error="OTP field not found", duration_ms=int((time.monotonic() - t0) * 1000))],
                )

            # 4. Fill OTP and submit
            await otp_locator.fill(otp_code)

            submit_btn = None
            for btn_sel in (
                "#verifyOtpBtn",
                "#verifyEmailOtpBtn",
                "button[type=submit]",
                "input[type=submit]",
                "button:has-text('Verify')",
                "button:has-text('Submit')",
                "button:has-text('Continue')",
                "button:has-text('Log In')",
            ):
                loc = await _safe_loc(btn_sel)
                cnt = await _safe_count(loc)
                for i in range(cnt):
                    item = loc.nth(i)
                    if await _safe_is_visible(item):
                        submit_btn = item
                        break
                if submit_btn:
                    break

            if submit_btn:
                click_call = submit_btn.click()
                if inspect.isawaitable(click_call):
                    await click_call
            else:
                press_call = otp_locator.press("Enter")
                if inspect.isawaitable(press_call):
                    await press_call

            # 5. Wait for the result of the submit (navigation / DOM mutation)
            try:
                await page.wait_for_load_state("domcontentloaded", timeout=4000)
            except Exception as swallowed:
                logger.debug("Ignored %s in execute", type(swallowed).__name__)
            await asyncio.sleep(0.5)

            # 6. Verify authentication through unified verify_authenticated
            is_authed, reason_code = await verify_authenticated(browser, capability)

            if is_authed:
                session_state = await browser.save_session_state()
                return AuthResult(
                    success=True,
                    session_state=session_state,
                    reason_code=AuthReasonCode.SUCCESS,
                    evidence=evidence,
                    attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=True, reason_code=AuthReasonCode.SUCCESS, duration_ms=int((time.monotonic() - t0) * 1000))],
                )
            else:
                return AuthResult(
                    success=False,
                    failure_reason=f"OTP verification failed with reason: {reason_code}",
                    reason_code=reason_code,
                    failure_category="AUTH",
                    evidence=evidence,
                    attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=False, error=reason_code, reason_code=reason_code, duration_ms=int((time.monotonic() - t0) * 1000))],
                )

        except Exception as e:
            logger.error("OTP strategy exception: %s", e)
            return AuthResult(
                success=False,
                failure_reason=str(e),
                reason_code=AuthReasonCode.UNKNOWN,
                failure_category="AUTH",
                evidence=evidence,
                attempts=[AuthAttempt(attempt_number=1, strategy="otp", success=False, error=str(e), duration_ms=int((time.monotonic() - t0) * 1000))],
            )
