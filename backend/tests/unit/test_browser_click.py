"""Clicking has to really click, however the element was found."""

import pytest

from app.engine.browser.session import BrowserSession

FORM = """<form onsubmit="document.title='sent';return false">
<input name=user required><input type=password required><button type=submit>Log In</button></form>"""


@pytest.mark.asyncio
@pytest.mark.parametrize("how", ["selector", "element"])
async def test_clicking_submit_sends_the_form(how):
    async with BrowserSession() as browser:
        await browser.page.set_content(FORM)
        await browser.fill("input[name=user]", "a")
        await browser.fill("input[type=password]", "b")

        button = "button[type=submit]"
        await browser.click(button if how == "selector" else browser.page.locator(button).first)

        assert await browser.page.title() == "sent"
