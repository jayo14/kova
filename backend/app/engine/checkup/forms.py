"""Recognise the forms on a page and fill them with harmless test data."""

import re
import secrets
from dataclasses import dataclass, field

# Tags every visible field and its submit button so they can be clicked later,
# including "forms" that single-page apps build without a <form> element.
_DESCRIBE_FORMS = """
() => {
  const visible = el => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden';
  };
  // Marks from an earlier look would otherwise be on two elements at once.
  for (const name of ['data-kova-field', 'data-kova-submit']) {
    for (const el of document.querySelectorAll('[' + name + ']')) el.removeAttribute(name);
  }
  const fields = [...document.querySelectorAll('input, textarea, select')]
    .filter(el => !['hidden', 'submit', 'button', 'image', 'reset', 'file'].includes(el.type))
    .filter(visible);
  const groups = new Map();
  for (const el of fields) {
    let root = el.closest('form');
    if (!root) {
      root = el.parentElement;
      while (root && root !== document.body && !root.querySelector('button, input[type=submit]')) {
        root = root.parentElement;
      }
    }
    if (!root) continue;
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(el);
  }
  let formIndex = 0;
  return [...groups.entries()].map(([root, members]) => {
    const id = String(formIndex++);
    const buttons = [...root.querySelectorAll('button, input[type=submit]')].filter(visible);
    const button = buttons.find(b => b.type === 'submit') || buttons[buttons.length - 1];
    if (button) button.setAttribute('data-kova-submit', id);
    return {
      id,
      button: button ? (button.innerText || button.value || '').trim().slice(0, 60) : null,
      fields: members.map((el, i) => {
        el.setAttribute('data-kova-field', id + '-' + i);
        const label = el.labels && el.labels[0] ? el.labels[0].innerText : '';
        return {
          ref: id + '-' + i,
          tag: el.tagName.toLowerCase(),
          type: (el.getAttribute('type') || '').toLowerCase(),
          hint: [el.name, el.id, el.placeholder, el.autocomplete, label,
                 el.getAttribute('aria-label')].filter(Boolean).join(' ').toLowerCase(),
          required: el.required,
        };
      }),
    };
  });
}
"""

SIGNUP, LOGIN, CONTACT, SUBSCRIBE, SEARCH = "signup", "login", "contact", "subscribe", "search"

_NEVER_SUBMIT = ("card number", "cardnumber", "cc-number", "cvc", "cvv", "iban", "delete", "remove", "pay ", "purchase")


@dataclass
class Form:
    id: str
    kind: str
    button: str
    fields: list[dict] = field(default_factory=list)


def classify(fields: list[dict], button: str, page_text: str) -> str | None:
    """Return the kind of form, or None for one Kova should leave alone."""
    hints = " ".join(f"{f['type']} {f['hint']}" for f in fields)
    words = f"{button} {page_text}".lower()
    if any(term in f"{hints} {button.lower()} " for term in _NEVER_SUBMIT):
        return None

    passwords = [f for f in fields if f["type"] == "password"]
    if passwords:
        creating = (
            len(passwords) > 1
            or "new-password" in hints
            or any(term in button.lower() for term in ("sign up", "signup", "register", "create", "join", "get started"))
        )
        if creating:
            return SIGNUP
        if any(term in button.lower() for term in ("log in", "login", "sign in", "signin")):
            return LOGIN
        return SIGNUP if any(term in words for term in ("sign up", "create account", "create your account")) else LOGIN

    if any(f["type"] == "search" or "search" in f["hint"] for f in fields):
        return SEARCH
    has_email = any(f["type"] == "email" or "email" in f["hint"] for f in fields)
    # "Sign in", an email box and "Continue": the password is on the next step.
    if (has_email and len(fields) == 1 and button.strip().lower() in ("continue", "next")
            and re.search(r"log ?in|sign ?in", words)):
        return LOGIN
    if any(f["tag"] == "textarea" for f in fields):
        return CONTACT
    if has_email:
        return SUBSCRIBE if len(fields) == 1 else CONTACT
    return None


async def find_forms(page) -> list[Form]:
    heading = page.locator("h1, h2").locator("visible=true")
    headings = " ".join(await heading.all_inner_texts()) if await heading.count() else ""
    title = f"{page.url} {await page.title()} {headings}"
    forms = []
    for raw in await page.evaluate(_DESCRIBE_FORMS):
        if not raw["button"] and raw["button"] != "":
            continue
        kind = classify(raw["fields"], raw["button"], title)
        if kind:
            forms.append(Form(id=raw["id"], kind=kind, button=raw["button"], fields=raw["fields"]))
    return forms


def test_value(spec: dict, token: str) -> str:
    """A value that is obviously a test, and undeliverable if it gets emailed."""
    kind, hint = spec["type"], spec["hint"]
    if kind == "email" or "email" in hint:
        return f"kova-check+{token}@example.com"
    if kind == "password":
        return f"Kova-{token}-9!"
    if kind == "tel" or "phone" in hint:
        return "+15555550100"
    if kind == "url" or "website" in hint:
        return "https://example.com"
    if kind == "number":
        return "1"
    if kind == "date":
        return "2000-01-01"
    if "user" in hint:
        return f"kovacheck{token}"
    if "name" in hint:
        return "Kova Check"
    if spec["tag"] == "textarea":
        return "This is an automated test message from Kova. No reply is needed."
    return "Kova test"


async def fill(page, form: Form, login: dict | None = None) -> None:
    token = secrets.token_hex(4)
    for spec in form.fields:
        target = page.locator(f"[data-kova-field='{spec['ref']}']")
        if spec["type"] in ("checkbox", "radio"):
            if spec["required"] or "terms" in spec["hint"] or "agree" in spec["hint"]:
                await target.check(timeout=3000)
            continue
        if spec["tag"] == "select":
            values = await target.evaluate("el => [...el.options].map(o => o.value).filter(Boolean)")
            if values:
                await target.select_option(values[0], timeout=3000)
            continue
        if login and spec["type"] == "password":
            value = login["password"]
        elif login and (spec["type"] in ("email", "text", "")):
            value = login["email"]
        else:
            value = test_value(spec, token)
        await target.fill(value, timeout=3000)
