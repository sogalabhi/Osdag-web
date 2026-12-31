"""Provider-neutral authentication: identity, factory, cache, sync, DRF and view.

The fake provider (``apps.core.tests.fake_auth``) replaces Firebase for every
test except the small ``FirebaseProvider`` mapping section, which patches the SDK
directly -- the only place Firebase exceptions may appear.
"""

import time

import pytest
from apps.core.auth import identity_cache
from apps.core.auth.authentication import ProviderAuthentication, authenticate_token
from apps.core.auth.errors import (
    AccountDisabledError,
    AuthProviderError,
    ExpiredTokenError,
    InvalidTokenError,
    RevokedTokenError,
    UnsupportedProviderError,
)
from apps.core.auth.factory import get_auth_provider, reset_auth_provider
from apps.core.auth.helpers import user_id_from_request, user_id_from_token
from apps.core.auth.identity import AuthIdentity
from apps.core.auth.providers import firebase as firebase_module
from apps.core.auth.providers.firebase import FirebaseProvider
from apps.core.auth.sync import sync_identity
from apps.core.models import UserAccount
from apps.core.tests.auth_utils import fake_auth_provider
from apps.core.tests.fake_auth import FakeAuthProvider
from asgiref.sync import async_to_sync
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.test import RequestFactory, override_settings
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.test import APIClient, APIRequestFactory

pytestmark = pytest.mark.django_db

LOGIN_URL = "/api/auth/firebase-login/"
DELETE_URL = "/api/auth/delete-account/"


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()
    yield
    cache.clear()


def bearer_request(token):
    return APIRequestFactory().get("/x/", HTTP_AUTHORIZATION=f"Bearer {token}")


def identity(subject="uid-1", email="user@example.com", verified=True, ttl=3600):
    return AuthIdentity(
        subject=subject,
        email=email,
        email_verified=verified,
        expires_at=int(time.time()) + ttl,
    )


# Identity ---------------------------------------------------------------------------------


def test_identity_reports_expiry():
    assert identity(ttl=120).is_expired() is False
    assert identity(ttl=-1).is_expired() is True


def test_identity_without_expiry_is_not_expired():
    assert AuthIdentity(subject="s").is_expired() is False


# Factory ----------------------------------------------------------------------------------


def test_default_provider_is_firebase():
    reset_auth_provider()
    assert isinstance(get_auth_provider(), FirebaseProvider)


def test_factory_caches_one_instance_per_configured_path():
    reset_auth_provider()
    assert get_auth_provider() is get_auth_provider()


def test_factory_switches_when_the_setting_changes():
    reset_auth_provider()
    with override_settings(AUTH_PROVIDER="apps.core.tests.fake_auth.FakeAuthProvider"):
        assert isinstance(get_auth_provider(), FakeAuthProvider)
    assert isinstance(get_auth_provider(), FirebaseProvider)


def test_factory_rejects_an_unimportable_path():
    with override_settings(AUTH_PROVIDER="no.such.module.Provider"):
        with pytest.raises(UnsupportedProviderError):
            get_auth_provider()


def test_factory_rejects_a_class_that_is_not_a_provider():
    with override_settings(AUTH_PROVIDER="apps.core.auth.identity.AuthIdentity"):
        with pytest.raises(ImproperlyConfigured):
            get_auth_provider()


# Identity cache ---------------------------------------------------------------------------


def test_cache_round_trip():
    stored = identity()
    identity_cache.store("tok", stored)
    assert identity_cache.get("tok") == stored


def test_cache_skips_an_identity_without_expiry():
    identity_cache.store("tok", AuthIdentity(subject="s"))
    assert identity_cache.get("tok") is None


def test_cache_returns_none_for_an_unknown_token():
    assert identity_cache.get("absent") is None


def test_invalidating_a_subject_drops_its_entries_and_blocks_replay():
    identity_cache.store("tok", identity(subject="victim"))
    identity_cache.invalidate_subject("victim")
    assert identity_cache.get("tok") is None

    # A token that was never indexed still cannot authenticate while the marker lives.
    identity_cache.store("tok2", identity(subject="victim"))
    assert identity_cache.get("tok2") is None


# Shared user synchronisation --------------------------------------------------------------


