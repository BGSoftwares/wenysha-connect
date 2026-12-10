"""Browser-cookie and legacy JSON refresh-token transports."""
from rest_framework import status
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.views import TokenRefreshView

from .session_cookies import (
    REFRESH_COOKIE_NAME,
    CookieSessionCSRFMixin,
    mark_cookie_session_response,
    set_refresh_cookie,
    uses_cookie_session,
)


class SessionTokenRefreshView(CookieSessionCSRFMixin, TokenRefreshView):
    """Rotate an HttpOnly cookie for the SPA; preserve the JSON API contract otherwise."""

    def post(self, request, *args, **kwargs):
        if not uses_cookie_session(request):
            return super().post(request, *args, **kwargs)

        # A body token is accepted only to upgrade sessions created by older SPA
        # builds. Once a cookie exists it is authoritative and body values are ignored.
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME) or str(request.data.get("refresh", "")).strip()
        if not raw_refresh:
            return Response(
                {"detail": "Refresh session is missing. Sign in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        serializer = self.get_serializer(data={"refresh": raw_refresh})
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(str(exc)) from exc
        payload = dict(serializer.validated_data)
        rotated_refresh = payload.pop("refresh", None)
        response = Response(payload)
        if rotated_refresh:
            set_refresh_cookie(response, rotated_refresh)
        else:
            mark_cookie_session_response(response)
        return response
