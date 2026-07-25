"""DRF authentication: SimpleJWT + session-revocation + active-user checks.

The access token may carry a ``company_id`` claim (set at company selection);
``resolve_request_tenant`` reads it. A ``session_id`` claim ties the access
token to a ``UserSession`` so revoking a session (logout, password change,
suspension) immediately invalidates outstanding access tokens on next request.
"""

from __future__ import annotations

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed


class CompanyJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        session_id = token.get("session_id")
        if session_id:
            from .models import UserSession

            session = UserSession.objects.filter(id=session_id).first()
            if session is None or not session.is_active:
                raise AuthenticationFailed("Session revoked.", code="authentication_required")
        return user, token
