"""What people paste into the box on the front page."""

from app.config.settings import settings
from app.modules.checks.service import normalise_url


def test_a_bare_domain_is_opened_securely():
    assert normalise_url(" myapp.lovable.app ") == "https://myapp.lovable.app"


def test_a_bare_local_address_is_opened_without_tls(monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_LOCALHOST", True)
    assert normalise_url("localhost:8093") == "http://localhost:8093"
    assert normalise_url("127.0.0.1:8093/shop") == "http://127.0.0.1:8093/shop"
