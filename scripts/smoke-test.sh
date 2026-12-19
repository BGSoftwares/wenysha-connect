#!/bin/sh
# Check a running deployment end to end. Prints PASS/FAIL per check and exits non-zero if any fail.
#   sh scripts/smoke-test.sh https://school.example.org
# Optional: SMOKE_USER and SMOKE_PASS (an account WITHOUT two-step verification) also test browser sign-in, refresh and logout.
# Set SMOKE_INSECURE=1 to accept a self-signed certificate. Set SMOKE_HTTP_URL to also test the http -> https redirect.
BASE="${1:?Usage: smoke-test.sh https://your-domain}"
BASE="${BASE%/}"
CURL="curl -sS --max-time 15"
[ "${SMOKE_INSECURE:-0}" = "1" ] && CURL="$CURL -k"
fails=0
pass() { echo "  PASS  $1"; }
fail() { echo "  FAIL  $1"; fails=$((fails+1)); }
check() { # check <description> <expected-http-code-regex> <curl args...>
  desc="$1"; want="$2"; shift 2
  code="$($CURL -o /dev/null -w '%{http_code}' "$@" 2>/dev/null)"
  echo "$code" | grep -qE "^($want)$" && pass "$desc ($code)" || fail "$desc (got ${code:-no response}, wanted $want)"
}

echo "Smoke test: $BASE"
check "home page loads" 200 "$BASE/"
check "a client-side route falls back to the app" 200 "$BASE/auth"

health="$($CURL "$BASE/api/health/" 2>/dev/null)"
echo "$health" | grep -q '"status": *"ok"' && pass "API health reports ok" || fail "API health: ${health:-no response}"
echo "$health" | grep -q '"database": *"ok"' && pass "database connection ok" || fail "database connection not ok"

headers="$($CURL -D - -o /dev/null "$BASE/" 2>/dev/null | tr -d '\r')"
for h in "x-content-type-options: nosniff" "x-frame-options: DENY" "strict-transport-security" "content-security-policy:" "reporting-endpoints:"; do
  echo "$headers" | grep -qi "$h" && pass "header $h" || fail "missing header $h"
done
if echo "$headers" | grep -qi '^content-security-policy-report-only:'; then fail "CSP is not enforced"
else pass "CSP is enforced"; fi
if echo "$headers" | grep -qi 'unsafe-eval' || echo "$headers" | grep -qi 'https://\*\.supabase\.co'; then
  fail "CSP contains an unsafe execution rule or broad Supabase wildcard"
else
  pass "CSP has no unsafe-eval or broad Supabase wildcard"
fi
echo "$headers" | grep -qi "style-src-attr 'unsafe-inline'" \
  && pass "inline styles are limited to style attributes" || fail "style attribute allowance is missing"

check "wrong password is refused, not a server error" '400|401' -X POST -H 'Content-Type: application/json' \
  -d '{"email":"smoke-nobody","password":"wrong-password-123"}' "$BASE/api/auth/login/"
check "CSP report endpoint accepts bounded reports" 204 -X POST -H 'Content-Type: application/csp-report' \
  -d '{"csp-report":{"effective-directive":"script-src","violated-directive":"script-src","blocked-uri":"inline","document-uri":"https://school.example.org/auth?private=value"}}' \
  "$BASE/api/security/csp-report/"
check "protected data needs sign-in" 401 "$BASE/api/school/students/"
check "backups are not downloadable without sign-in" '401|403' "$BASE/api/auth/backups/"
check "private media folders are blocked" 404 "$BASE/media/library/anything.pdf"

if [ -n "${SMOKE_HTTP_URL:-}" ]; then
  code="$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$SMOKE_HTTP_URL/" 2>/dev/null)"
  [ "$code" = "301" ] && pass "http redirects to https (301)" || fail "http redirect (got $code, wanted 301)"
fi

