import logging

from django.http.response import JsonResponse
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, authentication_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.auth.errors import (
    AccountDisabledError,
    AuthProviderError,
    ExpiredTokenError,
    InvalidTokenError,
    RevokedTokenError,
)
from apps.core.auth.factory import get_auth_provider
from apps.core.auth.sync import sync_identity
from apps.core.permissions import IsEmailVerified

# importing data
from .data.design_types import (
    design_type_data,
    connections_data,
    shear_connection,
    moment_connection,
    b2b_splice,
    b2column,
    c2c_splice,
    base_plate,
    tension_member,
)

logger = logging.getLogger(__name__)


# Create your views here.


@api_view(["GET"])
@permission_classes([IsEmailVerified])
def dashboard_view(request):
    user = request.user
    return Response(
        {
            "message": f"Welcome {user.username}!",
            "email": user.email,
        }
    )


class AuthSyncView(APIView):
    """Provider-neutral login/sync endpoint.

    The frontend posts the credential it obtained from the configured provider;
    this view verifies it, synchronises the Django ``User``/``UserAccount`` rows
    and returns the existing response contract. It deliberately does *not* check
    revocation, matching the historical login path; DRF requests do.
    """

    authentication_classes = []  # Public endpoint
    permission_classes = []  # Public endpoint

    def post(self, request):
        token = request.data.get("token")
        if not token:
            logger.error("AuthSyncView: No token provided in request")
            return error_response("missing_token", "No token provided", 400)

        try:
            identity = get_auth_provider().verify_token(token, check_revoked=False)
        except ExpiredTokenError:
            logger.info("AuthSyncView: expired token")
            return error_response("token_expired", "Authentication token has expired", 400)
        except (RevokedTokenError, AccountDisabledError):
            logger.warning("AuthSyncView: disabled or revoked account")
            return error_response(
                "account_disabled", "User account is disabled.", status.HTTP_400_BAD_REQUEST
            )
        except InvalidTokenError:
            logger.info("AuthSyncView: invalid token")
            return error_response("invalid_token", "Invalid authentication token", 400)
        except AuthProviderError:
            logger.exception("AuthSyncView: authentication provider failed")
            return internal_error_response("AuthSyncView: authentication provider error")
        except Exception:
            return internal_error_response("AuthSyncView: unexpected error")

        try:
            synced = sync_identity(identity)
        except AccountDisabledError:
            logger.warning("AuthSyncView: attempted login by inactive user %s", identity.subject)
            return error_response(
                "account_disabled", "User account is disabled.", status.HTTP_400_BAD_REQUEST
            )
        except Exception:
            return internal_error_response("AuthSyncView: user synchronization error")

        logger.info("AuthSyncView: authentication successful for subject %s", identity.subject)
        return Response(
            {
                "success": True,
                "uid": identity.subject,
                "email": identity.email,
                "email_verified": identity.email_verified,
                "created": synced.created,
                "message": "Authentication successful",
            },
            status=200,
        )


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_design_types(request):
    return JsonResponse({"result": design_type_data}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_connections(request):
    return JsonResponse({"result": connections_data}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_shear_connection(request):
    return JsonResponse({"result": shear_connection}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_moment_connection(request):
    return JsonResponse({"result": moment_connection}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_b2b_splice(request):
    return JsonResponse({"result": b2b_splice}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_b2column(request):
    return JsonResponse({"result": b2column}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_c2c_splice(request):
    return JsonResponse({"result": c2c_splice}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_base_plate(request):
    return JsonResponse({"result": base_plate}, safe=False)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def get_tension_member(request):
    return JsonResponse({"result": tension_member}, safe=False)


from celery.result import AsyncResult
from apps.core.utils.api_errors import (
    INTERNAL_ERROR_MESSAGE,
    error_response,
    internal_error_response,
)


class TaskStatusAPIView(APIView):
    """
    ViewSet/APIView to query the status of a Celery calculation/CAD task.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, task_id):
        task_result = AsyncResult(task_id)
        response_data = {
            "task_id": task_id,
            "status": task_result.status,
        }
        if task_result.ready():
            if task_result.successful():
                response_data["result"] = task_result.result
            else:
                logger.error(
                    "Task %s ended as %s: %r", task_id, task_result.status, task_result.result
                )
                response_data["error"] = INTERNAL_ERROR_MESSAGE
        return Response(response_data, status=status.HTTP_200_OK)
