"""Resolves ``settings.AUTH_PROVIDER`` into a provider instance.

Nothing outside this module constructs a provider directly.
"""

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.utils.module_loading import import_string

from .errors import UnsupportedProviderError
from .provider import AuthProvider

DEFAULT_AUTH_PROVIDER = "apps.core.auth.providers.firebase.FirebaseProvider"

_provider: AuthProvider | None = None
_provider_path: str | None = None


def get_auth_provider() -> AuthProvider:
    """Return the configured provider, recreating it when the setting changes.

    The setting is a dotted path so ``override_settings`` in tests selects a
    different implementation without patching module globals.
    """
    global _provider, _provider_path

    path = getattr(settings, "AUTH_PROVIDER", DEFAULT_AUTH_PROVIDER)
    if _provider is not None and _provider_path == path:
        return _provider

    try:
        provider_class = import_string(path)
    except (ImportError, AttributeError) as exc:
        raise UnsupportedProviderError(f"AUTH_PROVIDER does not resolve: {path}") from exc

    if not isinstance(provider_class, type) or not issubclass(provider_class, AuthProvider):
        raise ImproperlyConfigured(
            f"AUTH_PROVIDER must point at an AuthProvider subclass, got {path!r}"
        )

    _provider = provider_class()
    _provider_path = path
    return _provider


def reset_auth_provider() -> None:
    """Forget the cached provider (tests and configuration reloads)."""
    global _provider, _provider_path
    _provider = None
    _provider_path = None
