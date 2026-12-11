"""Test helpers for authentication without Firebase.

``authenticated_as(user)`` makes the next DRF request appear authenticated as
``user`` with a verified email. ``fake_auth_provider()`` selects the
in-memory ``FakeAuthProvider`` for the duration of the context.
"""

from contextlib import contextmanager
from unittest.mock import patch

from django.test import override_settings

from apps.core.auth.authentication import ProviderAuthentication
from apps.core.auth.factory import get_auth_provider, reset_auth_provider
from apps.core.auth.identity import AuthIdentity
from apps.core.tests.fake_auth import FakeAuthProvider

FAKE_PROVIDER_PATH = "apps.core.tests.fake_auth.FakeAuthProvider"


@contextmanager
def authenticated_as(user):
    """Make the next DRF request authenticate as ``user``, with a verified email."""

    def authenticate(request):
        request.email_verified = True
        request.auth_identity = AuthIdentity(
            subject=user.username,
            email=user.email,
            email_verified=True,
        )
        return (user, None)

    with patch.object(ProviderAuthentication, "authenticate", side_effect=authenticate):
        yield


@contextmanager
def fake_auth_provider():
    """Select the fake auth provider and yield its singleton instance."""
    with override_settings(AUTH_PROVIDER=FAKE_PROVIDER_PATH):
        provider = get_auth_provider()
        try:
            yield provider
        finally:
            FakeAuthProvider.reset()
            reset_auth_provider()
