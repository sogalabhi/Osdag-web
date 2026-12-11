"""Firebase Admin implementation of :class:`AuthProvider`.

This module is the only application module allowed to import ``firebase_admin``
(Firebase SDK tests excepted). Everything Firebase-specific -- initialisation,
ID-token verification, claim names and SDK exceptions -- stops here.
"""

import logging
import os
import threading
from pathlib import Path

import firebase_admin
from django.conf import settings
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials

from ..errors import (
    AccountDisabledError,
    AuthProviderError,
    ExpiredTokenError,
    InvalidTokenError,
    RevokedTokenError,
)
from ..identity import AuthIdentity
from ..provider import AuthProvider

logger = logging.getLogger(__name__)


class FirebaseProvider(AuthProvider):
    """Verify Firebase ID tokens and delete Firebase users."""

    _init_lock = threading.Lock()
    _initialized = False

    def verify_token(self, token: str, *, check_revoked: bool = False) -> AuthIdentity:
        self._ensure_initialized()

        try:
            claims = firebase_auth.verify_id_token(token, check_revoked=check_revoked)
        except firebase_auth.ExpiredIdTokenError as exc:
            raise ExpiredTokenError("Firebase token has expired") from exc
        except firebase_auth.RevokedIdTokenError as exc:
            raise RevokedTokenError("Firebase token has been revoked") from exc
        except firebase_auth.UserDisabledError as exc:
            raise AccountDisabledError("Firebase user account is disabled") from exc
        except firebase_auth.InvalidIdTokenError as exc:
            raise InvalidTokenError("Invalid Firebase token") from exc
        except ValueError as exc:
            # firebase_admin raises ValueError for a token that is not a
            # well-formed ID token.
            raise InvalidTokenError("Malformed Firebase token") from exc
        except Exception as exc:  # network, credentials, invalid app
            logger.exception("Firebase token verification failed")
            raise AuthProviderError("Firebase authentication is unavailable") from exc

        subject = claims.get("uid")
        if not subject:
            raise InvalidTokenError("Firebase token has no subject")

        expires_at = claims.get("exp")
        return AuthIdentity(
            subject=subject,
            email=claims.get("email"),
            email_verified=bool(claims.get("email_verified", False)),
            expires_at=int(expires_at) if expires_at else None,
        )

    def delete_user(self, subject: str) -> None:
        self._ensure_initialized()

        try:
            firebase_auth.delete_user(subject)
            logger.info("Deleted Firebase user %s", subject)
        except firebase_auth.UserNotFoundError:
            # Idempotent cleanup: there is nothing left to delete.
            logger.info("Firebase user %s was already deleted", subject)
        except Exception as exc:
            logger.exception("Firebase user deletion failed for %s", subject)
            raise AuthProviderError("Could not delete the Firebase user") from exc

    def _ensure_initialized(self) -> None:
        """Initialise the Admin SDK once, lazily.

        Lazy initialisation makes the same provider usable from Django web
        processes, Celery workers, Channels consumers and management commands
        without an import-order dependency or work in ``AppConfig.ready()``.
        """
        if self.__class__._initialized:
            return

        with self.__class__._init_lock:
            if self.__class__._initialized:
                return

            try:
                firebase_admin.get_app()
            except ValueError:
                credential_path = self._credential_path()
                if credential_path is None:
                    logger.warning(
                        "Firebase credentials not found; token verification will fail until "
                        "FIREBASE_CREDENTIALS_PATH or backend/firebase-service-account.json is provided."
                    )
                else:
                    try:
                        firebase_admin.initialize_app(credentials.Certificate(str(credential_path)))
                        logger.info("Initialised Firebase Admin from %s", credential_path)
                    except ValueError:
                        # Another process/thread initialised the default app first.
                        pass

            self.__class__._initialized = True

    @staticmethod
    def _credential_path() -> Path | None:
        configured = getattr(settings, "FIREBASE_CREDENTIALS_PATH", "") or os.getenv(
            "FIREBASE_CREDENTIALS_PATH", ""
        )
        if configured:
            path = Path(configured)
            if not path.is_absolute():
                path = Path(settings.BASE_DIR) / path
            return path if path.exists() else None

        base_dir = Path(settings.BASE_DIR)
        candidates = (
            base_dir / "backend" / "firebase-service-account.json",
            base_dir / "backend" / "config" / "firebase-service-account.json",
            base_dir / "osdag_web" / "firebase-service-account.json",
        )
        return next((path for path in candidates if path.exists()), None)
