"""Bounded, privacy-conscious Content Security Policy violation reporting."""
import json
import logging
from urllib.parse import urlsplit

from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView


logger = logging.getLogger("ablegod.csp")
MAX_REPORT_BYTES = 16 * 1024
REPORT_CONTENT_TYPES = {"application/csp-report", "application/reports+json", "application/json"}


def _short(value, limit=160):
    return str(value or "")[:limit].replace("\r", " ").replace("\n", " ")


def _location(value):
    value = _short(value, 512)
    if not value:
        return ""
    try:
        parsed = urlsplit(value)
    except ValueError:
        return value.split('?', 1)[0].split('#', 1)[0][:120]
    if parsed.scheme and parsed.netloc:
        host = parsed.hostname or ""
        try:
            port = parsed.port
        except ValueError:
            port = None
        if ':' in host and not host.startswith('['):
            host = f'[{host}]'
        if port:
            host = f'{host}:{port}'
        return f"{parsed.scheme[:16]}://{host}{parsed.path[:120]}"
    return (parsed.path or "")[:120]


def _safe_report_fields(payload):
    if isinstance(payload, list):
        payload = payload[0] if payload else {}
    if not isinstance(payload, dict):
        return None
    report = payload.get("csp-report", payload.get("body", payload))
    if not isinstance(report, dict):
        return None
    return {
        "effective_directive": _short(report.get("effective-directive") or report.get("effectiveDirective"), 80),
        "violated_directive": _short(report.get("violated-directive") or report.get("violatedDirective"), 120),
        "blocked_location": _location(report.get("blocked-uri") or report.get("blockedURL")),
        "document_location": _location(report.get("document-uri") or report.get("documentURL")),
        "source_location": _location(report.get("source-file") or report.get("sourceFile")),
    }


class CSPReportView(APIView):
    """Accept browser reports without persisting attacker-controlled report bodies."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "csp-report"

    def post(self, request):
        raw_request = request._request
        declared_length = raw_request.META.get("CONTENT_LENGTH")
        if declared_length:
            try:
                if int(declared_length) > MAX_REPORT_BYTES:
                    return Response(status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid report size."}, status=status.HTTP_400_BAD_REQUEST)
        body = raw_request.read(MAX_REPORT_BYTES + 1)
        if len(body) > MAX_REPORT_BYTES:
            return Response(status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        if request.content_type not in REPORT_CONTENT_TYPES:
            return Response({"detail": "Unsupported report content type."}, status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return Response({"detail": "Invalid CSP report."}, status=status.HTTP_400_BAD_REQUEST)
        fields = _safe_report_fields(payload)
        if fields is None:
            return Response({"detail": "Invalid CSP report."}, status=status.HTTP_400_BAD_REQUEST)
        logger.warning("CSP violation %s", json.dumps(fields, sort_keys=True))
        return Response(status=status.HTTP_204_NO_CONTENT)