if [ -n "${SMOKE_USER:-}" ] && [ -n "${SMOKE_PASS:-}" ]; then
  cookie_jar="$(mktemp)"
  csrf_response="$($CURL -c "$cookie_jar" -b "$cookie_jar" "$BASE/api/auth/csrf/" 2>/dev/null)"
  csrf="$(echo "$csrf_response" | sed -n 's/.*"csrfToken": *"\([^"]*\)".*/\1/p')"
  [ -n "$csrf" ] && pass "CSRF bootstrap returned a token" || fail "CSRF bootstrap token is missing"
  awk -F '\t' '$6 == "csrftoken" { found=1 } END { exit !found }' "$cookie_jar" \
    && pass "CSRF bootstrap stored its cookie" || fail "CSRF bootstrap cookie is missing"
  login="$($CURL -c "$cookie_jar" -b "$cookie_jar" -X POST -H 'Content-Type: application/json' \
    -H 'X-Session-Mode: cookie' -H "X-CSRFToken: $csrf" -H "Referer: $BASE/" \
    -d "{\"email\":\"$SMOKE_USER\",\"password\":\"$SMOKE_PASS\"}" "$BASE/api/auth/login/" 2>/dev/null)"
  token="$(echo "$login" | sed -n 's/.*"access": *"\([^"]*\)".*/\1/p')"
  if [ -n "$token" ]; then
    if echo "$login" | grep -q '"refresh"'; then fail "browser sign-in exposed a refresh token"
    else pass "browser sign-in kept the refresh token out of JSON"; fi
    grep -q '#HttpOnly_.*ablegod_refresh' "$cookie_jar" && pass "HttpOnly refresh cookie was set" || fail "HttpOnly refresh cookie missing"
    awk -F '\t' '$6 == "ablegod_refresh" && $4 == "TRUE" { found=1 } END { exit !found }' "$cookie_jar" \
      && pass "refresh cookie is Secure" || fail "refresh cookie is not Secure"
    check "signed-in request succeeds" 200 -H "Authorization: Bearer $token" "$BASE/api/auth/me/"
    refresh_result="$($CURL -w '\n%{http_code}' -c "$cookie_jar" -b "$cookie_jar" -X POST \
      -H 'Content-Type: application/json' -H 'X-Session-Mode: cookie' -H "X-CSRFToken: $csrf" -H "Referer: $BASE/" \
      -d '{}' "$BASE/api/auth/token/refresh/" 2>/dev/null)"
    refresh_code="$(echo "$refresh_result" | tail -n 1)"
    refresh_body="$(echo "$refresh_result" | sed '$d')"
    if [ "$refresh_code" = "200" ] && echo "$refresh_body" | grep -q '"access"'; then
      if echo "$refresh_body" | grep -q '"refresh"'; then fail "browser refresh exposed a refresh token"
      else pass "browser refresh rotated the HttpOnly cookie"; fi
    else
      fail "browser refresh failed (HTTP ${refresh_code:-no response})"
    fi
    logout_code="$($CURL -o /dev/null -w '%{http_code}' -c "$cookie_jar" -b "$cookie_jar" -X POST \
      -H 'Content-Type: application/json' -H 'X-Session-Mode: cookie' -H "X-CSRFToken: $csrf" -H "Referer: $BASE/" \
      -d '{}' "$BASE/api/auth/logout/" 2>/dev/null)"
    [ "$logout_code" = "204" ] && pass "browser logout revoked the refresh cookie" || fail "browser logout failed (HTTP ${logout_code:-no response})"
    check "logged-out cookie cannot refresh" 401 -c "$cookie_jar" -b "$cookie_jar" -X POST \
      -H 'Content-Type: application/json' -H 'X-Session-Mode: cookie' -H "X-CSRFToken: $csrf" -H "Referer: $BASE/" -d '{}' \
      "$BASE/api/auth/token/refresh/"
  else
    fail "sign-in failed for $SMOKE_USER: $(echo "$login" | head -c 160)"
  fi
  rm -f "$cookie_jar"
fi

echo
[ "$fails" -eq 0 ] && echo "All checks passed." || echo "$fails check(s) failed."
exit "$fails"
