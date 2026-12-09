"""Read-only role mix for an isolated Wenysha Connect staging deployment."""
import base64
import csv
import hashlib
import hmac
import os
import random
import struct
import threading
import time
from dataclasses import dataclass

from locust import HttpUser, LoadTestShape, between, events, task
from locust.exception import StopUser


SESSION_MODE_HEADER = "X-Session-Mode"
CSRF_HEADER = "X-CSRFToken"
REFRESH_COOKIE = "ablegod_refresh"
ACCOUNTS_PATH = os.environ.get("LOAD_ACCOUNTS_CSV", "").strip()
VALID_ROLES = {"student", "parent", "teacher", "accounts", "admin"}


@dataclass(frozen=True)
class LoadAccount:
    role: str
    username: str
    password: str
    totp_secret: str


def _read_accounts():
    if not ACCOUNTS_PATH:
        return []
    with open(ACCOUNTS_PATH, newline="", encoding="utf-8-sig") as accounts_file:
        rows = csv.DictReader(accounts_file)
        accounts = []
        for row in rows:
            role = (row.get("role") or "").strip().lower()
            username = (row.get("username") or "").strip()
            password = (row.get("password") or "").strip()
            totp_secret = (row.get("totp_secret") or "").strip()
            if role not in VALID_ROLES or not username or not password:
                raise ValueError("Load account rows need a supported role, username and password.")
            accounts.append(LoadAccount(role, username, password, totp_secret))
    random.shuffle(accounts)
    return accounts


_accounts = _read_accounts()
_account_lock = threading.Lock()
_next_account = 0


def _claim_account():
    global _next_account
    with _account_lock:
        if _next_account >= len(_accounts):
            return None
        account = _accounts[_next_account]
        _next_account += 1
        return account


def _totp_code(secret: str) -> str:
    key_text = "".join(secret.split()).upper()
    key = base64.b32decode(key_text + "=" * ((8 - len(key_text) % 8) % 8))
    counter = int(time.time() // 30)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"


@events.test_start.add_listener
def require_staging(environment, **_kwargs):
    if os.environ.get("LOAD_TEST_STAGING") != "1":
        raise RuntimeError("Set LOAD_TEST_STAGING=1 only after confirming this is an isolated staging target.")
    if not environment.host:
        raise RuntimeError("Set Locust --host to the isolated staging URL.")
    if not _accounts:
        raise RuntimeError("Set LOAD_ACCOUNTS_CSV to synthetic staging accounts; no credentials are bundled.")


class PortalUser(HttpUser):
    wait_time = between(3, 8)

    def on_start(self):
        self.account = _claim_account()
        if self.account is None:
            raise StopUser()

        csrf_response = self.client.get("/api/auth/csrf/", name="/api/auth/csrf")
        if csrf_response.status_code != 200:
            raise StopUser()
        self.csrf_token = csrf_response.json().get("csrfToken", "")
        if not self.csrf_token:
            raise StopUser()

        headers = {SESSION_MODE_HEADER: "cookie", CSRF_HEADER: self.csrf_token}
        login_response = self.client.post(
            "/api/auth/login/",
            json={"email": self.account.username, "password": self.account.password},
            headers=headers,
            name="/api/auth/login",
        )
        if login_response.status_code != 200:
            raise StopUser()
        session = login_response.json()
        if session.get("mfa_required"):
            if session.get("mfa_method") != "totp" or not self.account.totp_secret:
                raise StopUser()
            verify_response = self.client.post(
                "/api/auth/mfa/verify/",
                json={"mfa_token": session.get("mfa_token"), "code": _totp_code(self.account.totp_secret)},
                headers=headers,
                name="/api/auth/mfa/verify",
            )
            if verify_response.status_code != 200:
                raise StopUser()
            session = verify_response.json()
        access = session.get("access")
        if not access or not any(cookie.name == REFRESH_COOKIE for cookie in self.client.cookies):
            raise StopUser()

        self.client.headers.update({"Authorization": f"Bearer {access}"})
        self.last_refresh = time.monotonic()

    def on_stop(self):
        if getattr(self, "csrf_token", None):
            self.client.post(
                "/api/auth/logout/",
                json={},
                headers={SESSION_MODE_HEADER: "cookie", CSRF_HEADER: self.csrf_token},
                name="/api/auth/logout",
            )

    def _refresh_if_due(self):
        # Refresh one minute before the configured 15-minute access token expires.
        if time.monotonic() - self.last_refresh < 14 * 60:
            return
        response = self.client.post(
            "/api/auth/token/refresh/",
            json={},
            headers={SESSION_MODE_HEADER: "cookie", CSRF_HEADER: self.csrf_token},
            name="/api/auth/token/refresh",
        )
        if response.status_code == 200 and response.headers.get("X-Refresh-Cookie-Mode") == "enabled":
            access = response.json().get("access")
            if access:
                self.client.headers.update({"Authorization": f"Bearer {access}"})
                self.last_refresh = time.monotonic()

    @task(5)
    def load_my_dashboard(self):
        self.client.get("/api/auth/dashboard/mine/", name="/api/auth/dashboard/mine")

    @task(3)
    def load_role_data(self):
        if self.account.role in {"admin"}:
            path = "/api/auth/dashboard/summary/"
        elif self.account.role == "accounts":
            path = "/api/finance/balances/recommendation-summary/"
        elif self.account.role in {"student", "parent"}:
            path = "/api/finance/balances/"
        else:
            path = "/api/school/attendance/"
        self.client.get(path, name=path.split("?")[0])

    @task(2)
    def load_finance_lists(self):
        if self.account.role in {"admin", "accounts"}:
            path = random.choice([
                "/api/finance/invoices/?page_size=50",
                "/api/finance/payments/?page_size=50",
                "/api/finance/online-payments/?status=pending",
                "/api/finance/bank-deposits/?status=unmatched",
            ])
        elif self.account.role in {"student", "parent"}:
            path = random.choice([
                "/api/finance/invoices/?page_size=25",
                "/api/finance/payments/?page_size=25",
                "/api/finance/balances/",
            ])
        else:
            path = random.choice([
                "/api/school/attendance/",
                "/api/school/timetable/",
                "/api/auth/dashboard/mine/",
            ])
        self.client.get(path, name=path.split("?")[0])

    @task(1)
    def renew_session_before_access_expiry(self):
        self._refresh_if_due()


class StagedCapacityShape(LoadTestShape):
    """Ramp through the requested levels, hold 1,000 users, spike, then recover."""

    stages = [
        {"duration": 240, "users": 100, "spawn_rate": 20},
        {"duration": 480, "users": 250, "spawn_rate": 20},
        {"duration": 720, "users": 500, "spawn_rate": 20},
        {"duration": 960, "users": 750, "spawn_rate": 20},
        {"duration": 2790, "users": 1000, "spawn_rate": 20},
        {"duration": 3100, "users": 1200, "spawn_rate": 20},
        {"duration": 3410, "users": 750, "spawn_rate": 20},
    ]

    def tick(self):
        run_time = self.get_run_time()
        for stage in self.stages:
            if run_time < stage["duration"]:
                return stage["users"], stage["spawn_rate"]
        return None
