from rest_framework import permissions


def _is_email_verified(request) -> bool:
    """Whether the provider-verified identity says the email is verified."""
    identity = getattr(request, "auth_identity", None)
    return bool(identity is not None and identity.email_verified)


class IsEmailVerified(permissions.BasePermission):
    """
    Permission class to check if user's email is verified.

    Requires the provider authentication class to set ``request.auth_identity``.
    """

    message = "Please verify your email to access this resource. Check your inbox for the verification link."

    def has_permission(self, request, view):
        """
        Check if user is authenticated and email is verified.

        Returns:
            bool: True if user is authenticated and email is verified, False otherwise
        """
        if not request.user or not request.user.is_authenticated:
            return False

        return _is_email_verified(request)


class IsEmailVerifiedIfAuthenticated(permissions.BasePermission):
    """
    Permission class to check if user's email is verified if they are authenticated.
    Allows guest (unauthenticated) requests but blocks authenticated requests with unverified emails.
    """

    message = "Please verify your email to access this resource. Check your inbox for the verification link."

    def has_permission(self, request, view):
        # Allow guests
        if not request.user or not request.user.is_authenticated:
            return True

        return _is_email_verified(request)
