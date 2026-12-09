"""Cookie transport helpers for the browser SPA's rotating refresh token.

Non-browser API clients keep the existing explicit JSON token-pair contract.
The browser opts into this transport with ``X-Session-Mode: cookie``.
"""
from django.conf import settings
from django.http import JsonResponse
from django.middleware.csrf import CsrfViewMiddleware, get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET
from rest_framework.exceptions import PermissionDenied


SESSION_MODE_HEADER = "X-Session-Mode"
COOKIE_SESSION_MODE = "cookie"
REFRESH_COOKIE_NAME = getattr(settings, "AUTH_REFRESH_COOKIE_NAME", "ablegod_refresh")
REFRESH_COOKIE_PATH = getattr(settings, "AUTH_REFRESH_COOKIE_PATH", "/api/auth/")


def uses_cookie_session(request) -> bool:
    return request.headers.get(SESSION_MODE_HEADER, "").strip().lower() == COOKIE_SESSION_MODE


def mark_cookie_session_response(response):
    response["X-Refresh-Cookie-Mode"] = "enabled"
    response["Cache-Control"] = "no-store"
    return response


def set_refresh_cookie(response, raw_token: str):
    lifetime = settings.SIMPLE_JWT.get("REFRESH_TOKEN_LIFETIME")
    max_age = int(lifetime.total_seconds()) if lifetime else None
    same_site = getattr(settings, "AUTH_REFRESH_COOKIE_SAMESITE", "Lax")
    secure = getattr(settings, "AUTH_REFRESH_COOKIE_SECURE", not settings.DEBUG)
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        raw_token,
        max_age=max_age,
        httponly=True,
        secure=secure,
        samesite=same_site,
        path=REFRESH_COOKIE_PATH,
    )
    return mark_cookie_session_response(response)


def delete_refresh_cookie(response):
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        "",
        max_age=0,
        expires="Thu, 01 Jan 1970 00:00:00 GMT",
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=getattr(settings, "AUTH_REFRESH_COOKIE_SECURE", not settings.DEBUG),
        samesite=getattr(settings, "AUTH_REFRESH_COOKIE_SAMESITE", "Lax"),
    )
    return mark_cookie_session_response(response)


class CookieSessionCSRFMixin:
    """Apply Django's CSRF validation only to cookie-transport mutations.

    Legacy bearer-token API clients remain stateless and do not need a CSRF token.
    """

    def initial(self, request, *args, **kwargs):
        if uses_cookie_session(request) and request.method.upper() not in {"GET", "HEAD", "OPTIONS", "TRACE"}:
            django_request = request._request
            csrf_middleware = CsrfViewMiddleware(lambda _request: None)
            csrf_middleware.process_request(django_request)
            rejected = csrf_middleware.process_view(django_request, lambda _request: None, (), {})
            if rejected is not None:
                raise PermissionDenied("CSRF verification failed. Refresh the page and try again.")
        return super().initial(request, *args, **kwargs)


@require_GET
@ensure_csrf_cookie
def csrf_cookie_view(request):
    """Bootstrap a CSRF cookie and return its token to the first-party SPA."""
    response = JsonResponse({"csrfToken": get_token(request)})
    response["Cache-Control"] = "no-store"
    return response