def test_sync_creates_the_user_and_user_account():
    result = sync_identity(identity(subject="uid-new", email="new@example.com"))

    assert result.created is True
    assert result.user.username == "uid-new"
    assert result.user.email == "new@example.com"

    account = UserAccount.objects.get(username="uid-new")
    assert account.user_id == result.user.id
    assert account.email == "new@example.com"


def test_sync_updates_a_changed_email_and_is_idempotent():
    user = User.objects.create_user(username="uid-2", email="old@example.com")
    UserAccount.objects.create(username="uid-2", user=user, email="old@example.com")

    result = sync_identity(identity(subject="uid-2", email="new@example.com"))

    assert result.created is False
    user.refresh_from_db()
    assert user.email == "new@example.com"
    assert UserAccount.objects.get(username="uid-2").email == "new@example.com"


def test_sync_recovers_a_legacy_email_keyed_user_account():
    user = User.objects.create_user(username="uid-legacy", email="legacy@example.com")
    UserAccount.objects.create(
        username="legacy@example.com",
        user=None,
        email="legacy@example.com",
    )

    sync_identity(identity(subject="uid-legacy", email="legacy@example.com"))

    account = UserAccount.objects.get(email="legacy@example.com")
    assert account.username == "uid-legacy"
    assert account.user_id == user.id


def test_sync_rejects_an_inactive_django_user():
    User.objects.create_user(username="uid-off", is_active=False)

    with pytest.raises(AccountDisabledError):
        sync_identity(identity(subject="uid-off"))


# DRF authentication -----------------------------------------------------------------------


def test_authentication_without_a_token_is_a_guest():
    assert authenticate_token("") is None
    assert ProviderAuthentication().authenticate(APIRequestFactory().get("/x/")) is None


def test_authentication_ignores_a_non_bearer_header():
    request = APIRequestFactory().get("/x/", HTTP_AUTHORIZATION="Basic abc")
    assert ProviderAuthentication().authenticate(request) is None


def test_authentication_sets_the_provider_neutral_identity():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-auth", email="auth@example.com", email_verified=True)
        request = bearer_request("tok")

        user, auth = ProviderAuthentication().authenticate(request)

        assert user.username == "uid-auth"
        assert auth is None
        assert request.auth_identity.subject == "uid-auth"
        assert request.auth_identity.email_verified is True
        # The DRF path checks revocation, unlike the login/sync endpoint.
        assert provider.verify_calls == [("tok", True)]


def test_a_second_request_reuses_the_cached_identity():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-cache")
        authenticate_token("tok")
        authenticate_token("tok")

        assert len(provider.verify_calls) == 1


def test_invalidating_a_subject_forces_reverification():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-cache")
        authenticate_token("tok")
        identity_cache.invalidate_subject("uid-cache")
        authenticate_token("tok")

        assert len(provider.verify_calls) == 2


@pytest.mark.parametrize(
    "error",
    [
        ExpiredTokenError("provider-secret-detail"),
        RevokedTokenError("provider-secret-detail"),
        AccountDisabledError("provider-secret-detail"),
        InvalidTokenError("provider-secret-detail"),
        AuthProviderError("provider-secret-detail"),
    ],
)
def test_authentication_translates_provider_errors(error):
    with fake_auth_provider() as provider:
        provider.add_error("tok", error)
        with pytest.raises(AuthenticationFailed) as raised:
            ProviderAuthentication().authenticate(bearer_request("tok"))

    # The provider message never reaches the client.
    assert "provider-secret-detail" not in str(raised.value.detail)


def test_authentication_header_is_bearer_so_failures_are_401():
    assert ProviderAuthentication().authenticate_header(None) == "Bearer"


# Login/sync endpoint ----------------------------------------------------------------------


def test_login_returns_the_historical_response_contract():
    with fake_auth_provider() as provider:
        provider.add_token(
            "tok", subject="uid-login", email="login@example.com", email_verified=True
        )

        response = APIClient().post(LOGIN_URL, {"token": "tok"}, format="json")

        assert response.status_code == 200
        assert response.json() == {
            "success": True,
            "uid": "uid-login",
            "email": "login@example.com",
            "email_verified": True,
            "created": True,
            "message": "Authentication successful",
        }
        # The login path does not check revocation, matching the previous behaviour.
        assert provider.verify_calls == [("tok", False)]


