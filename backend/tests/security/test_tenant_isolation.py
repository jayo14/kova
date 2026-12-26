"""One signed-in user tries every route against another user's things."""

import uuid

import pytest

from app.modules.executions.evidence_model import Evidence
from tests.security.conftest import API
from tests.security.test_access_control import ROUTES, url_for

SECRET = "ALICE-ONLY-7f3a9c"


@pytest.fixture
async def things(client, alice, sessions):
    """Everything Alice can own, each marked so a leak is recognisable."""

    async def make(path: str, body: dict | None = None) -> dict:
        res = await client.post(f"{API}{path}", json=body or {}, headers=alice["headers"])
        assert res.status_code < 300, f"could not set up {path}: {res.status_code} {res.text[:300]}"
        return res.json()

    project = await make("/projects/", {"name": SECRET, "base_url": "https://app.example.com"})
    pid = project["id"]
    flow = await make("/flows/", {"project_id": pid, "name": SECRET, "steps": [
        {"action": "navigate", "value": "https://app.example.com"}]})
    credential = await make(f"/projects/{pid}/credentials",
                            {"name": SECRET, "email": "owner@example.com", "password": SECRET})
    suite = await make("/suites/", {"project_id": pid, "name": SECRET, "flow_ids": [flow["id"]]})
    integration = await make(f"/projects/{pid}/integrations", {
        "project_id": pid, "provider": "github", "provider_repo_id": f"alice/{SECRET}", "webhook_secret": SECRET})
    token = await make("/auth/tokens", {"name": SECRET})
    execution = await make("/executions/", {"flow_id": flow["id"]})
    exploration = await make("/exploration/", {"url": "https://app.example.com", "goal": SECRET})
    checkup = await make("/checks", {"url": "https://app.example.com"})
    org = (await client.get(f"{API}/orgs/me", headers=alice["headers"])).json()

    evidence_id = uuid.uuid4()
    async with sessions() as db:
        db.add(Evidence(id=evidence_id, execution_id=uuid.UUID(execution["id"]), type="ARTIFACT",
                        title=SECRET, dom_snapshot=SECRET))
        await db.commit()

    return {
        "project_id": pid, "flow_id": flow["id"], "credential_id": credential["id"], "suite_id": suite["id"],
        "integration_id": integration["id"], "id": token["id"], "execution_id": execution["id"],
        "session_id": exploration["id"], "checkup_id": checkup.get("id") or checkup.get("checkup_id"),
        "org_id": org["id"], "user_id": alice["id"], "evidence_id": str(evidence_id),
        "run_id": str(uuid.uuid4()), "validation_id": str(uuid.uuid4()), "validation_run_id": str(uuid.uuid4()),
        "mission_id": "mission-1", "action": "back", "key": "shot.png",
    }


def bodies(t: dict) -> dict:
    """A body each route will accept, so the request gets as far as the ownership check."""
    pid, fid = t["project_id"], t["flow_id"]
    return {
        "/projects/{project_id}": {"name": "mine now"},
        "/projects/{project_id}/flows/{flow_id}": {"name": "mine now"},
        "/projects/{project_id}/knowledge": {},
        "/projects/{project_id}/product-graph": {},
        "/projects/{project_id}/credentials": {"name": "x", "email": "m@example.com", "password": "x"},
        "/projects/{project_id}/credentials/{credential_id}": {"name": "mine now"},
        "/projects/{project_id}/integrations": {"project_id": pid, "provider": "github",
                                                "provider_repo_id": "m/m", "webhook_secret": "x"},
        "/projects/{project_id}/members": {"email": "m@example.com", "user_id": t["user_id"], "role": "admin"},
        "/orgs/{org_id}/members": {"email": "m@example.com", "role": "admin"},
        "/flows/": {"project_id": pid, "name": "planted"},
        "/flows/{flow_id}": {"name": "mine now"},
        "/flows/{flow_id}/visual-reference": {"image_url": "https://example.com/a.png", "step_id": "s1"},
        "/executions/": {"flow_id": fid},
        "/executions/batch": {"execution_ids": [t["execution_id"]]},
        "/executions/{execution_id}/interact": {"type": "click", "x": 1, "y": 1},
        "/suites/": {"project_id": pid, "name": "planted"},
        "/suites/{suite_id}": {"name": "mine now"},
        "/runs": {"project_id": pid, "execution_ids": [t["execution_id"]]},
        "/ci/run": {"project_id": pid},
        "/ci/validate": {"project_id": pid},
        "/exploration/{session_id}/credentials": {"email": "m@example.com", "password": "x", "name": "x"},
        "/exploration/{session_id}/answer": {"question_id": "q", "answer": "a"},
        "/checks/apps/{project_id}/daily": {"enabled": True},
    }


