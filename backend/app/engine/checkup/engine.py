"""Use a live app the way a visitor would and report what works.

Every result shown to the owner comes from actually doing the thing. A failure
is only called broken on concrete evidence (an error page, a server error, a
crash, or a button that does nothing), and only after it fails twice.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from urllib.parse import urldefrag, urljoin, urlparse

from app.engine.browser.masking import build_mask_locators, configured_extra_mask_selectors
from app.engine.browser.session import BrowserSession
from app.engine.checkup import explore
from app.engine.checkup import forms as form_tools
from app.engine.checkup import payment as payment_tools
from app.engine.checkup.report import (
    BROKEN,
    NEEDS_HELP,
    NEEDS_LOGIN,
    NEEDS_OWNERSHIP,
    NEEDS_PERMISSION,
    WORKS,
    CheckResult,
    fix_prompt,
)

logger = logging.getLogger(__name__)

# Owners add <meta name="kova-verification" content="..."> to their home page.
OWNERSHIP_META = "kova-verification"

MAX_LINKS = 8
# Addresses people type when they cannot find the link.
_GUESSES = {"payment": "/pricing", "login": "/login", "signup": "/signup", "contact": "/contact"}
MAX_FORM_CHECKS = 3
NAVIGATION_TIMEOUT_MS = 30000

# Following these could sign someone out, spend money or destroy data.
_UNSAFE_LINK_WORDS = ("logout", "log-out", "signout", "sign-out", "delete", "remove", "unsubscribe",
                      "checkout", "/pay", "billing", "purchase", "/api/")
_FILE_ENDINGS = (".pdf", ".zip", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".mp4", ".dmg", ".exe")
_ERROR_PAGE_WORDS = ("404", "page not found", "application error", "internal server error",
                     "something went wrong", "502 bad gateway", "this page could not be found")
_FAILURE_WORDS = ("something went wrong", "error occurred", "server error", "unexpected error",
                  "failed to", "could not be completed", "try again later", "network error")
_SUCCESS_WORDS = ("thank", "success", "welcome", "received", "check your email", "check your inbox",
                  "message sent", "subscribed", "verify your", "dashboard", "signed in", "logged in")
_REJECTION_WORDS = ("invalid", "incorrect", "wrong password", "not found", "already", "required",
                    "please enter", "too short", "not allowed", "captcha")

_FORM_TITLES = {
    form_tools.SIGNUP: "People can sign up",
    form_tools.LOGIN: "People can log in",
    form_tools.CONTACT: "Your contact form sends",
    form_tools.SUBSCRIBE: "People can subscribe",
    form_tools.SEARCH: "Search works",
}
_FORM_ORDER = list(_FORM_TITLES)
# (check title, current page address, JPEG screenshot)
Progress = Callable[[str, str, bytes | None], Awaitable[None]]
OnResult = Callable[[CheckResult, bytes | None], Awaitable[None]]


class AppUnreachable(Exception):
    """The address could not be opened at all."""


@dataclass
class _Signals:
    """Things that go wrong behind the page."""

    errors: list[str]
    server_errors: list[str]
    writes: list[int]

    def clear(self) -> None:
        self.errors.clear()
        self.server_errors.clear()
        self.writes.clear()


class Checkup:
    def __init__(
        self,
        url: str,
        *,
        owner_token: str | None = None,
        allow_test_data: bool = False,
        login: dict | None = None,
        on_progress: Progress | None = None,
        on_result: OnResult | None = None,
        browser: BrowserSession | None = None,
    ):
        self.url = url
        self.owner_token = owner_token
        self._owned = False
        self.allow_test_data = allow_test_data
        self.login = login
        self._on_progress = on_progress
        self._on_result = on_result
        self._browser = browser or BrowserSession(headless=True)
        self._signals = _Signals([], [], [])
        self._routes: dict[str, explore.Route] = {}
        self.results: list[CheckResult] = []

    async def run(self) -> list[CheckResult]:
        await self._browser.start()
        try:
            links = await self._check_home()
            if links is not None:
                await self._check_links(links)
                self._owned = await self._proves_ownership()
                await self._look_around()
                await self._check_payment()
                await self._check_forms()
            return self.results
        finally:
            await self._browser.close()

    # --- browser helpers -------------------------------------------------

    async def _fresh_page(self):
        await self._browser.fresh_context()
        page = self._browser.page
        self._signals = signals = _Signals([], [], [])

        def on_response(response):
            request = response.request
            if request.resource_type not in ("document", "fetch", "xhr"):
                return
            if request.method != "GET":
                signals.writes.append(response.status)
            if response.status >= 500:
                signals.server_errors.append(f"{request.method} {_path(response.url)} answered {response.status}")

        page.on("pageerror", lambda error: signals.errors.append(str(error).split("\n")[0]))
        page.on("response", on_response)
        return page

    async def _open(self, page, url: str) -> int | None:
        response = await page.goto(url, wait_until="domcontentloaded", timeout=NAVIGATION_TIMEOUT_MS)
        await _settle(page)
        return response.status if response else None

    async def _go(self, page, route: explore.Route) -> int | None:
        """Get back to a place found earlier."""
        status = await self._open(page, route.url)
        await explore.clear_the_way(page)
        for label in route.presses:
            if not await explore.press(page, label):
                break
            await _settle(page)
            await explore.clear_the_way(page)
        return status

    async def _screenshot(self, page) -> bytes | None:
        try:
            return await page.screenshot(
                type="jpeg",
                quality=55,
                mask=build_mask_locators(page, configured_extra_mask_selectors()),
                mask_color="#D9CBB8",  # The default is a pink that looks like a fault.
                timeout=10000,
            )
        except Exception as error:
            logger.debug("Screenshot failed: %s", error)
            return None

    async def _progress(self, title: str, page) -> None:
        if self._on_progress:
            await self._on_progress(title, page.url, await self._screenshot(page))

    async def _record(self, result: CheckResult, page) -> None:
        if result.status == BROKEN:
            result.fix_prompt = fix_prompt(self.url, result)
        self.results.append(result)
        if self._on_result:
            await self._on_result(result, await self._screenshot(page))

    async def _confirmed(self, attempt: Callable[[], Awaitable[tuple[CheckResult, object]]]) -> None:
        """Run a check, and run it again before calling anything broken."""
        result, page = await attempt()
        if result.status == BROKEN:
            second, page = await attempt()
            if second.status != BROKEN:
                second.summary += " (It failed once and worked on a second try.)"
            result = second
        await self._record(result, page)

    # --- checks ----------------------------------------------------------

    async def _check_home(self) -> list[dict] | None:
        links: list[dict] = []

        async def attempt():
            page = await self._fresh_page()
            result = CheckResult("home", "Your app loads", WORKS, "Your home page opens and shows content.",
                                 steps=[f"Open {self.url}"], page_url=self.url)
            try:
                status = await self._open(page, self.url)
            except Exception as error:
                if not self.results and not links:
                    raise AppUnreachable(str(error).split("\n")[0]) from error
                raise
            await self._progress(result.title, page)
            text = await _visible_text(page)
            controls = await page.locator("a[href], button, input, textarea, select").count()
            result.details = self._signals.server_errors + self._signals.errors
            if status and status >= 400:
                result.status, result.summary = BROKEN, f"Your home page answers with error {status}."
            elif len(text) < 2 and not controls:
                result.status, result.summary = BROKEN, "Your home page is blank."
            elif self._signals.server_errors:
                result.status, result.summary = BROKEN, "Part of your home page fails to load from the server."
            elif self._signals.errors:
                result.summary += " The browser reported a script error, which may be worth a look."
            links[:] = await _same_site_links(page)
            return result, page

        await self._confirmed(attempt)
        home = self.results[-1]
        # With no usable home page there is nothing further to try.
        return None if home.status == BROKEN and not links else links

    async def _proves_ownership(self) -> bool:
        """Whether the site's own home page carries this owner's tag.

        Always the root of the site, so a page someone merely has on a shared
        address cannot vouch for the whole of it.
        """
        if not self.owner_token:
            return False
        try:
            page = await self._fresh_page()
            await self._open(page, urljoin(self.url, "/"))
            if not _same_host(page.url, self.url):
                return False
            tags = page.locator(f"head meta[name='{OWNERSHIP_META}']")
            return any([await tags.nth(i).get_attribute("content") == self.owner_token
                        for i in range(await tags.count())])
        except Exception as error:
            logger.debug("Could not look for the ownership tag: %s", error)
            return False

    async def _check_links(self, links: list[dict]) -> None:
        targets = [link for link in links if _safe_to_follow(link["url"])][:MAX_LINKS]
        if not targets:
            return

        async def attempt():
            page = await self._fresh_page()
            failed: list[tuple[str, str]] = []
            for link in targets:
                try:
                    status = await self._open(page, link["url"])
                    heading = (await _heading(page)).lower()
                    text = await _visible_text(page)
                    if status and status >= 400:
                        failed.append((link["url"], f"{_path(link['url'])} answers with error {status}"))
                    elif any(word in heading for word in _ERROR_PAGE_WORDS):
                        failed.append((link["url"], f"{_path(link['url'])} shows '{heading[:60]}'"))
                    elif len(text) < 2 and not await page.locator("input, button, img, canvas, video").count():
                        failed.append((link["url"], f"{_path(link['url'])} is blank"))
                except Exception as error:
                    failed.append((link["url"], f"{_path(link['url'])} does not open: {str(error).splitlines()[0][:120]}"))
                await self._progress("Your pages open", page)

            result = CheckResult("links", "Your pages open", WORKS,
                                 f"Checked {len(targets)} {'page' if len(targets) == 1 else 'pages'} linked from your home page. All open.",
                                 steps=[f"Open {self.url}"], page_url=self.url)
            if failed:
                result.status = BROKEN
                result.summary = "Some links on your home page lead to broken pages."
                result.page_url = failed[0][0]
                result.steps.append(f"Follow the link to {_path(failed[0][0])}")
                result.details = [reason for _, reason in failed]
                try:
                    await self._open(page, failed[0][0])
                except Exception as swallowed:
                    logger.debug("Ignored %s in attempt", type(swallowed).__name__)
            return result, page

        await self._confirmed(attempt)

    async def _next_step(self, page, first) -> "form_tools.Form | None":
        """Sign-ins that ask for the email first: continue, then fill in the password."""
        self._signals.clear()
        await page.locator(f"[data-kova-submit='{first.id}']").click(timeout=5000)
        await _settle(page, extra_ms=1000)
        second = next(
            (f for f in await form_tools.find_forms(page) if any(x["type"] == "password" for x in f.fields)), None
        )
        if second:
            await form_tools.fill(page, second, self.login)
        return second

    # --- finding things ---------------------------------------------------

    async def _look_around(self) -> None:
        """Explore until the payment button and each kind of form is found, or the budget is spent."""
        wanted = set(explore.SCENT)
        may_add = self._owned and self.allow_test_data
        # (promise, order, route, depth): the most promising place is visited next.
        frontier: list[tuple[int, int, explore.Route, int]] = [(100, 0, explore.Route(self.url), 0)]
        seen: set[tuple] = {(self.url, ())}
        guessed = False
        visited = 0
        long_shots = 0
        page = await self._fresh_page()
        deadline = asyncio.get_running_loop().time() + explore.MAX_SECONDS

        while visited < explore.MAX_PLACES and asyncio.get_running_loop().time() < deadline and wanted - {"search", "subscribe"}:
            if not frontier:
                if guessed:
                    break
                guessed = True
                frontier = [
                    (1, len(seen) + n, explore.Route(urljoin(self.url, path)), explore.MAX_DEPTH)
                    for n, (goal, path) in enumerate(_GUESSES.items()) if goal in wanted
                ]
                continue
            frontier.sort(key=lambda entry: (-entry[0], entry[3], entry[1]))
            promise, _, route, depth = frontier.pop(0)
            if not guessed and promise <= explore.LONG_SHOT:
                if long_shots >= explore.MAX_LONG_SHOTS:
                    frontier = []
                    continue
                long_shots += 1
            try:
                before = await self._visit(page, route, may_add)
                if before is None:
                    continue
                visited += 1
                await self._progress("Looking around your app", page)
                await self._notice(page, route, wanted)
                if depth >= explore.MAX_DEPTH or not _same_host(page.url, self.url):
                    continue
                here = (urldefrag(page.url)[0], await _heading(page))
                for promise, address, label in await explore.moves(page, wanted, may_add):
                    onward = explore.Route(address) if address else explore.Route(route.url, [*route.presses, label])
                    # A button does the same thing however one came to this screen,
                    # so it is pressed once and not again after every other button.
                    key = (address, ()) if address else (*here, label)
                    if key not in seen:
                        seen.add(key)
                        # Nearer places win when two look equally promising.
                        frontier.append((promise * 10 - depth, len(seen), onward, depth + 1))
            except Exception as error:
                logger.debug("Dead end at %s %s: %s", route.url, route.presses, error)
                page = await self._fresh_page()

    async def _visit(self, page, route: explore.Route, may_add: bool):
        """Go to a place while only reading. None when it is not a real page."""
        allowed_writes = [label for label in route.presses if may_add and explore._ADDS.search(label.lower())]

        async def reads_only(request_route):
            if request_route.request.method in ("GET", "HEAD", "OPTIONS"):
                await request_route.fallback()
            else:
                await request_route.abort()

        status = await self._open(page, route.url)
        if status and status >= 400:
            return None
        await explore.clear_the_way(page)
        if route.presses:
            if not allowed_writes:
                await page.route("**/*", reads_only)
            try:
                for label in route.presses:
                    if not await explore.press(page, label):
                        return None
                    await _settle(page)
                    await explore.clear_the_way(page)
            finally:
                if not allowed_writes:
                    await page.unroute("**/*", reads_only)
        return page

    async def _notice(self, page, route: explore.Route, wanted: set[str]) -> None:
        """Remember what is here, so it can be checked later."""
        if "payment" in wanted:
            button = await payment_tools.find_buy_button(page)
            # A shop's "Add to cart" is a step towards paying, not the end of it.
            if button and not explore._ADDS.search(button["text"].lower()):
                self._routes["payment"] = route
                wanted.discard("payment")
            elif not self._owned and await page.get_by_role("button", name=explore._ADDS).count():
                self._routes.setdefault("basket", route)
        for form in await form_tools.find_forms(page):
            if form.kind in wanted:
                self._routes[form.kind] = route
                wanted.discard(form.kind)

    # --- payment ----------------------------------------------------------

    async def _check_payment(self) -> None:
        route = self._routes.get("payment")
        if route:
            await self._confirmed(lambda: self._try_payment(route))
            return
        shop = self._routes.get("basket")
        if shop:
            page = await self._fresh_page()
            await self._go(page, shop)
            await self._record(CheckResult(
                "payment", "People can pay you", NEEDS_HELP,
                "Show Kova this app is yours and it will add something to your basket and open checkout.",
                needs=NEEDS_OWNERSHIP, page_url=page.url,
            ), page)

    async def _try_payment(self, route: explore.Route):
        """Press the buy button and see whether checkout opens. Nothing is paid."""
        page = await self._fresh_page()
        await self._go(page, route)
        url = page.url
        result = CheckResult("payment", "People can pay you", NEEDS_HELP,
                             "Kova could not find your buy button a second time.", page_url=url)
        button = await payment_tools.find_buy_button(page)
        if button is None:
            return result, page
        name = button["text"]
        await self._progress(result.title, page)

        # Starting a checkout creates something in the app, so it is for the owner to allow.
        if not self._owned:
            result.needs = NEEDS_OWNERSHIP
            result.summary = "Show Kova this app is yours and it will try your checkout."
            return result, page
        if not _same_host(page.url, self.url):
            result.summary = "This button is on another website, so Kova left it alone."
            return result, page
        if not self.allow_test_data:
            result.needs = NEEDS_PERMISSION
            result.summary = f"Allow it and Kova will press '{name}' to see checkout open. Nothing is paid."
            return result, page

        result.steps = [*route.steps(), f"Press '{name}'"]
        before_url, before_text = page.url, await _visible_text(page)
        self._signals.clear()
        popups = []
        page.on("popup", lambda popup: popups.append(popup))
        try:
            await page.locator(f"[{payment_tools.BUTTON_MARK}='{button['id']}']").click(timeout=5000)
        except Exception:
            result.status, result.summary = BROKEN, f"The '{name}' button cannot be clicked."
            return result, page
        await _settle(page, extra_ms=2000)
        if popups:
            page = popups[-1]
            await _settle(page, extra_ms=1000)

        after_text = await _visible_text(page)
        new_words = _new_text(before_text, after_text)
        alert = await _alert_text(page)
        said = f"{alert} {new_words}".lower()
        heading = (await _heading(page)).lower()
        result.details = self._signals.server_errors + self._signals.errors + ([alert] if alert else [])

        if self._signals.server_errors:
            result.status, result.summary = BROKEN, f"Pressing '{name}' causes a server error."
        elif await payment_tools.payment_box_showing(page):
            result.status, result.summary = WORKS, f"Pressing '{name}' opens checkout. Nothing was paid."
        elif any(word in said for word in _FAILURE_WORDS):
            result.status, result.summary = BROKEN, f"Pressing '{name}' shows an error message."
        elif page.url != before_url and any(word in heading for word in _ERROR_PAGE_WORDS):
            result.status, result.summary = BROKEN, f"'{name}' leads to a broken page."
        elif await page.locator("input[type=password]:visible").count():
            result.summary = f"'{name}' asks people to sign in first, so Kova could not reach checkout."
        elif self._signals.errors:
            result.status, result.summary = BROKEN, f"Pressing '{name}' crashes a script on the page."
        elif self._signals.writes and any(code >= 400 for code in self._signals.writes):
            result.status, result.summary = BROKEN, f"Your app refuses the request sent by '{name}'."
        elif page.url == before_url and not new_words and not self._signals.writes:
            result.status, result.summary = BROKEN, f"Nothing happens when you press '{name}'."
        else:
            result.summary = f"Kova pressed '{name}' but could not find a payment box."
        return result, page

    async def _check_forms(self) -> None:
        found = [kind for kind in _FORM_ORDER if kind in self._routes]
        for kind in found[:MAX_FORM_CHECKS]:
            await self._confirmed(lambda kind=kind: self._try_form(kind, self._routes[kind]))

    async def _try_form(self, kind: str, route: explore.Route):
        page = await self._fresh_page()
        title = _FORM_TITLES[kind]
        await self._go(page, route)
        url = page.url
        form = next((f for f in await form_tools.find_forms(page) if f.kind == kind), None)
        result = CheckResult(kind, title, NEEDS_HELP, "Kova could not find this form a second time.", page_url=url)
        if form is None:
            return result, page
        await self._progress(title, page)

        # Searching only reads. Anything else is sent for the owner alone, and
        # never on a page that turned out to be on someone else's site.
        if kind != form_tools.SEARCH:
            if not self._owned:
                result.needs = NEEDS_OWNERSHIP
                result.summary = (
                    "Kova did not find your tag on the home page. Publish your app, then try again."
                    if self.allow_test_data
                    else "Show Kova this app is yours and it will try this form."
                )
                return result, page
            if not _same_host(page.url, self.url):
                result.summary = "This form is on another website, so Kova left it alone."
                return result, page
        if kind == form_tools.LOGIN and not self.login:
            result.summary = "Give Kova a test login and it will check that signing in works."
            result.needs = NEEDS_LOGIN
            return result, page
        if kind in (form_tools.SIGNUP, form_tools.CONTACT, form_tools.SUBSCRIBE) and not self.allow_test_data:
            result.summary = "Checking this sends test data to your app. Allow it and Kova will try."
            result.needs = NEEDS_PERMISSION
            return result, page

        button = form.button or "the submit button"
        result.steps = [*route.steps(), "Fill in the form with test details", f"Press '{button}'"]
        try:
            await form_tools.fill(page, form, self.login if kind == form_tools.LOGIN else None)
            if kind == form_tools.LOGIN and not any(f["type"] == "password" for f in form.fields):
                form = await self._next_step(page, form)
                if form is None:
                    result.summary = "Kova entered the email but never saw a password box, so it could not check signing in."
                    return result, page
                button = form.button or button
                result.steps.append(f"Press '{button}'")
        except Exception as error:
            result.summary = "Kova could not fill in this form, so it could not check it."
            result.details = [str(error).splitlines()[0]]
            return result, page

        before_url, before_text = page.url, await _visible_text(page)
        self._signals.clear()
        try:
            await page.locator(f"[data-kova-submit='{form.id}']").click(timeout=5000)
        except Exception:
            result.status = BROKEN
            result.summary = f"The '{button}' button cannot be clicked."
            return result, page
        await _settle(page, extra_ms=1500)

        after_text = await _visible_text(page)
        new_words = _new_text(before_text, after_text)
        alert = await _alert_text(page)
        still_asking = await page.locator("input[type=password]:visible").count()
        result.details = self._signals.server_errors + self._signals.errors + ([alert] if alert else [])
        said = f"{alert} {new_words}".lower()
        moved = _path(page.url) != _path(before_url)
        signed_in = kind == form_tools.LOGIN and moved and not still_asking

        if self._signals.server_errors:
            result.status, result.summary = BROKEN, f"Pressing '{button}' causes a server error."
        elif any(word in said for word in _FAILURE_WORDS):
            result.status, result.summary = BROKEN, f"Pressing '{button}' shows an error message."
        elif any(word in said for word in _REJECTION_WORDS):
            result.summary = (
                "Your app did not accept the test login. Check the email and password."
                if kind == form_tools.LOGIN
                else f"Your app rejected Kova's test details: “{(alert or new_words)[:140]}”"
            )
            result.needs = NEEDS_LOGIN if kind == form_tools.LOGIN else None
        elif signed_in or moved or any(word in said for word in _SUCCESS_WORDS):
            result.status, result.summary = WORKS, f"Pressing '{button}' works."
        elif self._signals.errors:
            result.status, result.summary = BROKEN, f"Pressing '{button}' crashes a script on the page."
        elif self._signals.writes:
            if all(code < 400 for code in self._signals.writes):
                result.status = WORKS
                result.summary = f"Your app accepted it, though the page shows no confirmation after '{button}'."
            else:
                result.status, result.summary = BROKEN, f"Your app refuses the request sent by '{button}'."
                result.details.append(f"The server answered {self._signals.writes[0]}")
        elif not new_words and page.url == before_url:
            if await page.evaluate("() => !!document.querySelector('form :invalid')"):
                result.summary = "The form did not accept Kova's test details, so it could not be checked."
            else:
                result.status, result.summary = BROKEN, f"Nothing happens when you press '{button}'."
        else:
            result.summary = "Something changed on the page, but Kova cannot tell whether it worked."
        return result, page


# --- page reading ---------------------------------------------------------

async def _settle(page, extra_ms: int = 500) -> None:
    try:
        await page.wait_for_load_state("networkidle", timeout=5000)
    except Exception as swallowed:
        logger.debug("Ignored %s in _settle", type(swallowed).__name__)  # Apps that poll are never idle.
    await asyncio.sleep(extra_ms / 1000)


async def _visible_text(page) -> str:
    try:
        return (await page.locator("body").inner_text(timeout=5000)).strip()
    except Exception:
        return ""


async def _heading(page) -> str:
    title = await page.title()
    heading = page.locator("h1").first
    if await heading.count():
        title = f"{title} {await heading.inner_text()}"
    return title.strip()


async def _alert_text(page) -> str:
    alerts = page.locator("[role=alert]:visible, .error:visible, .alert-danger:visible")
    texts = [await alerts.nth(i).inner_text() for i in range(min(await alerts.count(), 3))]
    return " ".join(t.strip() for t in texts if t.strip())


async def _same_site_links(page) -> list[dict]:
    raw = await page.eval_on_selector_all(
        "a[href]", "els => els.map(e => ({url: e.href, text: (e.innerText || '').trim().slice(0, 60)}))"
    )
    home = urlparse(page.url)
    links: dict[str, dict] = {}
    for link in raw:
        url = urldefrag(urljoin(page.url, link["url"]))[0]
        parsed = urlparse(url)
        if parsed.scheme in ("http", "https") and parsed.netloc == home.netloc and parsed.path != home.path:
            links.setdefault(url, {"url": url, "text": link["text"]})
    return list(links.values())


def _same_host(first: str, second: str) -> bool:
    def host(url: str) -> str:
        return urlparse(url).netloc.lower().removeprefix("www.")

    return host(first) == host(second)


def _safe_to_follow(url: str) -> bool:
    lowered = url.lower()
    return not any(word in lowered for word in _UNSAFE_LINK_WORDS) and not urlparse(lowered).path.endswith(_FILE_ENDINGS)


def _new_text(before: str, after: str) -> str:
    old = set(before.splitlines())
    return " ".join(line.strip() for line in after.splitlines() if line.strip() and line not in old)[:600]


def _path(url: str) -> str:
    return urlparse(url).path or "/"