def test_login_does_not_use_the_drf_identity_cache():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-login", email_verified=True)
        client = APIClient()

        client.post(LOGIN_URL, {"token": "tok"}, format="json")
        client.post(LOGIN_URL, {"token": "tok"}, format="json")

        assert len(provider.verify_calls) == 2


def test_login_without_a_token_is_a_400():
    response = APIClient().post(LOGIN_URL, {}, format="json")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "missing_token"


@pytest.mark.parametrize(
    "error, code",
    [
        (InvalidTokenError("bad"), "invalid_token"),
        (ExpiredTokenError("old"), "token_expired"),
        (RevokedTokenError("revoked"), "account_disabled"),
        (AccountDisabledError("disabled"), "account_disabled"),
    ],
)
def test_login_maps_provider_errors_to_the_historical_codes(error, code):
    with fake_auth_provider() as provider:
        provider.add_error("tok", error)

        response = APIClient().post(LOGIN_URL, {"token": "tok"}, format="json")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == code


def test_login_rejects_an_inactive_django_user():
    User.objects.create_user(username="uid-off", email="off@example.com", is_active=False)

    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-off", email="off@example.com")
        response = APIClient().post(LOGIN_URL, {"token": "tok"}, format="json")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "account_disabled"


def test_login_hides_a_provider_failure():
    with fake_auth_provider() as provider:
        provider.add_error("tok", AuthProviderError("secret-provider-detail"))
        response = APIClient().post(LOGIN_URL, {"token": "tok"}, format="json")

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "secret-provider-detail" not in response.content.decode()


# Account deletion -------------------------------------------------------------------------


def test_delete_account_uses_the_provider_and_clears_the_cache():
    User.objects.create_user(username="uid-del", email="del@example.com")

    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-del", email="del@example.com", email_verified=True)
        authenticate_token("tok")

        response = APIClient().delete(DELETE_URL, HTTP_AUTHORIZATION="Bearer tok")

        assert response.status_code == 200
        assert provider.deleted_subjects == ["uid-del"]
        assert identity_cache.get("tok") is None

    assert not User.objects.filter(username="uid-del").exists()


def test_delete_account_keeps_local_rows_when_the_provider_fails():
    user = User.objects.create_user(username="uid-del", email="del@example.com")

    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-del", email="del@example.com", email_verified=True)
        provider.delete_error = AuthProviderError("provider down")

        response = APIClient().delete(DELETE_URL, HTTP_AUTHORIZATION="Bearer tok")

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "provider_error"
    assert User.objects.filter(pk=user.pk).exists()


def test_delete_account_keeps_the_provider_account_when_the_rows_cannot_be_deleted(monkeypatch):
    """The user must still be able to sign in and try again."""
    user = User.objects.create_user(username="uid-del", email="del@example.com")
    monkeypatch.setattr(User, "delete", raiser(RuntimeError("database down")))

    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-del", email="del@example.com", email_verified=True)

        response = APIClient().delete(DELETE_URL, HTTP_AUTHORIZATION="Bearer tok")

        assert response.status_code == 500
        assert provider.deleted_subjects == []
        assert identity_cache.get("tok") is not None

    assert User.objects.filter(pk=user.pk).exists()


# Non-DRF helpers --------------------------------------------------------------------------


def test_user_id_from_token_returns_the_django_id():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-help")
        resolved = user_id_from_token("tok")

    assert resolved == User.objects.get(username="uid-help").id


def test_user_id_from_token_is_none_for_a_guest_or_bad_token():
    with fake_auth_provider():
        assert user_id_from_token(None) is None
        assert user_id_from_token("unknown") is None


def test_user_id_from_request_reads_an_authenticated_request():
    user = User.objects.create_user(username="uid-req")
    request = RequestFactory().get("/x/")
    request.user = user

    assert user_id_from_request(request) == user.id


def test_user_id_from_request_resolves_a_bearer_header():
    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-req")
        request = RequestFactory().get("/x/", HTTP_AUTHORIZATION="Bearer tok")

        assert user_id_from_request(request) == User.objects.get(username="uid-req").id


