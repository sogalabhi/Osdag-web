"""The one place an :class:`AuthIdentity` becomes Django user records.

Both the DRF authentication class and the login/sync endpoint call
:func:`sync_identity`. The mapping is the one the Firebase-era endpoint used
(``User.username = subject``, ``UserAccount.username = subject``) and keeps the
legacy email-keyed ``UserAccount`` recovery intact.
"""

import logging
from dataclasses import dataclass

from django.contrib.auth.models import User
from django.db import IntegrityError, transaction

from .errors import AccountDisabledError, InvalidTokenError
from .identity import AuthIdentity

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class SyncedUser:
    """The Django user an identity maps to and whether it was just created."""

    user: User
    created: bool


def sync_identity(identity: AuthIdentity) -> SyncedUser:
    """Create or update the Django ``User`` and ``UserAccount`` for ``identity``.

    Raises :class:`~apps.core.auth.errors.AccountDisabledError` when the Django
    user is inactive. The caller decides how that becomes an HTTP error.
    """
    subject = identity.subject
    email = identity.email
    if not subject:
        raise InvalidTokenError("Verified identity has no subject")

    user, created = _get_or_create_user(subject, email)
    if not user.is_active:
        logger.warning("Authentication attempted by inactive user %s", subject)
        raise AccountDisabledError("User account is disabled.")

    _sync_user_email(user, email)
    _sync_user_account(user, subject, email)

    return SyncedUser(user=user, created=created)


def _get_or_create_user(subject: str, email: str | None) -> tuple[User, bool]:
    try:
        with transaction.atomic():
            return User.objects.get_or_create(
                username=subject,
                defaults={"email": email or ""},
            )
    except IntegrityError:
        # Concurrent creation won the race: read the row it made.
        user = User.objects.get(username=subject)
        logger.info("Retrieved Django user %s after a concurrent create", subject)
        return user, False


def _sync_user_email(user: User, email: str | None) -> None:
    if not email or user.email == email:
        return
    try:
        with transaction.atomic():
            user.email = email
            user.save()
        logger.info("Updated Django user %s email to %s", user.username, email)
    except IntegrityError:
        # Another request updated the same row; the next request will reconcile.
        pass


def _sync_user_account(user: User, subject: str, email: str | None) -> None:

    user_account = _find_user_account(subject, email)
    if user_account is None:
        user_account = _create_user_account(user, subject, email)

    needs_save = False
    if not user_account.user:
        user_account.user = user
        needs_save = True
    if email and user_account.email != email:
        user_account.email = email
        needs_save = True
    if user_account.user != user:
        user_account.user = user
        needs_save = True

    if needs_save:
        try:
            with transaction.atomic():
                user_account.save()
            logger.info("Updated UserAccount %s", subject)
        except IntegrityError:
            pass


def _find_user_account(subject: str, email: str | None):
    from apps.core.models import UserAccount

    try:
        account = UserAccount.objects.get(username=subject)
        logger.info("Found UserAccount by subject")
        return account
    except UserAccount.DoesNotExist:
        pass

    if not email:
        return None

    try:
        account = UserAccount.objects.get(email=email)
    except UserAccount.DoesNotExist:
        return None

    logger.info("Found UserAccount by email; rewriting its username to the subject")
    try:
        with transaction.atomic():
            account.username = subject
            account.save()
        return account
    except IntegrityError:
        # A concurrent request already rewrote it.
        try:
            return UserAccount.objects.get(username=subject)
        except UserAccount.DoesNotExist:
            return None


def _create_user_account(user: User, subject: str, email: str | None):
    from apps.core.models import UserAccount

    try:
        with transaction.atomic():
            account = UserAccount.objects.create(
                username=subject,
                user=user,
                email=email or "",
            )
        logger.info("Created UserAccount for %s", subject)
        return account
    except IntegrityError:
        # Concurrent creation: read the row, falling back to the legacy email key.
        try:
            return UserAccount.objects.get(username=subject)
        except UserAccount.DoesNotExist:
            if email:
                try:
                    return UserAccount.objects.get(email=email)
                except UserAccount.DoesNotExist:
                    pass
            raise
