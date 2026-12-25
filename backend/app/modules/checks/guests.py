"""Visitors get a real but anonymous account, so nothing needs a sign-up first."""

import uuid

# ".invalid" is reserved and refused by email validation, so nobody can register it.
GUEST_DOMAIN = "@guest.kova.invalid"

# The only API a guest may use.
GUEST_PATHS = ("/api/v1/checks", "/api/v1/auth/me", "/auth/me")


def new_guest_email() -> str:
    return f"guest-{uuid.uuid4().hex}{GUEST_DOMAIN}"


def is_guest(user) -> bool:
    return str(getattr(user, "email", "") or "").endswith(GUEST_DOMAIN)