def not_about_one_owner(method: str, path: str) -> bool:
    """Routes that only ever act on the caller's own account."""
    return "{" not in path and method == "GET" or path.startswith(("/auth/", "/billing/", "/checks/keep",
                                                                  "/checks/adopt", "/checks/waitlist",
                                                                  "/integrations/", "/projects/demo"))


def targets_alice(method: str, path: str) -> bool:
    takes_alices_id_in_body = method == "POST" and path in (
        "/flows", "/executions", "/executions/batch", "/suites", "/runs", "/ci/run", "/ci/validate")
    if path.startswith("/auth/tokens/"):
        return True
    return takes_alices_id_in_body or ("{" in path and not not_about_one_owner(method, path))


async def snapshot(client, alice, t: dict) -> list:
    paths = [f"/projects/{t['project_id']}", f"/flows/{t['flow_id']}", f"/suites/{t['suite_id']}",
             f"/projects/{t['project_id']}/credentials", f"/projects/{t['project_id']}/integrations",
             f"/projects/{t['project_id']}/members", f"/orgs/{t['org_id']}/members", "/auth/tokens",
             f"/executions/{t['execution_id']}", f"/exploration/{t['session_id']}", "/flows/", "/suites/"]
    seen = []
    for path in paths:
        res = await client.get(f"{API}{path}", headers=alice["headers"])
        seen.append((path, res.status_code, res.json()))
    return seen


@pytest.mark.asyncio
async def test_a_stranger_can_neither_see_nor_change_anything(client, alice, mallory, things):
    before = await snapshot(client, alice, things)
    by_template = bodies(things)
    problems = []

    # Deletes go last, so that an earlier one cannot make later routes look safe.
    for method, path in sorted(ROUTES, key=lambda r: r[0] == "DELETE"):
        if not targets_alice(method, path):
            continue
        template = path + "/" if path in ("/flows", "/executions", "/suites") else path
        body = by_template.get(template, {})
        res = await client.request(method, url_for(method, path, things), json=body, headers=mallory["headers"],
                                   params={"from": 1, "to": 2} if "diff" in path else None)
        refused = res.status_code in (401, 403, 404) or (
            path == "/executions/batch" and res.status_code < 300
            and all(not r.get("success") for r in res.json().get("results", [])))
        if not refused:
            problems.append(f"{method} {path} -> {res.status_code} {res.text[:160]}")
        elif SECRET in res.text:
            problems.append(f"{method} {path} leaked: {res.text[:160]}")

    for path in ("/projects/", "/flows/", "/executions/", "/suites/", "/checks/apps", "/auth/tokens", "/usage"):
        res = await client.get(f"{API}{path}", headers=mallory["headers"])
        if SECRET in res.text or things["project_id"] in res.text:
            problems.append(f"GET {path} lists Alice's things: {res.text[:160]}")

    assert not problems, "\n".join(problems)
    assert await snapshot(client, alice, things) == before


@pytest.mark.asyncio
async def test_secrets_are_never_read_back(client, alice, things):
    for path in (f"/projects/{things['project_id']}/credentials",
                 f"/projects/{things['project_id']}/credentials/{things['credential_id']}",
                 f"/projects/{things['project_id']}/integrations", "/auth/tokens"):
        res = await client.get(f"{API}{path}", headers=alice["headers"])

        assert res.status_code == 200, res.text
        body = res.text.replace(f'"name":"{SECRET}"', "").replace(f"alice/{SECRET}", "")
        assert SECRET not in body, f"{path} returns a stored secret: {res.text[:300]}"
