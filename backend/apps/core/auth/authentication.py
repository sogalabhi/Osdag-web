"""DRF authentication through the configured provider."""

import logging

from django.contrib.auth.models import User
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .errors import (
    AccountDisabledError,
    AuthError,
    AuthProviderError,
    ExpiredTokenError,
    InvalidTokenError,
    RevokedTokenError,
)
from .factory import get_auth_provider
from .identity import AuthIdentity
from .identity_cache import get as get_cached_identity
from .identity_cache import store as cache_identity
from .sync import sync_identity

logger = logging.getLogger(__name__)


def authenticate_token(token: str) -> tuple[User, AuthIdentity] | None:
    """Verify ``token`` with the provider and return its Django user.

    ``None`` means no token was supplied (a guest). The cache is only consulted
    for the revocation-checking path, because an identity cached here has already
    passed ``check_revoked=True``.
    """
    if not token:
        return None

    cached = get_cached_identity(token)
    if cached is not None:
        user = User.objects.filter(username=cached.subject).first()
        if user is not None:
            if not user.is_active:
                raise AccountDisabledError("User account is disabled.")
            return user, cached
        # The local user was removed after the identity was cached: verify again
        # instead of trusting a cache entry for a user that no longer exists.

    identity = get_auth_provider().verify_token(token, check_revoked=True)
    result = sync_identity(identity)
    cache_identity(token, identity)
    return result.user, identity


def authenticate_request(request):
    """DRF authentication body, reusable where a request object is available."""
    auth_header = request.META.get("HTTP_AUTHORIZATION", "")

    if not auth_header.startswith("Bearer "):
        return None

    token = auth_header.split("Bearer ", 1)[1].strip()
    if not token:
        return None

    try:
        result = authenticate_token(token)
    except ExpiredTokenError:
        raise AuthenticationFailed("Authentication token has expired")
    except (RevokedTokenError, AccountDisabledError):
        raise AuthenticationFailed(
            "Authentication token has been revoked or the account is disabled"
        )
    except InvalidTokenError:
        raise AuthenticationFailed("Invalid authentication token")
    except AuthProviderError:
        logger.exception("The authentication provider failed")
        raise AuthenticationFailed("Authentication service is unavailable")
    except AuthError:
        raise AuthenticationFailed("Authentication failed")
    except Exception:
        logger.exception("Authentication failed unexpectedly")
        raise AuthenticationFailed("Authentication failed")

    if result is None:
        return None

    user, identity = result
    # Provider-neutral identity available to views and permissions.
    request.auth_identity = identity
    return user, None


class ProviderAuthentication(BaseAuthentication):
    """Authenticate a request with the provider selected by ``AUTH_PROVIDER``."""

    def authenticate_header(self, request):
        """Return ``Bearer`` so failures are 401 Unauthorized, not 403 Forbidden."""
        return "Bearer"

    def authenticate(self, request):
        return authenticate_request(request)