def test_user_id_from_request_is_none_for_a_guest():
    assert user_id_from_request(RequestFactory().get("/x/")) is None


@pytest.mark.django_db(transaction=True)
def test_websocket_token_resolves_to_the_django_id():
    from apps.core.consumers import _user_id_from_token
    from channels.db import database_sync_to_async

    with fake_auth_provider() as provider:
        provider.add_token("tok", subject="uid-ws")

        async def scenario():
            resolved = await _user_id_from_token("tok")
            expected = await database_sync_to_async(
                lambda: User.objects.filter(username="uid-ws").values_list("id", flat=True).first()
            )()
            return resolved, expected

        resolved, expected = async_to_sync(scenario)()

    assert expected is not None
    assert resolved == expected


def test_websocket_token_for_a_guest_or_bad_token_is_none():
    from apps.core.consumers import _user_id_from_token

    with fake_auth_provider():
        assert async_to_sync(_user_id_from_token)(None) is None
        assert async_to_sync(_user_id_from_token)("unknown") is None


# Firebase provider: the only Firebase-specific tests --------------------------------------


def raiser(exception):
    def _raise(*args, **kwargs):
        raise exception

    return _raise


@pytest.fixture
def firebase_sdk(monkeypatch):
    monkeypatch.setattr(FirebaseProvider, "_ensure_initialized", lambda self: None)
    return firebase_module.firebase_auth


def test_firebase_provider_maps_claims(firebase_sdk, monkeypatch):
    calls = {}

    def verify(token, check_revoked=False):
        calls["token"] = token
        calls["check_revoked"] = check_revoked
        return {"uid": "u1", "email": "a@example.com", "email_verified": True, "exp": 123}

    monkeypatch.setattr(firebase_sdk, "verify_id_token", verify)

    result = FirebaseProvider().verify_token("tok", check_revoked=True)

    assert result == AuthIdentity("u1", "a@example.com", True, 123)
    assert calls == {"token": "tok", "check_revoked": True}


def test_firebase_provider_defaults_to_unverified_email(firebase_sdk, monkeypatch):
    monkeypatch.setattr(firebase_sdk, "verify_id_token", lambda *a, **k: {"uid": "u1"})

    result = FirebaseProvider().verify_token("tok")

    assert result.email is None
    assert result.email_verified is False
    assert result.expires_at is None


def test_firebase_provider_rejects_a_token_without_a_subject(firebase_sdk, monkeypatch):
    monkeypatch.setattr(firebase_sdk, "verify_id_token", lambda *a, **k: {"email": "e"})

    with pytest.raises(InvalidTokenError):
        FirebaseProvider().verify_token("tok")


@pytest.mark.parametrize(
    "exception, expected",
    [
        (firebase_module.firebase_auth.ExpiredIdTokenError("expired", None), ExpiredTokenError),
        (firebase_module.firebase_auth.RevokedIdTokenError("revoked"), RevokedTokenError),
        (firebase_module.firebase_auth.UserDisabledError("disabled"), AccountDisabledError),
        (firebase_module.firebase_auth.InvalidIdTokenError("invalid"), InvalidTokenError),
        (ValueError("malformed"), InvalidTokenError),
        (RuntimeError("network down"), AuthProviderError),
    ],
)
def test_firebase_provider_translates_sdk_errors(firebase_sdk, monkeypatch, exception, expected):
    monkeypatch.setattr(firebase_sdk, "verify_id_token", raiser(exception))

    with pytest.raises(expected):
        FirebaseProvider().verify_token("tok")


def test_firebase_delete_is_idempotent(firebase_sdk, monkeypatch):
    monkeypatch.setattr(
        firebase_sdk,
        "delete_user",
        raiser(firebase_module.firebase_auth.UserNotFoundError("already gone")),
    )

    FirebaseProvider().delete_user("u1")  # does not raise


def test_firebase_delete_failure_is_a_provider_error(firebase_sdk, monkeypatch):
    monkeypatch.setattr(firebase_sdk, "delete_user", raiser(RuntimeError("down")))

    with pytest.raises(AuthProviderError):
        FirebaseProvider().delete_user("u1")
