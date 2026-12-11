from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from apps.core.permissions import IsEmailVerified
from django.db import transaction
from django.contrib.auth.models import User
from apps.core.models import Project
import logging
from apps.core.auth.errors import AuthProviderError
from apps.core.auth.factory import get_auth_provider
from apps.core.auth.identity_cache import invalidate_subject
from apps.core.utils.api_errors import error_response, internal_error_response

logger = logging.getLogger(__name__)


class DeleteAccountAPIView(APIView):
    """
    Endpoint to immediately and permanently delete a user account and all associated data.
    """

    permission_classes = [IsAuthenticated, IsEmailVerified]

    def delete(self, request):
        user = request.user
        subject = user.username  # The provider subject is stored as the username
        user_email = user.email

        # 1. Delete from the configured authentication provider. A provider
        # failure is reported: deleting only one side would leave the account
        # inconsistent, so the database rows are kept for a retry.
        try:
            get_auth_provider().delete_user(subject)
        except AuthProviderError:
            logger.exception("Provider-side account deletion failed for %s", subject)
            return error_response(
                "provider_error",
                "Could not delete the authentication account. Please try again.",
                status.HTTP_502_BAD_GATEWAY,
                success=False,
            )

        # The provider account is gone; never let a cached identity keep it alive.
        invalidate_subject(subject)

        # 2. Hard delete user's projects and Django user record
        try:
            with transaction.atomic():
                if user_email:
                    Project.objects.filter(user_email=user_email).delete()
                user.delete()

            logger.info(
                "Deleted Django user account and associated data for %s (subject: %s)",
                user_email,
                subject,
            )
            return Response(
                {
                    "success": True,
                    "message": "Account and all associated data deleted successfully.",
                },
                status=status.HTTP_200_OK,
            )

        except Exception:
            return internal_error_response("Error deleting account", success=False)
