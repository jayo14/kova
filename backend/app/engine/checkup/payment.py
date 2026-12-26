"""Find the button that starts a payment, and tell whether checkout opened.

Kova opens checkout and stops there. It never types a card number and never
presses a button that would take money.
"""

import re
from urllib.parse import urlparse

BUTTON_MARK = "data-kova-buy"

# Words on buttons that open a checkout.
_OPENER = re.compile(
    r"^(buy\b|checkout\b|check out\b|(proceed|continue) to checkout\b|upgrade\b|order now\b|pre-?order\b|donate\b|"
    r"(get|go|start|choose|subscribe to|join|become)\b.{0,20}\b(pro|premium|plus|plan|membership|member|subscription)\b)"
)
# Vague on their own, but beside a price they plainly mean "buy this".
_VAGUE = re.compile(r"^(get started|start now|subscribe|choose|select|join( now| us)?|sign me up|enrol(l)?( now)?|get (it|access|tickets?)( now)?)\W*$")
# Words that suggest the button would finish a payment or lose something.
_FINISHER = re.compile(r"\b(pay|place|confirm|complete|cancel|delete|remove|refund|withdraw|send|transfer)\b")

_PROCESSORS = (
    "checkout.stripe.com", "buy.stripe.com", "js.stripe.com", "paypal.com", "paystack.com", "paystack.co",
    "flutterwave.com", "lemonsqueezy.com", "paddle.com", "gumroad.com", "polar.sh",
)

# Pages worth opening to look for a buy button.
PAGE_WORDS = ("pricing", "plans", "shop", "store", "buy", "upgrade", "products", "order")

_BUTTONS = """
() => [...document.querySelectorAll('a[href], button, [role=button]')]
  .filter(el => {
    const box = el.getBoundingClientRect();
    const form = el.closest('form');
    // A button that submits filled-in fields belongs to the form checks.
    return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden'
      && !el.disabled && !(form && form.querySelector('input:not([type=hidden]), textarea, select'));
  })
  .map((el, i) => {
    if (i === 0) document.querySelectorAll('[data-kova-buy]').forEach(old => old.removeAttribute('data-kova-buy'));
    el.setAttribute('data-kova-buy', String(i));
    // The nearest box around the button that names a price.
    let price = '';
    for (let node = el.parentElement, up = 0; node && node !== document.body && up < 3; node = node.parentElement, up++) {
      const found = node.innerText.match(/[$€£₦]\\s?[1-9][\\d,.]*/);
      if (found) { price = found[0]; break; }
    }
    return { id: String(i), text: (el.innerText || '').trim().slice(0, 60), href: el.href || '', price };
  })
"""

_CARD_FIELDS = (
    "input[autocomplete='cc-number'], input[name*='cardnumber' i], input[placeholder*='card number' i], "
    "input[aria-label*='card number' i]"
)


def opens_checkout(text: str) -> bool:
    words = " ".join(text.lower().split())
    return bool(_OPENER.match(words)) and not _FINISHER.search(words)


async def find_buy_button(page) -> dict | None:
    buttons = [
        button for button in await page.evaluate(_BUTTONS)
        if not _FINISHER.search(urlparse(button["href"]).query.lower())
    ]
    plain = next((b for b in buttons if opens_checkout(b["text"])), None)
    priced = next(
        (b for b in buttons if b["price"] and not b["href"] and _VAGUE.match(" ".join(b["text"].lower().split()))), None
    )
    return plain or priced


def is_processor(url: str) -> bool:
    host = (urlparse(url).hostname or "").lower()
    return any(host == known or host.endswith(f".{known}") for known in _PROCESSORS)


async def payment_box_showing(page) -> bool:
    """A card field, or a payment provider's page or visible frame."""
    if is_processor(page.url) and (urlparse(page.url).hostname or "") != "js.stripe.com":
        return True
    if await page.locator(_CARD_FIELDS).count():
        return True
    # Providers also load hidden frames on ordinary pages, so size matters.
    for element in await page.locator("iframe").all():
        if is_processor(await element.get_attribute("src") or ""):
            box = await element.bounding_box()
            if box and box["width"] > 200 and box["height"] > 100:
                return True
    return False
