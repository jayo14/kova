"""Deterministic page observer.

Extracts structured semantic information from a page without visual AI.
Returns buttons, links, inputs, selects, forms, and visible text.
"""

import asyncio
import logging
from typing import Any

from playwright.async_api import Page

logger = logging.getLogger(__name__)


class PageObserver:
    """Extracts structured observations from a Playwright Page.

    Deterministic only — no visual AI, no LLM calls.
    Parses the DOM to find interactive elements and their attributes.
    """

    def __init__(self, page: Page):
        self.page = page

    async def observe(self) -> dict[str, Any]:
        """Observe the current page and return structured data.

        Returns:
            {
                "url": str,
                "title": str,
                "elements": [
                    {"type": str, "name": str, "label": str, "role": str, ...},
                    ...
                ],
                "forms": [...],
                "text": str
            }
        """
        for attempt in range(3):
            try:
                try:
                    await self.page.wait_for_load_state("domcontentloaded", timeout=2000)
                except Exception as swallowed:
                    logger.debug("Ignored %s in observe", type(swallowed).__name__)

                url = self.page.url
                title = await self.page.title()

                # Fast single-pass evaluation inside Chromium (sub-50ms)
                in_page = None
                try:
                    in_page = await self._observe_in_page_fast()
                except Exception as fast_err:
                    logger.debug("Fast in-page observation fallback: %s", fast_err)

                if in_page is not None:
                    elements = in_page.get("elements") or []
                    forms = in_page.get("forms") or []
                    text = in_page.get("text") or ""
                    headings = in_page.get("headings") or []
                    dialogs = in_page.get("dialogs") or []
                    alerts = in_page.get("alerts") or []
                    shadow_elements = in_page.get("shadow_elements") or []
                else:
                    elements = []
                    elements.extend(await self._observe_buttons())
                    elements.extend(await self._observe_links())
                    elements.extend(await self._observe_inputs())
                    elements.extend(await self._observe_textareas())
                    elements.extend(await self._observe_selects())
                    shadow_elements = await self._observe_shadow_dom()
                    elements.extend(shadow_elements)
                    forms = await self._observe_forms()
                    text = await self._observe_visible_text()
                    headings = await self._observe_headings()
                    dialogs = await self._observe_dialogs()
                    alerts = await self._observe_alerts()

                from app.engine.browser.auth import observe_auth_signals
                auth_signals = await observe_auth_signals(self.page, url)

                # Build routes/interactive summaries for exploration
                routes = []
                for el in elements:
                    if el.get("type") == "link":
                        routes.append({"href": el.get("href"), "text": el.get("name") or el.get("label")})
                interactive_elements = [e for e in elements if e.get("type") in ("button", "link", "input")]
                # Cross-origin iframe detection
                frames = await self._get_frames()
                cross_origin_count = sum(1 for f in frames if f is not self.page.main_frame and f is not None)
                return {
                    "url": url,
                    "title": title,
                    "elements": elements,
                    "forms": forms,
                    "text": text,
                    "headings": headings,
                    "dialogs": dialogs,
                    "alerts": alerts,
                    "auth_signals": auth_signals,
                    "routes": routes,
                    "interactive_elements": interactive_elements,
                    "primary_actions": [e for e in elements if e.get("type") == "button"][:20],
                    "iframes_observed": len(frames) > 1,
                    "cross_origin_iframes": cross_origin_count > 0,
                    "shadow_dom_scanned": True,
                    "shadow_element_count": len(shadow_elements),
                }
            except Exception as e:
                if ("Execution context was destroyed" in str(e) or "navigating" in str(e).lower()) and attempt < 2:
                    await asyncio.sleep(0.3)
                    continue
                raise

    async def _observe_in_page_fast(self) -> dict[str, Any] | None:
        """Execute a single fast in-page JavaScript evaluation to extract all interactive elements.

        Bypasses hundreds of sequential CDP roundtrips, completing in <50ms instead of 15-20s.
        """
        js_code = """() => {
            function isVisible(el) {
                if (!el) return false;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
            }

            function getBbox(el) {
                try {
                    const rect = el.getBoundingClientRect();
                    return {
                        x: Math.round(rect.x * 10) / 10,
                        y: Math.round(rect.y * 10) / 10,
                        width: Math.round(rect.width * 10) / 10,
                        height: Math.round(rect.height * 10) / 10,
                    };
                } catch(e) {
                    return null;
                }
            }

            function buildSelector(el) {
                if (el.id) return `#${el.id}`;
                const testId = el.getAttribute('data-testid');
                if (testId) return `[data-testid='${testId}']`;
                const ariaLabel = el.getAttribute('aria-label');
                const tag = el.tagName.toLowerCase();
                if (ariaLabel) {
                    const clean = ariaLabel.replace(/'/g, "\\\\'");
                    return `${tag}[aria-label='${clean}']`;
                }
                const name = el.getAttribute('name');
                if (name) return `${tag}[name='${name}']`;

                const text = (el.innerText || '').trim();
                if (text && text.length >= 2 && text.length <= 40 && !text.includes('\\n')) {
                    const clean = text.replace(/'/g, "\\\\'");
                    return `${tag}:has-text('${clean}')`;
                }

                const className = el.getAttribute('class');
                if (className) {
                    const classes = className.split(/\\s+/).filter(Boolean);
                    const utilityPrefixes = [
                        "inline-", "flex", "grid", "relative", "absolute", "fixed", "sticky",
                        "w-", "h-", "min-", "max-", "p-", "px-", "py-", "pt-", "pb-", "pl-", "pr-",
                        "m-", "mx-", "my-", "mt-", "mb-", "ml-", "mr-", "text-", "bg-", "border",
                        "rounded", "shadow", "hover:", "focus:", "active:", "disabled:", "items-",
                        "justify-", "transition", "duration", "ease", "cursor-", "overflow-"
                    ];
                    const semantic = classes.filter(c => !utilityPrefixes.some(p => c.startsWith(p)));
                    const chosen = semantic[0] || classes[0];
                    if (chosen) return `${tag}.${chosen}`;
                }
                return tag;
            }

            function getLabel(el) {
                const al = el.getAttribute('aria-label');
                if (al && al.trim()) return al.trim();

                const alb = el.getAttribute('aria-labelledby');
                if (alb) {
                    const ids = alb.split(/\\s+/);
                    const texts = [];
                    for (const id of ids) {
                        const ref = document.getElementById(id);
                        if (ref) {
                            const t = (ref.innerText || '').trim();
                            if (t) texts.push(t);
                        }
                    }
                    if (texts.length) return texts.join(' ').slice(0, 100);
                }

                if (el.id) {
                    const l = document.querySelector(`label[for="${el.id}"]`);
                    if (l) {
                        const t = (l.innerText || '').trim();
                        if (t) return t;
                    }
                }

                const parentLabel = el.closest('label');
                if (parentLabel) {
                    const clone = parentLabel.cloneNode(true);
                    clone.querySelectorAll('input, textarea, select, button').forEach(e => e.remove());
                    const t = (clone.textContent || '').trim();
                    if (t) return t.slice(0, 200);
                }

                const title = el.getAttribute('title');
                if (title && title.trim()) return title.trim();

                return '';
            }

            function inferName(el, tag) {
                const al = el.getAttribute('aria-label');
                if (al && al.trim()) return al.trim();

                const title = el.getAttribute('title');
                if (title && title.trim()) return title.trim();

                const placeholder = el.getAttribute('placeholder');
                if (placeholder && placeholder.trim()) return placeholder.trim();

                const alb = el.getAttribute('aria-labelledby');
                if (alb) {
                    for (const id of alb.split(/\\s+/)) {
                        const ref = document.getElementById(id);
                        if (ref) {
                            const t = (ref.innerText || '').trim();
                            if (t) return t.slice(0, 100);
                        }
                    }
                }

                const img = el.querySelector('img[alt]');
                if (img && img.alt.trim()) return img.alt.trim();
                const svg = el.querySelector('svg[aria-label]');
                if (svg && svg.getAttribute('aria-label').trim()) return svg.getAttribute('aria-label').trim();

                const inner = (el.innerText || '').trim();
                if (inner) return inner.slice(0, 100);

                const name = el.getAttribute('name');
                if (name) return name;

                if (el.id) return el.id;

                return '';
            }

            function getAriaAttrs(el) {
                const out = {};
                for (const attr of el.attributes) {
                    if (attr.name.startsWith('aria-')) out[attr.name] = attr.value;
                }
                return Object.keys(out).length > 0 ? out : undefined;
            }

            const roleMap = {
                "button": "button",
                "a": "link",
                "input": "textbox",
                "textarea": "textbox",
                "select": "combobox",
                "h1": "heading",
                "h2": "heading",
                "h3": "heading",
                "h4": "heading",
                "h5": "heading",
                "h6": "heading",
                "nav": "navigation",
                "main": "main",
                "form": "form",
                "img": "image",
                "table": "table",
                "ul": "list",
                "ol": "list",
            };

            function getRole(el, tag) {
                return el.getAttribute('role') || roleMap[tag] || '';
            }

            const elements = [];

            // 1. Buttons
            const btnNodes = document.querySelectorAll(
                "button, [role='button'], input[type='submit'], input[type='button'], " +
                "div[role='button'], div.custom-btn, [tabindex='0'][role='button'], " +
                "[contenteditable='true'], [contenteditable=''], [onclick]"
            );
            for (const btn of btnNodes) {
                if (!isVisible(btn)) continue;
                const tag = btn.tagName.toLowerCase();
                const name = inferName(btn, tag);
                const label = getLabel(btn);
                const role = getRole(btn, tag) || "button";
                const selector = buildSelector(btn);
                const bbox = getBbox(btn);
                const disabled = Boolean(btn.disabled);
                const entry = {
                    type: "button",
                    name: name || label || selector,
                    accessible_name: name || label,
                    label: label,
                    role: role,
                    selector: selector,
                    bounding_box: bbox,
                    state: { visible: true, disabled: disabled },
                    frame: "main",
                    is_subframe: false,
                };
                const aria = getAriaAttrs(btn);
                if (aria) entry.aria = aria;
                if (btn.hasAttribute('onclick')) entry.onclick = btn.getAttribute('onclick');
                if (window.getComputedStyle(btn).cursor === 'pointer') entry.cursor_pointer = true;
                if (btn.hasAttribute('contenteditable')) entry.contenteditable = btn.getAttribute('contenteditable');
                elements.push(entry);
            }

            // 2. Links
            const linkNodes = document.querySelectorAll("a[href], [role='link']");
            for (const link of linkNodes) {
                if (!isVisible(link)) continue;
                const text = (link.innerText || '').trim().slice(0, 200);
                const href = link.getAttribute('href') || '';
                const selector = buildSelector(link);
                const bbox = getBbox(link);
                const entry = {
                    type: "link",
                    name: text,
                    accessible_name: text,
                    label: text,
                    role: "link",
                    href: href,
                    selector: selector,
                    bounding_box: bbox,
                    state: { visible: true },
                    frame: "main",
                    is_subframe: false,
                };
                const aria = getAriaAttrs(link);
                if (aria) entry.aria = aria;
                if (link.hasAttribute('onclick')) entry.onclick = link.getAttribute('onclick');
                elements.push(entry);
            }

            // 3. Inputs
            const inputNodes = document.querySelectorAll(
                "input[type='text'], input[type='password'], input[type='email'], " +
                "input[type='number'], input[type='tel'], input[type='url'], " +
                "input[type='search'], input:not([type]), input[type='checkbox'], input[type='radio']"
            );
            for (const inp of inputNodes) {
                if (!isVisible(inp)) continue;
                const name = inp.getAttribute('name') || '';
                const placeholder = inp.getAttribute('placeholder') || '';
                const inputType = inp.getAttribute('type') || 'text';
                const label = getLabel(inp);
                const selector = buildSelector(inp);
                const bbox = getBbox(inp);
                const disabled = Boolean(inp.disabled);
                const required = Boolean(inp.required);
                const val = inp.value || '';
                const valMsg = inp.validationMessage || '';
                const entry = {
                    type: "input",
                    name: name || placeholder || selector,
                    accessible_name: label || placeholder || name,
                    label: label || placeholder,
                    role: (inputType !== 'checkbox' && inputType !== 'radio') ? 'textbox' : inputType,
                    input_type: inputType,
                    placeholder: placeholder,
                    selector: selector,
                    bounding_box: bbox,
                    state: {
                        visible: true,
                        disabled: disabled,
                        required: required,
                        filled: Boolean(val.trim()),
                        validation_message: valMsg,
                    },
                    frame: "main",
                    is_subframe: false,
                };
                const aria = getAriaAttrs(inp);
                if (aria) entry.aria = aria;
                elements.push(entry);
            }

            // 4. Textareas
            const taNodes = document.querySelectorAll("textarea");
            for (const ta of taNodes) {
                if (!isVisible(ta)) continue;
                const name = ta.getAttribute('name') || '';
                const placeholder = ta.getAttribute('placeholder') || '';
                const label = getLabel(ta);
                const selector = buildSelector(ta);
                const bbox = getBbox(ta);
                const entry = {
                    type: "textarea",
                    name: name || placeholder || selector,
                    label: label || placeholder,
                    role: "textbox",
                    placeholder: placeholder,
                    selector: selector,
                    bounding_box: bbox,
                    state: { visible: true },
                    frame: "main",
                    is_subframe: false,
                };
                elements.push(entry);
            }

            // 5. Selects
            const selNodes = document.querySelectorAll("select");
            for (const sel of selNodes) {
                if (!isVisible(sel)) continue;
                const name = sel.getAttribute('name') || '';
                const label = getLabel(sel);
                const selector = buildSelector(sel);
                const bbox = getBbox(sel);
                const options = Array.from(sel.querySelectorAll('option')).map(opt => ({
                    value: opt.getAttribute('value') || '',
                    text: (opt.innerText || '').trim(),
                }));
                const entry = {
                    type: "select",
                    name: name || selector,
                    label: label,
                    role: "combobox",
                    options: options,
                    selector: selector,
                    bounding_box: bbox,
                    state: { visible: true },
                    frame: "main",
                    is_subframe: false,
                };
                elements.push(entry);
            }

            // 6. Shadow DOM elements
            const shadowElements = [];
            try {
                const hosts = document.querySelectorAll('*');
                let shadowCount = 0;
                for (const host of hosts) {
                    if (host.shadowRoot) {
                        const sNodes = host.shadowRoot.querySelectorAll(
                            "button, [role='button'], a[href], input, textarea, select"
                        );
                        for (const sn of sNodes) {
                            if (!isVisible(sn)) continue;
                            const tag = sn.tagName.toLowerCase();
                            const name = inferName(sn, tag);
                            const entry = {
                                type: tag === 'button' ? 'button' : (['input', 'textarea', 'select'].includes(tag) ? 'input' : 'link'),
                                name: name || tag,
                                accessible_name: name,
                                label: name,
                                role: getRole(sn, tag),
                                selector: buildSelector(sn),
                                bounding_box: getBbox(sn),
                                state: { visible: true },
                                frame: "main",
                                is_subframe: false,
                                in_shadow_dom: true,
                            };
                            elements.push(entry);
                            shadowElements.push(entry);
                        }
                        shadowCount++;
                        if (shadowCount >= 20) break;
                    }
                }
            } catch(e) {}

            // 7. Forms
            const formNodes = document.querySelectorAll("form");
            const forms = [];
            for (const form of formNodes) {
                const id = form.getAttribute('id') || '';
                const action = form.getAttribute('action') || '';
                const method = (form.getAttribute('method') || 'get').toLowerCase();
                const selector = buildSelector(form);
                const fieldNames = [];
                form.querySelectorAll('input, textarea, select').forEach(inp => {
                    const fn = inp.getAttribute('name');
                    if (fn) fieldNames.push(fn);
                });
                forms.push({ id, action, method, fields: fieldNames, selector });
            }

            // 8. Headings
            const headingNodes = document.querySelectorAll("h1, h2, h3, [role='heading']");
            const headings = [];
            for (const h of headingNodes) {
                if (!isVisible(h)) continue;
                const txt = (h.innerText || '').trim();
                if (txt) headings.push(txt.slice(0, 100));
                if (headings.length >= 6) break;
            }

            // 9. Dialogs & Interface Obstructions
            const dialogSelectors = "dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true'], .modal:not([style*='display: none']), [class*='modal']:not([style*='display: none']):not(body):not(html), [class*='dialog']:not([style*='display: none']):not(body):not(html)";
            const dialogNodes = document.querySelectorAll(dialogSelectors);
            const dialogs = [];
            const seenDialogEls = new Set();
            for (const d of dialogNodes) {
                if (!isVisible(d)) continue;
                if (seenDialogEls.has(d)) continue;
                const style = window.getComputedStyle(d);
                const isDialogTag = d.tagName.toLowerCase() === 'dialog';
                const hasDialogRole = d.getAttribute('role') === 'dialog' || d.getAttribute('role') === 'alertdialog';
                const isAriaModal = d.getAttribute('aria-modal') === 'true';
                const isOverlay = style.position === 'fixed' || style.position === 'absolute';
                if (!isDialogTag && !hasDialogRole && !isAriaModal && !isOverlay) continue;

                seenDialogEls.add(d);
                const bbox = getBbox(d);
                const ariaLabel = d.getAttribute('aria-label') || '';
                const headingEl = d.querySelector('h1, h2, h3, h4, h5, [role="heading"], [class*="title"], [class*="header"]');
                const title = ariaLabel || (headingEl ? (headingEl.innerText || '').trim() : '') || d.getAttribute('title') || '';
                const descEl = d.querySelector('p, [class*="desc"], [class*="content"], [class*="text"]');
                const description = descEl ? (descEl.innerText || '').trim().slice(0, 300) : '';

                // Extract interactive buttons inside the dialog
                const dButtons = [];
                d.querySelectorAll('button, [role="button"], a[href], input[type="submit"], input[type="button"]').forEach(btn => {
                    if (!isVisible(btn)) return;
                    const btnName = inferName(btn, btn.tagName.toLowerCase());
                    const ariaL = btn.getAttribute('aria-label') || '';
                    const textContent = (btn.innerText || '').trim();
                    const selector = buildSelector(btn);
                    dButtons.push({
                        name: btnName || textContent || ariaL,
                        text: textContent,
                        aria_label: ariaL,
                        role: btn.getAttribute('role') || btn.tagName.toLowerCase(),
                        selector: selector,
                        tag: btn.tagName.toLowerCase(),
                    });
                });

                // Extract inputs inside dialog
                const dInputs = [];
                d.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(inp => {
                    if (!isVisible(inp)) return;
                    dInputs.push({
                        name: inp.getAttribute('name') || '',
                        id: inp.id || '',
                        label: getLabel(inp),
                        type: inp.getAttribute('type') || inp.tagName.toLowerCase(),
                        required: Boolean(inp.required),
                        placeholder: inp.getAttribute('placeholder') || '',
                        selector: buildSelector(inp),
                        value: inp.value || '',
                    });
                });

                // Determine if obstructing viewport
                const vw = window.innerWidth || 1024;
                const vh = window.innerHeight || 768;
                const coverage = bbox ? ((bbox.width * bbox.height) / (vw * vh)) : 0;
                const isModal = isDialogTag || isAriaModal || style.position === 'fixed' || hasDialogRole;
                const isObstructing = isModal || coverage > 0.25;

                // Check dismissibility
                const dismissKeywords = ['close', 'dismiss', 'cancel', 'got it', 'not now', 'maybe later', 'skip', 'later', 'no thanks', '✕', '×'];
                const canDismiss = dButtons.some(b => {
                    const combined = (b.name + ' ' + b.text + ' ' + b.aria_label).toLowerCase();
                    return dismissKeywords.some(kw => combined.includes(kw));
                });

                dialogs.push({
                    accessible_name: title,
                    title: title,
                    description: description,
                    role: d.getAttribute('role') || (isDialogTag ? 'dialog' : 'modal'),
                    is_modal: isModal,
                    aria_modal: isAriaModal,
                    selector: buildSelector(d),
                    text: (d.innerText || '').trim().slice(0, 800),
                    bounding_box: bbox,
                    is_obstructing: isObstructing,
                    buttons: dButtons,
                    inputs: dInputs,
                    can_dismiss: canDismiss,
                });
                if (dialogs.length >= 5) break;
            }

            // 10. Alerts
            const alertNodes = document.querySelectorAll("[role='alert'], [role='status'], .toast, .alert, .error, .notification");
            const alerts = [];
            for (const a of alertNodes) {
                if (!isVisible(a)) continue;
                const txt = (a.innerText || '').trim().slice(0, 150);
                if (txt && !alerts.includes(txt)) alerts.push(txt);
                if (alerts.length >= 8) break;
            }

            // 11. Body text
            const text = document.body ? (document.body.innerText || '').slice(0, 5000) : '';

            return {
                elements,
                shadow_elements: shadowElements,
                forms,
                headings,
                dialogs,
                alerts,
                text,
            };
        }"""
        return await self.page.evaluate(js_code)

    async def _get_frames(self) -> list[Any]:
        frames = [self.page.main_frame]
        try:
            for f in getattr(self.page, "frames", []):
                if f != self.page.main_frame:
                    frames.append(f)
        except Exception as swallowed:
            logger.debug("Ignored %s in _get_frames", type(swallowed).__name__)
        return frames

    async def _observe_shadow_dom(self) -> list[dict]:
        """Descend into open shadow roots across all frames and collect interactive elements.

        Closed shadow roots cannot be pierced and are silently skipped.
        Returns elements tagged with ``"in_shadow_dom": True``.
        """
        results: list[dict] = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                frame_id = frame.url or frame.name or "main"
                is_subframe = frame is not self.page.main_frame
                # Query all elements that host an open shadow root.
                hosts = await frame.query_selector_all("*")
                for host in hosts[:200]:
                    try:
                        shadow_root = await host.evaluate_handle("el => el.shadowRoot")
                        if shadow_root is None:
                            continue
                        # Only open shadow roots expose elements via querySelector.
                        buttons = await shadow_root.query_selector_all(
                            "button, [role='button'], input[type='submit'], input[type='button'], "
                            "[role='link'], a[href], input, textarea, select, [contenteditable='true'], [onclick]"
                        )
                        for el in buttons:
                            try:
                                if not await el.is_visible():
                                    continue
                                tag = await el.evaluate("el => el.tagName.toLowerCase()")
                                name = await self._infer_element_name(el, tag)
                                selector = await self._build_selector(el)
                                bbox = await self._get_bbox(el)
                                entry = {
                                    "type": "button" if tag == "button" else ("input" if tag in ("input", "textarea", "select") else "link"),
                                    "name": name or selector,
                                    "accessible_name": name,
                                    "label": name,
                                    "role": await self._get_role(el, tag),
                                    "selector": selector,
                                    "bounding_box": bbox,
                                    "state": {"visible": True},
                                    "frame": frame_id,
                                    "is_subframe": is_subframe,
                                    "in_shadow_dom": True,
                                }
                                results.append(await self._enrich_element(entry, el))
                            except Exception as swallowed:
                                logger.debug("Ignored %s in _observe_shadow_dom", type(swallowed).__name__)
                                continue
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_shadow_dom", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_shadow_dom", type(swallowed).__name__)
                continue
        return results

    async def _get_bbox(self, element) -> dict[str, float] | None:
        try:
            box = await element.bounding_box()
            if box:
                return {
                    "x": round(box["x"], 1),
                    "y": round(box["y"], 1),
                    "width": round(box["width"], 1),
                    "height": round(box["height"], 1),
                }
        except Exception as swallowed:
            logger.debug("Ignored %s in _get_bbox", type(swallowed).__name__)
        return None

    async def _observe_buttons(self) -> list[dict]:
        """Extract visible buttons across main frame, child frames, and custom clickable divs.

        Includes custom clickable elements (contenteditable, cursor:pointer, onclick)
        and enriches each element with role, ARIA attributes, onclick handler, and an
        inferred accessible name.
        """
        results = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                frame_id = frame.url or frame.name or "main"
                is_subframe = (frame != self.page.main_frame)
                buttons = await frame.query_selector_all(
                    "button, [role='button'], input[type='submit'], input[type='button'], "
                    "div[role='button'], div.custom-btn, [tabindex='0'][role='button'], "
                    "[contenteditable='true'], [contenteditable=''], [onclick]"
                )
                for btn in buttons:
                    try:
                        if not await btn.is_visible():
                            continue
                        tag = await btn.evaluate("el => el.tagName.toLowerCase()")
                        name = await self._infer_element_name(btn, tag)
                        label = await self._get_element_label(btn)
                        role = await self._get_role(btn, tag)
                        selector = await self._build_selector(btn)
                        bbox = await self._get_bbox(btn)
                        disabled = False
                        try:
                            disabled = await btn.is_disabled()
                        except Exception as swallowed:
                            logger.debug("Ignored %s in _observe_buttons", type(swallowed).__name__)
                        results.append(await self._enrich_element({
                            "type": "button",
                            "name": name or label or selector,
                            "accessible_name": name or label,
                            "label": label,
                            "role": role or "button",
                            "selector": selector,
                            "bounding_box": bbox,
                            "state": {"visible": True, "disabled": disabled},
                            "frame": frame_id,
                            "is_subframe": is_subframe,
                        }, btn))
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_buttons", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_buttons", type(swallowed).__name__)
                continue
        return results

    async def _observe_links(self) -> list[dict]:
        """Extract all visible links across frames, enriched with ARIA and clickability hints."""
        results = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                frame_id = frame.url or frame.name or "main"
                is_subframe = (frame != self.page.main_frame)
                links = await frame.query_selector_all("a[href], [role='link']")
                for link in links:
                    try:
                        if not await link.is_visible():
                            continue
                        text = (await link.inner_text()).strip()[:200]
                        href = await link.get_attribute("href") or ""
                        selector = await self._build_selector(link)
                        bbox = await self._get_bbox(link)
                        entry = {
                            "type": "link",
                            "name": text,
                            "accessible_name": text,
                            "label": text,
                            "role": "link",
                            "href": href,
                            "selector": selector,
                            "bounding_box": bbox,
                            "state": {"visible": True},
                            "frame": frame_id,
                            "is_subframe": is_subframe,
                        }
                        results.append(await self._enrich_element(entry, link))
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_links", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_links", type(swallowed).__name__)
                continue
        return results

    async def _observe_inputs(self) -> list[dict]:
        """Extract visible input elements across all frames, enriched with ARIA hints."""
        results = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                frame_id = frame.url or frame.name or "main"
                is_subframe = (frame != self.page.main_frame)
                inputs = await frame.query_selector_all(
                    "input[type='text'], input[type='password'], input[type='email'], "
                    "input[type='number'], input[type='tel'], input[type='url'], "
                    "input[type='search'], input:not([type]), input[type='checkbox'], input[type='radio']"
                )
                for inp in inputs:
                    try:
                        if not await inp.is_visible():
                            continue
                        name = await inp.get_attribute("name") or ""
                        placeholder = await inp.get_attribute("placeholder") or ""
                        input_type = await inp.get_attribute("type") or "text"
                        label = await self._get_element_label(inp)
                        selector = await self._build_selector(inp)
                        bbox = await self._get_bbox(inp)
                        entry = {
                            "type": "input",
                            "name": name or placeholder or selector,
                            "accessible_name": label or placeholder or name,
                            "label": label or placeholder,
                            "role": "textbox" if input_type not in ("checkbox", "radio") else input_type,
                            "input_type": input_type,
                            "placeholder": placeholder,
                            "selector": selector,
                            "bounding_box": bbox,
                            "state": {
                                "visible": True,
                                "disabled": False,
                                "required": False,
                                "filled": False,
                                "validation_message": "",
                            },
                            "frame": frame_id,
                            "is_subframe": is_subframe,
                        }
                        try:
                            input_value = await inp.input_value()
                        except Exception:
                            input_value = ""
                        disabled = False
                        try:
                            disabled = await inp.is_disabled()
                        except Exception as swallowed:
                            logger.debug("Ignored %s in _observe_inputs", type(swallowed).__name__)
                        required = False
                        try:
                            required = bool(await inp.get_attribute("required") is not None)
                        except Exception as swallowed:
                            logger.debug("Ignored %s in _observe_inputs", type(swallowed).__name__)
                        val_msg = ""
                        try:
                            val_msg = await inp.evaluate("el => el.validationMessage || ''")
                        except Exception as swallowed:
                            logger.debug("Ignored %s in _observe_inputs", type(swallowed).__name__)
                        entry["state"] = {
                            "visible": True,
                            "disabled": disabled,
                            "required": required,
                            "filled": bool(input_value.strip()),
                            "validation_message": val_msg,
                        }
                        results.append(await self._enrich_element(entry, inp))
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_inputs", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_inputs", type(swallowed).__name__)
                continue
        return results

    async def _observe_textareas(self) -> list[dict]:
        """Extract all visible textarea elements."""
        textareas = await self.page.query_selector_all("textarea")
        results = []
        for ta in textareas:
            try:
                if not await ta.is_visible():
                    continue
                name = await ta.get_attribute("name") or ""
                placeholder = await ta.get_attribute("placeholder") or ""
                label = await self._get_element_label(ta)
                selector = await self._build_selector(ta)
                entry = {
                    "type": "textarea",
                    "name": name or placeholder or selector,
                    "label": label or placeholder,
                    "role": "textbox",
                    "placeholder": placeholder,
                    "selector": selector,
                }
                results.append(await self._enrich_element(entry, ta))
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_textareas", type(swallowed).__name__)
                continue
        return results

    async def _observe_selects(self) -> list[dict]:
        """Extract all visible select elements with their options."""
        selects = await self.page.query_selector_all("select")
        results = []
        for sel in selects:
            try:
                if not await sel.is_visible():
                    continue
                name = await sel.get_attribute("name") or ""
                label = await self._get_element_label(sel)
                selector = await self._build_selector(sel)

                options = await sel.query_selector_all("option")
                option_list = []
                for opt in options:
                    value = await opt.get_attribute("value") or ""
                    text = (await opt.inner_text()).strip()
                    option_list.append({"value": value, "text": text})

                entry = {
                    "type": "select",
                    "name": name or selector,
                    "label": label,
                    "role": "combobox",
                    "options": option_list,
                    "selector": selector,
                }
                results.append(await self._enrich_element(entry, sel))
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_selects", type(swallowed).__name__)
                continue
        return results

    async def _observe_forms(self) -> list[dict]:
        """Extract all forms on the page."""
        forms = await self.page.query_selector_all("form")
        results = []
        for form in forms:
            try:
                form_id = await form.get_attribute("id") or ""
                action = await form.get_attribute("action") or ""
                method = await form.get_attribute("method") or "get"
                selector = await self._build_selector(form)

                inputs = await form.query_selector_all("input, textarea, select")
                field_names = []
                for inp in inputs:
                    name = await inp.get_attribute("name") or ""
                    if name:
                        field_names.append(name)

                results.append({
                    "id": form_id,
                    "action": action,
                    "method": method.lower(),
                    "fields": field_names,
                    "selector": selector,
                })
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_forms", type(swallowed).__name__)
                continue
        return results

    async def _observe_visible_text(self) -> str:
        """Extract visible text content from the page body."""
        try:
            body = await self.page.query_selector("body")
            if body:
                text = await body.inner_text()
                return text[:5000]
        except Exception as swallowed:
            logger.debug("Ignored %s in _observe_visible_text", type(swallowed).__name__)
        return ""

    async def _get_element_name(self, element) -> str:
        """Get a human-readable name for an element."""
        return await self._infer_element_name(element, "")

    async def _infer_element_name(self, element, tag: str) -> str:
        """Infer a human-readable name for an element from multiple fallback sources.

        Order: aria-label → title → placeholder → nearby text → icon alt text →
        inner text → name attribute → id.
        Never returns product-specific keywords.
        """
        # 1. aria-label
        try:
            aria_label = await element.get_attribute("aria-label")
            if aria_label and aria_label.strip():
                return aria_label.strip()
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 2. title attribute
        try:
            title = await element.get_attribute("title")
            if title and title.strip():
                return title.strip()
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 3. placeholder (inputs/textareas)
        try:
            placeholder = await element.get_attribute("placeholder")
            if placeholder and placeholder.strip():
                return placeholder.strip()
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 4. aria-labelledby → referenced element text
        try:
            labelled_by = await element.get_attribute("aria-labelledby")
            if labelled_by:
                for ref_id in labelled_by.split():
                    ref = await self.page.query_selector(f"#{ref_id}")
                    if ref:
                        txt = (await ref.inner_text()).strip()
                        if txt:
                            return txt[:100]
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 5. icon alt text / inner img/svg within buttons
        try:
            icon_text = await element.evaluate(
                """el => {
                    const img = el.querySelector('img[alt]');
                    if (img && img.alt.trim()) return img.alt.trim();
                    const svg = el.querySelector('svg[aria-label]');
                    if (svg && svg.getAttribute('aria-label').trim()) return svg.getAttribute('aria-label').trim();
                    return '';
                }"""
            )
            if icon_text:
                return icon_text
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 6. inner text
        try:
            text = (await element.inner_text()).strip()
            if text:
                return text[:100]
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 7. name attribute
        try:
            name = await element.get_attribute("name")
            if name:
                return name
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        # 8. id
        try:
            element_id = await element.get_attribute("id")
            if element_id:
                return element_id
        except Exception as swallowed:
            logger.debug("Ignored %s in _infer_element_name", type(swallowed).__name__)

        return ""

    async def _enrich_element(self, entry: dict, element) -> dict:
        """Add role, ARIA attributes, onclick, cursor:pointer, contenteditable fields.

        These help the executor resolve targets on badly-marked-up pages.
        """
        try:
            # ARIA attributes
            attrs = await element.evaluate(
                """el => {
                    const out = {};
                    for (const attr of el.attributes) {
                        if (attr.name.startsWith('aria-')) out[attr.name] = attr.value;
                    }
                    return out;
                }"""
            )
            if attrs:
                entry["aria"] = attrs
        except Exception as swallowed:
            logger.debug("Ignored %s in _enrich_element", type(swallowed).__name__)

        # onclick handler present
        try:
            onclick = await element.get_attribute("onclick")
            if onclick:
                entry["onclick"] = onclick
        except Exception as swallowed:
            logger.debug("Ignored %s in _enrich_element", type(swallowed).__name__)

        # cursor:pointer style (computed)
        try:
            cursor = await element.evaluate(
                "el => window.getComputedStyle(el)?.cursor || ''"
            )
            if cursor and "pointer" in cursor:
                entry["cursor_pointer"] = True
        except Exception as swallowed:
            logger.debug("Ignored %s in _enrich_element", type(swallowed).__name__)

        # contenteditable
        try:
            ce = await element.get_attribute("contenteditable")
            if ce is not None:
                entry["contenteditable"] = ce
        except Exception as swallowed:
            logger.debug("Ignored %s in _enrich_element", type(swallowed).__name__)

        return entry

    async def _get_element_label(self, element) -> str:
        """Get the label text associated with an element.

        Looks for:
        1. aria-label attribute
2. Associated <label> element (via for= attribute or nesting)
3. title attribute
        """
        # Try aria-label
        aria_label = await element.get_attribute("aria-label")
        if aria_label:
            return aria_label

        # Try to find associated label via for= attribute
        element_id = await element.get_attribute("id")
        if element_id:
            label = await self.page.query_selector(f"label[for='{element_id}']")
            if label:
                text = (await label.inner_text()).strip()
                if text:
                    return text

        # Try nesting inside a label
        label_text = await element.evaluate(
            """el => {
                const label = el.closest('label');
                if (label) {
                    // Get text content excluding nested form elements
                    const clone = label.cloneNode(true);
                    clone.querySelectorAll('input, textarea, select, button').forEach(e => e.remove());
                    return clone.textContent.trim();
                }
                return '';
            }"""
        )
        if label_text:
            return label_text[:200]

        # Try title attribute
        title = await element.get_attribute("title")
        if title:
            return title

        return ""

    async def _get_role(self, element, tag: str) -> str:
        """Determine the ARIA role of an element."""
        # Check explicit role attribute
        role = await element.get_attribute("role")
        if role:
            return role

        # Infer from tag
        role_map = {
            "button": "button",
            "a": "link",
            "input": "textbox",
            "textarea": "textbox",
            "select": "combobox",
            "h1": "heading",
            "h2": "heading",
            "h3": "heading",
            "h4": "heading",
            "h5": "heading",
            "h6": "heading",
            "nav": "navigation",
            "main": "main",
            "form": "form",
            "img": "image",
            "table": "table",
            "ul": "list",
            "ol": "list",
        }
        return role_map.get(tag, "")

    async def _build_selector(self, element) -> str:
        """Build a CSS selector for an element."""
        element_id = await element.get_attribute("id")
        if element_id:
            return f"#{element_id}"

        data_test_id = await element.get_attribute("data-testid")
        if data_test_id:
            return f"[data-testid='{data_test_id}']"

        aria_label = await element.get_attribute("aria-label")
        if aria_label:
            tag = await element.evaluate("el => el.tagName.toLowerCase()")
            clean_aria = aria_label.replace("'", "\\'")
            return f"{tag}[aria-label='{clean_aria}']"

        name = await element.get_attribute("name")
        if name:
            tag = await element.evaluate("el => el.tagName.toLowerCase()")
            return f"{tag}[name='{name}']"

        tag = await element.evaluate("el => el.tagName.toLowerCase()")

        # If element has short distinctive text, ground selector with text
        try:
            text = await element.evaluate("el => el.innerText?.trim() || ''")
            if text and 2 <= len(text) <= 40 and "\n" not in text:
                clean_text = text.replace("'", "\\'")
                return f"{tag}:has-text('{clean_text}')"
        except Exception as swallowed:
            logger.debug("Ignored %s in _build_selector", type(swallowed).__name__)

        classes = await element.get_attribute("class")
        if classes:
            class_list = classes.split()
            # Filter out common utility class prefixes from Tailwind / utility frameworks
            utility_prefixes = (
                "inline-", "flex", "grid", "relative", "absolute", "fixed", "sticky",
                "w-", "h-", "min-", "max-", "p-", "px-", "py-", "pt-", "pb-", "pl-", "pr-",
                "m-", "mx-", "my-", "mt-", "mb-", "ml-", "mr-", "text-", "bg-", "border",
                "rounded", "shadow", "hover:", "focus:", "active:", "disabled:", "items-",
                "justify-", "transition", "duration", "ease", "cursor-", "overflow-"
            )
            semantic_classes = [
                c for c in class_list
                if not any(c.startswith(p) for p in utility_prefixes)
            ]
            chosen_class = semantic_classes[0] if semantic_classes else class_list[0]
            return f"{tag}.{chosen_class}"

        return tag

    async def _observe_headings(self) -> list[str]:
        """Extract visible headings from h1-h6 and role='heading'."""
        try:
            headings_el = await self.page.query_selector_all("h1, h2, h3, [role='heading']")
            results = []
            for h in headings_el:
                try:
                    if await h.is_visible():
                        txt = (await h.inner_text()).strip()
                        if txt:
                            results.append(txt[:100])
                except Exception as swallowed:
                    logger.debug("Ignored %s in _observe_headings", type(swallowed).__name__)
                    continue
            return results[:6]
        except Exception:
            return []

    async def _observe_dialogs(self) -> list[dict]:
        """Extract visible modal dialogs, alerts, and obstructions."""
        results = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                modals = await frame.query_selector_all(
                    "dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true'], .modal:not([style*='display: none']), [class*='modal']:not([style*='display: none'])"
                )
                for m in modals:
                    try:
                        if await m.is_visible():
                            txt = (await m.inner_text()).strip()[:800]
                            box = await self._get_bbox(m)
                            aria_label = await m.get_attribute("aria-label") or ""
                            role = await m.get_attribute("role") or "dialog"
                            is_aria_modal = (await m.get_attribute("aria-modal")) == "true"
                            buttons = []
                            for b in await m.query_selector_all("button, [role='button'], a[href]"):
                                try:
                                    if await b.is_visible():
                                        b_txt = (await b.inner_text()).strip()
                                        b_aria = await b.get_attribute("aria-label") or ""
                                        buttons.append({
                                            "name": b_txt or b_aria,
                                            "text": b_txt,
                                            "aria_label": b_aria,
                                            "role": await b.get_attribute("role") or "button",
                                            "selector": await self._build_selector(b) if hasattr(self, "_build_selector") else None,
                                        })
                                except Exception as swallowed:
                                    logger.debug("Ignored %s in _observe_dialogs", type(swallowed).__name__)
                                    continue
                            dismiss_keywords = ["close", "dismiss", "cancel", "got it", "not now", "maybe later", "skip", "later", "no thanks", "✕", "×"]
                            can_dismiss = any(
                                any(kw in (b["name"] + " " + b["text"] + " " + b["aria_label"]).lower() for kw in dismiss_keywords)
                                for b in buttons
                            )
                            results.append({
                                "accessible_name": aria_label or txt.split("\n")[0][:80],
                                "title": aria_label or txt.split("\n")[0][:80],
                                "role": role,
                                "is_modal": True,
                                "aria_modal": is_aria_modal,
                                "text": txt,
                                "bounding_box": box,
                                "is_obstructing": True,
                                "buttons": buttons,
                                "can_dismiss": can_dismiss,
                            })
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_dialogs", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_dialogs", type(swallowed).__name__)
                continue
        return results[:5]

    async def _observe_alerts(self) -> list[str]:
        """Extract visible alerts, toasts, error banners, and validation notifications."""
        results = []
        frames = await self._get_frames()
        for frame in frames:
            try:
                alerts_el = await frame.query_selector_all(
                    "[role='alert'], [role='status'], .toast, .alert, .error, .notification, :invalid"
                )
                for a in alerts_el:
                    try:
                        if await a.is_visible():
                            txt = (await a.inner_text()).strip()
                            if txt and txt[:150] not in results:
                                results.append(txt[:150])
                    except Exception as swallowed:
                        logger.debug("Ignored %s in _observe_alerts", type(swallowed).__name__)
                        continue
            except Exception as swallowed:
                logger.debug("Ignored %s in _observe_alerts", type(swallowed).__name__)
                continue
        return results[:8]

    @staticmethod
    def compress_for_model(
        observation: dict[str, Any],
        objective: str = "",
        max_elements: int = 40,
        max_text_chars: int = 600,
    ) -> dict[str, Any]:
        """Compress an observation for the model so large pages do not blow context.

        - Deduplicates identical element names/selectors.
        - Ranks by relevance to the objective (keyword overlap + interactivity).
        - Caps element count and text length.
        - Keeps only model-relevant fields.
        """
        if not observation:
            return observation

        obj_words = set(w.lower() for w in objective.split() if len(w) > 3)
        elements = observation.get("elements", []) or []

        def score(el: dict[str, Any]) -> int:
            if not isinstance(el, dict):
                return 0
            name = (el.get("name") or el.get("accessible_name") or "").lower()
            role = (el.get("role") or "").lower()
            text = (el.get("label") or "").lower()
            blob = f"{name} {role} {text}"
            score_val = sum(1 for w in obj_words if w in blob)
            # Prefer interactive controls
            if el.get("type") in ("button", "input", "link", "select"):
                score_val += 2
            if el.get("cursor_pointer"):
                score_val += 1
            return score_val

        # Rank then dedupe by selector+name key.
        seen: set[str] = set()
        ranked: list[dict[str, Any]] = []
        for el in sorted(elements, key=score, reverse=True):
            key = (el.get("selector") or el.get("name") or "").strip()
            if key and key in seen:
                continue
            if key:
                seen.add(key)
            compressed: dict[str, Any] = {
                "type": el.get("type", ""),
                "name": el.get("name") or el.get("accessible_name") or "",
                "role": el.get("role", ""),
                "selector": el.get("selector", ""),
            }
            if el.get("href"):
                compressed["href"] = el["href"]
            if el.get("input_type"):
                compressed["input_type"] = el["input_type"]
            if el.get("cursor_pointer"):
                compressed["cursor_pointer"] = True
            if el.get("in_shadow_dom"):
                compressed["in_shadow_dom"] = True
            ranked.append(compressed)
            if len(ranked) >= max_elements:
                break

        text = observation.get("text", "") or ""
        compressed_text = text[:max_text_chars]

        return {
            "url": observation.get("url", ""),
            "title": observation.get("title", ""),
            "elements": ranked,
            "text": compressed_text,
            "headings": (observation.get("headings") or [])[:6],
            "alerts": (observation.get("alerts") or [])[:5],
            "dialogs": (observation.get("dialogs") or [])[:3],
            "element_count": len(ranked),
            "compressed": True,
        }


# Additional helper methods for enhanced observation
