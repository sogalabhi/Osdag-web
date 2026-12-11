"""Identity helpers for non-DRF authentication (Channels, plain Django views)."""

import logging

from .authentication import authenticate_token

logger = logging.getLogger(__name__)


def user_id_from_token(token: str | None) -> int | None:
    """Django user id for a credential, or ``None`` for guests and invalid tokens."""
    if not token:
        return None
    try:
        result = authenticate_token(token)
    except Exception:
        # WebSocket consumers treat every failure as an anonymous connection; the
        # PSO consumer still allows guests, and a signed-in user merely loses
        # their custom materials.
        logger.debug("WebSocket token authentication failed", exc_info=True)
        return None
    return result[0].id if result else None


def user_id_from_request(request) -> int | None:
    """Django user id for DRF and plain Django requests alike, else ``None``."""
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        return user.id

    auth_header = getattr(request, "META", {}).get("HTTP_AUTHORIZATION", "")
    if not auth_header.startswith("Bearer "):
        return None
    return user_id_from_token(auth_header.split("Bearer ", 1)[1].strip())
