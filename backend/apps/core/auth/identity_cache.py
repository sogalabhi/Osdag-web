"""Short-lived cache of verified identities.

The cache key is a hash of the credential, not a provider-specific payload. The
maximum TTL is :data:`TOKEN_CACHE_MAX_SECONDS` and never exceeds the credential's
own expiry.

Revocation policy: a cached identity is trusted for at most five minutes. This is
the existing behaviour of the DRF authentication path; a credential revoked at the
provider is rejected on the next cache miss. ``invalidate_subject`` removes every
cached token for a subject and leaves a short-lived marker so an entry that was
not indexed (race, cache eviction) still stops authenticating. Account deletion
calls it, so a deleted account cannot keep using the API for the rest of the cache
window.
"""

import hashlib
import logging

from django.core.cache import cache

from .identity import AuthIdentity

logger = logging.getLogger(__name__)

TOKEN_CACHE_MAX_SECONDS = 300

_KEY_PREFIX = "auth_identity:"
_INDEX_PREFIX = "auth_identity_subject:"
_INVALIDATED_PREFIX = "auth_identity_invalidated:"


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _token_key(token: str) -> str:
    return f"{_KEY_PREFIX}{_token_hash(token)}"


def _index_key(subject: str) -> str:
    return f"{_INDEX_PREFIX}{subject}"


def _invalidated_key(subject: str) -> str:
    return f"{_INVALIDATED_PREFIX}{subject}"


def get(token: str) -> AuthIdentity | None:
    """Return a cached identity, or ``None`` when missing, stale or invalidated."""
    raw = cache.get(_token_key(token))
    if not raw:
        return None

    identity = AuthIdentity(
        subject=raw["subject"],
        email=raw.get("email"),
        email_verified=bool(raw.get("email_verified", False)),
        expires_at=raw.get("expires_at"),
    )
    if identity.is_expired() or cache.get(_invalidated_key(identity.subject)):
        cache.delete(_token_key(token))
        return None
    return identity


def store(token: str, identity: AuthIdentity) -> None:
    """Cache ``identity`` for ``token``, bounded by its remaining lifetime."""
    timeout = min(identity.remaining_seconds(), TOKEN_CACHE_MAX_SECONDS)
    if timeout <= 0:
        return

    token_hash = _token_hash(token)
    cache.set(
        _token_key(token),
        {
            "subject": identity.subject,
            "email": identity.email,
            "email_verified": identity.email_verified,
            "expires_at": identity.expires_at,
        },
        timeout=timeout,
    )

    index_key = _index_key(identity.subject)
    hashes = set(cache.get(index_key) or ())
    if token_hash not in hashes:
        hashes.add(token_hash)
        # Outlive every token entry the index points at.
        cache.set(index_key, sorted(hashes), timeout=TOKEN_CACHE_MAX_SECONDS + 60)


def invalidate_subject(subject: str) -> None:
    """Drop every cached identity for ``subject`` and block stale entries."""
    index_key = _index_key(subject)
    hashes = cache.get(index_key) or ()
    keys = [f"{_KEY_PREFIX}{token_hash}" for token_hash in hashes]
    if keys:
        cache.delete_many(keys)
    cache.delete(index_key)
    cache.set(_invalidated_key(subject), 1, timeout=TOKEN_CACHE_MAX_SECONDS + 60)
    logger.info("Invalidated cached auth identities for subject %s", subject)
