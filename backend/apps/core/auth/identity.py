"""The verified identity every authentication provider returns.

Provider claim names (Firebase's ``uid``/``exp``, for example) stop at the provider
adapter; the rest of the backend sees this object.
"""

import time
from dataclasses import dataclass


@dataclass(frozen=True)
class AuthIdentity:
    """A verified identity, independent of the authentication provider.

    ``expires_at`` is a Unix timestamp in seconds when the provider says the
    identity expires. ``None`` means the provider did not report an expiry; the
    authentication layer then treats the credential as valid for that request
    only and does not cache it.
    """

    subject: str
    email: str | None = None
    email_verified: bool = False
    expires_at: int | None = None

    def remaining_seconds(self, now: int | None = None) -> int:
        """Seconds until the identity expires, never negative."""
        if not self.expires_at:
            return 0
        current = int(time.time()) if now is None else now
        return max(0, self.expires_at - current)

    def is_expired(self, now: int | None = None) -> bool:
        """Whether the identity's credential has expired."""
        return bool(self.expires_at) and self.remaining_seconds(now) <= 0
