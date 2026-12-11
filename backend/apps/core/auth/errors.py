"""Application-level authentication errors.

Providers translate their SDK exceptions into these classes, so views,
permissions and WebSocket consumers never import a provider SDK.
"""


class AuthError(Exception):
    """Base class for every authentication failure the application handles."""


class InvalidTokenError(AuthError):
    """The credential is malformed, has no subject, or failed verification."""


class ExpiredTokenError(AuthError):
    """The credential has expired."""


class RevokedTokenError(AuthError):
    """The provider revoked the credential before its natural expiry."""


class AccountDisabledError(AuthError):
    """The provider or the Django user store marks the account disabled."""


class AuthProviderError(AuthError):
    """The provider could not be reached or returned an unexpected failure."""


class UnsupportedProviderError(AuthError):
    """The configured provider path does not name an AuthProvider implementation."""
