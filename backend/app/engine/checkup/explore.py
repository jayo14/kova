"""Find things in an app Kova has never seen, the way a person does.

People do not read every page. They follow whatever smells most like what they
want, close whatever is in the way, open the menu, try the obvious button, and
go back when it was a dead end. Kova does the same: it keeps a list of places
it could go next, ordered by how promising they look for the things it has not
found yet, and stops as soon as it has found them.

Looking around never writes anything. While Kova tries a button, every request
that is not a read is blocked, so a stranger's app cannot be changed by it.
"""

import logging
import re
from dataclasses import dataclass, field
from urllib.parse import urldefrag, urljoin, urlparse

logger = logging.getLogger(__name__)

# What each goal smells like: words a person would click on hoping to get there.
SCENT: dict[str, dict[str, int]] = {
    "payment": {
        r"pric": 10, r"\bplans?\b": 9, r"member": 8, r"upgrade": 9, r"subscri(be|ption)": 5, r"\bshop\b": 8,
        r"\bstore\b": 7, r"\bbuy\b": 10, r"\border\b": 7, r"donat": 8, r"add to (cart|basket|bag)": 10,
        r"\b(cart|basket|bag)\b": 9, r"checkout": 10, r"products?\b": 5, r"collections?\b": 5, r"courses?\b": 4,
        r"tickets?\b": 7, r"\bbook\b": 4, r"[$€£₦]\s?\d": 6,
    },
    "signup": {
        r"sign ?up": 10, r"register": 10, r"create (an |your )?(free )?account": 10, r"get started": 8,
        r"\bjoin\b": 7, r"start (free|now|here|your)": 7, r"try (it|for)": 5, r"\baccount\b": 4,
    },
    "login": {
        r"log ?in": 10, r"sign ?in": 10, r"\baccount\b": 6, r"\bportal\b": 5, r"workspace": 3, r"start here": 3,
    },
    "contact": {
        r"contact": 10, r"get in touch": 10, r"talk (to|with)": 8, r"support": 6, r"help\b": 4, r"\babout\b": 2,
    },
    "subscribe": {r"newsletter": 10, r"subscribe": 6, r"waiting ?list|waitlist": 10},
    "search": {r"search": 10},
}

# Words that open more of the page without saying what is behind them.
_OPENERS = re.compile(r"\b(menu|more|navigation|start here)\b")
# Never pressed while looking: these finish something, or take something away.
_NEVER_PRESS = re.compile(
    r"\b(pay|place|confirm|complete|cancel|delete|remove|refund|withdraw|transfer|send|submit|save|"
    r"log ?out|sign ?out|unsubscribe|deactivate|close account)\b"
)
# Putting something in a basket creates it in the app, so it needs the owner's permission.
_ADDS = re.compile(r"add to (cart|basket|bag)")
_NEVER_FOLLOW = ("logout", "log-out", "signout", "sign-out", "delete", "remove", "unsubscribe", "/api/")
_FILE_ENDINGS = (".pdf", ".zip", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".mp4", ".dmg", ".exe")

MOVE_MARK = "data-kova-move"
MAX_PLACES = 24
MAX_DEPTH = 4
MAX_SECONDS = 150
# Places that smell of nothing are worth a few looks, not the whole budget.
LONG_SHOT = 10
MAX_LONG_SHOTS = 5

_MOVES = """
() => {
  const visible = el => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden';
  };
  for (const el of document.querySelectorAll('[data-kova-move]')) el.removeAttribute('data-kova-move');
  return [...document.querySelectorAll('a[href], button, [role=button], [role=menuitem], [role=tab], summary')]
    .filter(el => visible(el) && !el.disabled)
    .map((el, i) => {
      el.setAttribute('data-kova-move', String(i));
      const image = el.querySelector('img[alt]');
      const label = (el.innerText || el.getAttribute('aria-label') || el.title || (image && image.alt) || '')
        .trim().replace(/\\s+/g, ' ').slice(0, 60);
      const href = el.tagName === 'A' ? el.getAttribute('href') : null;
      const form = el.closest('form');
      return {
        id: String(i),
        label,
        url: href && !href.startsWith('#') && !href.toLowerCase().startsWith('javascript:') ? el.href : '',
        submits: !!form && !!form.querySelector('input:not([type=hidden]), textarea, select'),
        toggle: el.hasAttribute('aria-expanded') || el.hasAttribute('aria-haspopup'),
      };
    });
}
"""

