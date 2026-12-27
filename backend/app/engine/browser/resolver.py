"""Target resolution for browser automation.

Resolves human-readable target specifications to Playwright locators.
Priority order: data-testid → role+name → label → text → CSS selector.
"""

import logging
import re
from enum import Enum
from typing import Any

from playwright.async_api import Locator, Page

logger = logging.getLogger(__name__)


class ResolutionError(Exception):
    """Base error for target resolution failures."""

    pass


class TargetNotFoundError(ResolutionError):
    """Raised when no element matches the target specification."""

    def __init__(self, target: str, strategy: str = ""):
        self.target = target
        self.strategy = strategy
        msg = f"Target not found: {target}"
        if strategy:
            msg += f" (strategy: {strategy})"
        super().__init__(msg)


class AmbiguousTargetError(ResolutionError):
    """Raised when multiple elements match the target specification."""

    def __init__(self, target: str, count: int, selectors: list[str]):
        self.target = target
        self.count = count
        self.selectors = selectors
        super().__init__(
            f"Ambiguous target '{target}': {count} matches found "
            f"({', '.join(selectors[:3])}{'...' if len(selectors) > 3 else ''})"
        )


class ResolutionStrategy(str, Enum):
    """Available resolution strategies in priority order."""

    TEST_ID = "test_id"
    ROLE_NAME = "role_name"
    LABEL = "label"
    TEXT = "text"
    CSS = "css"


