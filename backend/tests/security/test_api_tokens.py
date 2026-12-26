"""A token limited to some things must not be able to do the others."""

import pytest

from tests.security.conftest import API


async def token_with(client, alice, scopes: list[str]) -> dict:
    res = await client.post(f"{API}/auth/tokens", json={"name": "ci", "scopes": scopes}, headers=alice["headers"])
    assert res.status_code < 300, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body.get('token') or body.get('raw_token')}"}


@pytest.mark.asyncio
@pytest.mark.parametrize("method, path, body", [
    ("POST", "/auth/tokens", {"name": "more", "scopes": ["*"]}),
    ("DELETE", "/auth/me", None),
    ("PATCH", "/auth/me", {"name": "x"}),
    ("POST", "/auth/change-password", {"current_password": "Long-enough-pass-1", "new_password": "Another-pass-22"}),
    ("POST", "/projects/", {"name": "p", "base_url": "https://app.example.com"}),
    ("POST", "/billing/checkout", {"plan": "pro"}),
])
async def test_a_read_only_token_cannot_change_the_account(client, alice, method, path, body):
    headers = await token_with(client, alice, ["flows:read"])

    res = await client.request(method, f"{API}{path}", json=body, headers=headers)

    assert res.status_code == 403, f"{res.status_code}: {res.text[:200]}"


@pytest.mark.asyncio
async def test_a_read_only_token_can_still_read(client, alice):
    headers = await token_with(client, alice, ["flows:read"])

    assert (await client.get(f"{API}/projects/", headers=headers)).status_code == 200


@pytest.mark.asyncio
async def test_a_deleted_token_stops_working(client, alice):
    headers = await token_with(client, alice, ["*"])
    listed = (await client.get(f"{API}/auth/tokens", headers=alice["headers"])).json()

    await client.delete(f"{API}/auth/tokens/{listed[0]['id']}", headers=alice["headers"])

    assert (await client.get(f"{API}/auth/me", headers=headers)).status_code == 401
