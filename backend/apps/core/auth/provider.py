"""The interface every authentication provider implements."""

from abc import ABC, abstractmethod

from .identity import AuthIdentity


class AuthProvider(ABC):
    """Verifies credentials and removes provider-side accounts.

    Implementations must translate their SDK errors into the exceptions in
    :mod:`apps.core.auth.errors`; no provider-specific exception may escape.

    ``verify_token`` raises:

    * :class:`~apps.core.auth.errors.InvalidTokenError` -- malformed or invalid,
    * :class:`~apps.core.auth.errors.ExpiredTokenError` -- past its expiry,
    * :class:`~apps.core.auth.errors.RevokedTokenError` -- revoked by the provider,
    * :class:`~apps.core.auth.errors.AccountDisabledError` -- disabled account,
    * :class:`~apps.core.auth.errors.AuthProviderError` -- provider unavailable or
      an unexpected provider failure.

    ``check_revoked`` deliberately mirrors the two existing verification paths:
    the DRF authentication class passes ``True``, the login/sync endpoint passes
    ``False``. A provider whose tokens cannot be revoked may ignore it.
    """

    @abstractmethod
    def verify_token(self, token: str, *, check_revoked: bool = False) -> AuthIdentity:
        """Return the verified identity for ``token`` or raise an auth error."""

    @abstractmethod
    def delete_user(self, subject: str) -> None:
        """Delete the provider-side account for ``subject``.

        Deleting an account that no longer exists is not an error, so repeated
        calls stay idempotent.
        """