class TargetResolver:
    """Resolves target specifications to Playwright Locators.

    Supports multiple resolution strategies with configurable priority.
    Each strategy queries the DOM and returns matching elements.
    The first strategy that finds exactly one match wins.

    Usage:
        resolver = TargetResolver(page)
        locator = await resolver.resolve("email", role="textbox")
        await locator.fill("user@example.com")
    """

    def __init__(self, page: Page):
        self.page = page
        # Records which resolution ladder rung last succeeded (for diagnostics &
        # learned replays). One of the ResolutionStrategy values or "visual".
        self.last_resolution_strategy: str | None = None

    async def resolve(
        self,
        target: str,
        *,
        role: str = "",
        strategy: ResolutionStrategy | None = None,
    ) -> Locator:
        """Resolve a target to a single Playwright Locator.

        Args:
            target: The target value (test ID, name, label, text, or CSS).
            role: Optional ARIA role to narrow role+name resolution.
            strategy: Force a specific strategy. If None, tries all in priority order.

        Returns:
            A Playwright Locator matching exactly one element.

        Raises:
            TargetNotFoundError: No element matches.
            AmbiguousTargetError: Multiple elements match.
        """
        if not target or not target.strip():
            raise TargetNotFoundError(target or "")

        if strategy:
            return await self._resolve_with_strategy(target, role, strategy)

        # Try strategies in priority order
        strategies = [
            (ResolutionStrategy.TEST_ID, self._by_test_id),
            (ResolutionStrategy.ROLE_NAME, self._by_role_name),
            (ResolutionStrategy.LABEL, self._by_label),
            (ResolutionStrategy.TEXT, self._by_text),
            (ResolutionStrategy.CSS, self._by_css),
        ]

        for strat_name, strat_fn in strategies:
            try:
                locator = await strat_fn(target, role)
                count = await locator.count()
                if count == 1:
                    self.last_resolution_strategy = strat_name.value
                    logger.debug(
                        "Resolved '%s' via %s", target, strat_name.value
                    )
                    return locator
                if count > 1:
                    # If only one matching element is visible, prefer it over hidden elements
                    visible_matches = []
                    for idx in range(count):
                        nth_loc = locator.nth(idx)
                        try:
                            if await nth_loc.is_visible():
                                visible_matches.append(nth_loc)
                        except Exception as swallowed:
                            logger.debug("Ignored %s in resolve", type(swallowed).__name__)
                    if len(visible_matches) == 1:
                        self.last_resolution_strategy = strat_name.value
                        logger.debug(
                            "Resolved '%s' via single visible match in %s",
                            target,
                            strat_name.value,
                        )
                        return visible_matches[0]

                    selectors = await self._get_match_details(
                        locator, strat_name
                    )
                    raise AmbiguousTargetError(target, count, selectors)
            except (AmbiguousTargetError):
                raise
            except Exception as swallowed:
                logger.debug("Ignored %s in resolve", type(swallowed).__name__)
                continue

        # Multi-strategy resilient self-healing pass before failing
        try:
            healed = await self._resolve_resilient_fallback(target, role)
            if healed is not None:
                self.last_resolution_strategy = ResolutionStrategy.CSS.value
                logger.info("Resilient self-healing locator resolved '%s'", target)
                return healed
        except AmbiguousTargetError:
            raise
        except Exception as e:
            logger.debug("Resilient fallback attempt encountered: %s", e)

        raise TargetNotFoundError(target)

    async def _resolve_with_strategy(
        self, target: str, role: str, strategy: ResolutionStrategy
    ) -> Locator:
        """Resolve using a specific strategy."""
        strat_map = {
            ResolutionStrategy.TEST_ID: self._by_test_id,
            ResolutionStrategy.ROLE_NAME: self._by_role_name,
            ResolutionStrategy.LABEL: self._by_label,
            ResolutionStrategy.TEXT: self._by_text,
            ResolutionStrategy.CSS: self._by_css,
        }
        strat_fn = strat_map[strategy]
        locator = await strat_fn(target, role)
        count = await locator.count()
        if count == 0:
            raise TargetNotFoundError(target, strategy.value)
        if count > 1:
            visible_matches = []
            for idx in range(count):
                nth_loc = locator.nth(idx)
                try:
                    if await nth_loc.is_visible():
                        visible_matches.append(nth_loc)
                except Exception as swallowed:
                    logger.debug("Ignored %s in _resolve_with_strategy", type(swallowed).__name__)
            if len(visible_matches) == 1:
                return visible_matches[0]

            selectors = await self._get_match_details(locator, strategy)
            raise AmbiguousTargetError(target, count, selectors)
        return locator

    async def resolve_first_visible(
        self,
        target: str,
        *,
        role: str = "",
        strategy: ResolutionStrategy | None = None,
    ) -> Locator:
        """Resolve target, falling back to the first visible element if multiple match."""
        try:
            return await self.resolve(target, role=role, strategy=strategy)
        except AmbiguousTargetError:
            strategies = [
                (ResolutionStrategy.TEST_ID, self._by_test_id),
                (ResolutionStrategy.ROLE_NAME, self._by_role_name),
                (ResolutionStrategy.LABEL, self._by_label),
                (ResolutionStrategy.TEXT, self._by_text),
                (ResolutionStrategy.CSS, self._by_css),
            ]
            if strategy:
                strategies = [s for s in strategies if s[0] == strategy]

            for strat_name, strat_fn in strategies:
                try:
                    locator = await strat_fn(target, role)
                    count = await locator.count()
                    for idx in range(count):
                        nth_loc = locator.nth(idx)
                        if await nth_loc.is_visible():
                            logger.info(
                                "Fallback resolved ambiguous '%s' to first visible element via %s",
                                target,
                                strat_name.value,
                            )
                            return nth_loc
                except Exception as swallowed:
                    logger.debug("Ignored %s in resolve_first_visible", type(swallowed).__name__)
                    continue
            raise

    # --- Resolution strategies ---

    async def _by_test_id(self, target: str, role: str) -> Locator:
        """Resolve by data-testid attribute."""
        return self.page.locator(f"[data-testid='{target}']")

    async def _by_role_name(self, target: str, role: str) -> Locator:
        """Resolve by ARIA role and accessible name."""
        if role:
            return self.page.get_by_role(role, name=target)
        # Try common roles
        for try_role in ["button", "link", "textbox", "combobox"]:
            locator = self.page.get_by_role(try_role, name=target)
            if await locator.count() == 1:
                return locator
        return self.page.get_by_role("button", name=target)

    async def _by_label(self, target: str, role: str) -> Locator:
        """Resolve by associated label text."""
        return self.page.get_by_label(target)

    async def _by_text(self, target: str, role: str) -> Locator:
        """Resolve by visible text content."""
        return self.page.get_by_text(target, exact=False)

    async def _by_css(self, target: str, role: str) -> Locator:
        """Resolve by CSS selector (last resort)."""
        return self.page.locator(target)

    async def _resolve_resilient_fallback(
        self, target: str, role: str = ""
    ) -> Locator | None:
        """Attempt self-healing resilient resolution when standard strategies fail.

        Handles selector drift such as:
        - CSS text pseudo-classes (:has-text('...'), :text('...'))
        - Playwright text selectors (text=...)
        - Test IDs or IDs that changed slightly (e.g., 'submit-button' -> 'submit')
        - Tag shifts (button vs div[role='button'] vs a)
        - Substring matching for ARIA labels and title attributes
        """
        clean_targets: list[str] = []

        # 1. Extract inner text if CSS text selector was used
        has_text_match = re.search(r":(?:has-text|text)\(['\"]?([^'\")]+)['\"]?\)", target)
        if has_text_match:
            clean_targets.append(has_text_match.group(1).strip())

        text_prefix_match = re.match(r"^text=[\"']?([^\"']+)[\"']?$", target.strip())
        if text_prefix_match:
            clean_targets.append(text_prefix_match.group(1).strip())

        # 2. Extract potential label/text from data-testid or id-like slug (e.g. "submit-btn" -> "submit")
        slug_match = re.match(r"^[a-zA-Z0-9_\-]+$", target.strip())
        if slug_match and not (" " in target):
            parts = [p for p in re.split(r"[-_]", target.strip()) if p]
            meaningful_parts = [
                p for p in parts
                if p.lower() not in {"btn", "button", "input", "field", "txt", "link"}
            ]
            if meaningful_parts:
                clean_targets.append(" ".join(meaningful_parts))
            # Also try individual meaningful parts
            for mp in meaningful_parts:
                if len(mp) >= 2 and mp not in clean_targets:
                    clean_targets.append(mp)
            # Also try all words joined
            joined = " ".join(parts)
            if joined not in clean_targets:
                clean_targets.append(joined)

        # Always also consider the stripped original target
        stripped = target.strip()
        if stripped not in clean_targets:
            clean_targets.append(stripped)

        # Generate candidates to probe
        for text_candidate in clean_targets:
            if not text_candidate or len(text_candidate) < 2:
                continue

            probes: list[Locator] = []

            # (a) Role with case-insensitive name match
            roles_to_try = [role] if role else ["button", "link", "textbox", "combobox", "tab", "menuitem"]
            for r in roles_to_try:
                if r:
                    probes.append(self.page.get_by_role(r, name=text_candidate, exact=False))

            # (b) Visible text (case-insensitive substring)
            probes.append(self.page.get_by_text(text_candidate, exact=False))

            # (c) Accessible labels and placeholders
            probes.append(self.page.get_by_label(text_candidate, exact=False))
            probes.append(self.page.get_by_placeholder(text_candidate, exact=False))

            # (d) Attribute substring (aria-label, title, name, alt)
            safe_text = re.sub(r"['\"\\]", "", text_candidate)
            if safe_text:
                probes.append(self.page.locator(f"[aria-label*='{safe_text}' i]"))
                probes.append(self.page.locator(f"[title*='{safe_text}' i]"))
                probes.append(self.page.locator(f"input[name*='{safe_text}' i], textarea[name*='{safe_text}' i]"))

            for probe in probes:
                try:
                    count = await probe.count()
                    if count == 1:
                        if await probe.is_visible():
                            return probe
                    elif count > 1:
                        visible_enabled: list[Locator] = []
                        for i in range(count):
                            nth = probe.nth(i)
                            try:
                                if await nth.is_visible() and await nth.is_enabled():
                                    visible_enabled.append(nth)
                            except Exception as swallowed:
                                logger.debug("Ignored %s in _resolve_resilient_fallback", type(swallowed).__name__)
                        if len(visible_enabled) == 1:
                            return visible_enabled[0]
                except Exception as swallowed:
                    logger.debug("Ignored %s in _resolve_resilient_fallback", type(swallowed).__name__)
                    continue

        return None

    # --- Helpers ---

    async def _get_match_details(
        self, locator: Locator, strategy: ResolutionStrategy
    ) -> list[str]:
        """Get selector details for ambiguous matches."""
        selectors = []
        count = await locator.count()
        for i in range(min(count, 5)):
            try:
                el = locator.nth(i)
                selector = await el.evaluate(
                    """el => {
                        if (el.id) return '#' + el.id;
                        if (el.dataset.testid) return '[data-testid=' + el.dataset.testid + ']';
                        if (el.name) return el.tagName.toLowerCase() + '[name=' + el.name + ']';
                        return el.tagName.toLowerCase();
                    }"""
                )
                selectors.append(selector)
            except Exception:
                selectors.append(f"element_{i}")
        return selectors

    def _collect_visual_marks(
        self, elements: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        """Build numbered SoM marks from elements that have usable bounding boxes."""
        marks: list[dict[str, Any]] = []
        index = 0
        for el in elements:
            if not isinstance(el, dict):
                continue
            box = el.get("bounding_box") or {}
            if not isinstance(box, dict):
                continue
            w = box.get("width", 0)
            h = box.get("height", 0)
            x = box.get("x", 0)
            y = box.get("y", 0)
            if w <= 4 or h <= 4 or x < -10 or y < -10:
                continue
            index += 1
            marks.append({
                "index": index,
                "x": int(x),
                "y": int(y),
                "width": int(w),
                "height": int(h),
                "type": el.get("type", "element"),
                "role": el.get("role", ""),
                "name": el.get("accessible_name") or el.get("name") or el.get("selector", ""),
                "selector": el.get("selector", ""),
            })
            if index >= 30:
                break
        return marks

    async def resolve_visual(
        self, objective: str
    ) -> tuple[float, float] | None:
        """Visual fallback: screenshot + VLM propose coordinates, hit-test validate.

        Last resort when no DOM resolution strategy matches. Returns (x, y)
        viewport coordinates to click, or None. Gracefully returns None when no
        VLM is configured (no API key / non-vision model).
        """
        from app.engine.visual.vlm_client import VLMClient

        vlm = VLMClient()
        if not vlm.has_vision_capability():
            return None

        try:
            from app.engine.browser.observer import PageObserver
            observation = await PageObserver(self.page).observe()
        except Exception:
            return None

        marks = self._collect_visual_marks(
            [e for e in observation.get("elements", []) if isinstance(e, dict)]
        )
        if not marks:
            return None

        js_payload = [
            {"index": m["index"], "x": m["x"], "y": m["y"],
             "width": m["width"], "height": m["height"]} for m in marks
        ]
        try:
            await self.page.evaluate(
                """(marks) => {
                    const prev = document.getElementById('kova-som-container');
                    if (prev) prev.remove();
                    const container = document.createElement('div');
                    container.id = 'kova-som-container';
                    container.style.position = 'fixed';
                    container.style.top = '0'; container.style.left = '0';
                    container.style.width = '100vw'; container.style.height = '100vh';
                    container.style.pointerEvents = 'none';
                    container.style.zIndex = '2147483647';
                    marks.forEach(m => {
                        const box = document.createElement('div');
                        box.style.position = 'absolute';
                        box.style.left = m.x + 'px'; box.style.top = m.y + 'px';
                        box.style.width = m.width + 'px'; box.style.height = m.height + 'px';
                        box.style.border = '2px solid #ef4444';
                        box.style.boxSizing = 'border-box';
                        box.style.pointerEvents = 'none';
                        container.appendChild(box);
                        const badge = document.createElement('div');
                        badge.innerText = String(m.index);
                        badge.style.position = 'absolute';
                        badge.style.left = Math.max(0, m.x - 2) + 'px';
                        badge.style.top = Math.max(0, m.y - 14) + 'px';
                        badge.style.backgroundColor = '#ef4444';
                        badge.style.color = '#ffffff';
                        badge.style.fontSize = '11px';
                        badge.style.fontWeight = 'bold';
                        badge.style.padding = '0px 4px';
                        badge.style.borderRadius = '2px';
                        badge.style.zIndex = '2147483647';
                        badge.style.pointerEvents = 'none';
                        badge.style.boxShadow = '0 1px 2px rgba(0,0,0,0.5)';
                        container.appendChild(badge);
                    });
                    document.body.appendChild(container);
                }""",
                js_payload,
            )
            screenshot_bytes = await self.page.screenshot(full_page=False)
        except Exception:
            return None
        finally:
            try:
                await self.page.evaluate(
                    "() => { const el = document.getElementById('kova-som-container'); if (el) el.remove(); }"
                )
            except Exception as swallowed:
                logger.debug("Ignored %s in resolve_visual", type(swallowed).__name__)

        if not screenshot_bytes:
            return None

        import base64
        screenshot_b64 = base64.b64encode(screenshot_bytes).decode("ascii")

        try:
            result = await vlm.escalate_set_of_marks(
                screenshot_b64=screenshot_b64,
                marks=marks,
                objective=objective,
                reason="visual_fallback",
            )
        except Exception:
            return None

        selected = result.get("selected_mark") if isinstance(result, dict) else None
        if not selected:
            return None
        mark = next((m for m in marks if m["index"] == selected), None)
        if not mark:
            return None

        x = mark["x"] + mark["width"] / 2.0
        y = mark["y"] + mark["height"] / 2.0

        try:
            hit = await self.page.evaluate(
                """([x, y]) => {
                    const el = document.elementFromPoint(x, y);
                    if (!el) return null;
                    return {tag: el.tagName.toLowerCase()};
                }""",
                [x, y],
            )
        except Exception:
            return None
        if not hit:
            return None

        self.last_resolution_strategy = "visual"
        return (x, y)