# A banner or pop-up sitting over the page, and the button that gets it out of the way.
_DISMISS = """
() => {
  const wanted = [/^(reject|decline)( all)?$/, /^(only )?(necessary|essential)( only| cookies)?$/,
                  /^(no,? thanks|not now|maybe later|close|dismiss|×|✕)$/, /^(got it|ok|okay|i agree|accept( all)?( cookies)?)$/];
  const covering = el => {
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.position === 'fixed' || node.getAttribute('role') === 'dialog') {
        return !node.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea');
      }
    }
    return false;
  };
  const buttons = [...document.querySelectorAll('button, [role=button], a')].filter(el => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && covering(el);
  });
  for (const pattern of wanted) {
    const found = buttons.find(el =>
      pattern.test((el.innerText || el.getAttribute('aria-label') || '').trim().toLowerCase()));
    if (found) { found.click(); return true; }
  }
  return false;
}
"""


@dataclass
class Route:
    """How to get somewhere again: an address, then the things pressed there."""

    url: str
    presses: list[str] = field(default_factory=list)

    def steps(self) -> list[str]:
        return [f"Open {self.url}"] + [f"Press '{label}'" for label in self.presses]


def scent(label: str, address: str, wanted: set[str]) -> int:
    """How much this looks like a way to something still being looked for."""
    words = f"{label} {urlparse(address).path.replace('-', ' ').replace('_', ' ').replace('/', ' ')}".lower()
    best = max(
        (weight for goal in wanted for pattern, weight in SCENT[goal].items() if re.search(pattern, words)),
        default=0,
    )
    return max(best, 3 if _OPENERS.search(label.lower()) else 0)


async def clear_the_way(page) -> None:
    """Close cookie banners and pop-ups, choosing to refuse where there is a choice."""
    try:
        for _ in range(3):
            if not await page.evaluate(_DISMISS):
                return
            await page.wait_for_timeout(200)
    except Exception as swallowed:
        logger.debug("Ignored %s in clear_the_way", type(swallowed).__name__)  # A page that navigated while being tidied has nothing left to close.


async def press(page, label: str) -> bool:
    """Press the visible thing with this label. False when it is no longer there."""
    wanted = [move for move in await page.evaluate(_MOVES) if move["label"] == label and not move["submits"]]
    if not wanted:
        return False
    await page.locator(f"[{MOVE_MARK}='{wanted[0]['id']}']").click(timeout=4000)
    return True


async def moves(page, wanted: set[str], may_add: bool) -> list[tuple[int, str, str]]:
    """Places to go from here as (promise, address to open or "", label to press or "")."""
    here = urldefrag(page.url)[0]
    host = urlparse(here).netloc
    found: list[tuple[int, str, str]] = []
    for move in await page.evaluate(_MOVES):
        label, address = move["label"], urldefrag(urljoin(here, move["url"]))[0] if move["url"] else ""
        lowered = f"{label} {address}".lower()
        if address:
            parsed = urlparse(address)
            if (parsed.netloc != host or parsed.scheme not in ("http", "https") or address == here
                    or parsed.path.endswith(_FILE_ENDINGS) or any(word in lowered for word in _NEVER_FOLLOW)):
                continue
            promise = scent(label, address, wanted)
            # An unpromising link is still worth a look when nothing better is left.
            found.append((max(promise, 1), address, ""))
        elif label and not move["submits"] and not _NEVER_PRESS.search(label.lower()):
            if _ADDS.search(label.lower()) and not may_add:
                continue
            promise = scent(label, "", wanted) or (3 if move["toggle"] else 0)
            if promise:
                found.append((promise, "", label))
    return found
