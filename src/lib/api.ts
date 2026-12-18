/**
 * API client for Django REST backend.
 * Access tokens stay short-lived; browser refresh tokens use an HttpOnly cookie.
 */

import { setGradingSection } from "./grading";
import { queryClient } from "./queryClient";
import { clearReadCache, isCacheable, loadRead, saveRead } from "./offlineReadCache";

const getApiBaseUrl = (): string => {
  const url = import.meta.env.VITE_API_BASE_URL;
  if (!url) {
    return "/api";
  }
  return url.replace(/\/$/, "");
};

export const ACCESS_TOKEN_KEY = "ablegodcollege_access_token";
const LEGACY_REFRESH_KEY = "ablegodcollege_refresh_token";
const ACCESS_REFRESHED_AT_KEY = "ablegodcollege_access_refreshed_at";
const USER_KEY = "ablegodcollege_user";
export const SESSION_ACTIVITY_KEY = "ablegodcollege_last_activity";
export const INACTIVITY_LOGOUT_KEY = "ablegodcollege_inactivity_logout_at";
export const AUTH_STATE_EVENT = "ablegodcollege:auth-state-changed";
const SESSION_MODE_HEADER = "X-Session-Mode";
const SESSION_MODE_COOKIE = "cookie";
const CSRF_HEADER = "X-CSRFToken";
const REFRESH_COOKIE_MODE_HEADER = "X-Refresh-Cookie-Mode";
const REFRESH_LOCK_NAME = "ablegodcollege-refresh-session";
const CSRF_TOKEN_SESSION_KEY = "ablegodcollege_csrf_token";

let csrfToken: string | null = null;
let csrfInFlight: Promise<string> | null = null;

function dispatchAuthStateChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_STATE_EVENT));
  }
}

export function getToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export type SchoolSection = "secondary" | "primary";
export const SECTION_LABELS: Record<SchoolSection, string> = { secondary: "Secondary School", primary: "Primary School" };
const SECTION_CHOICE_KEY = "ablegodcollege_section_choice";

export type StoredUser = {
  id: number; email: string; username: string; role?: string; full_name?: string;
  section?: SchoolSection; sections?: SchoolSection[];
};

/** The school the person last picked on the sign-in page, so the picker opens on it next time. */
export function getRememberedSection(): SchoolSection {
  try {
    return localStorage.getItem(SECTION_CHOICE_KEY) === "primary" ? "primary" : "secondary";
  } catch {
    return "secondary";
  }
}

function rememberSection(section: SchoolSection | undefined): void {
  if (!section) return;
  try { localStorage.setItem(SECTION_CHOICE_KEY, section); } catch { /* private mode */ }
}

/** Mark the page so the Primary School accent colour applies. */
export function applySectionTheme(section: SchoolSection | undefined): void {
  setGradingSection(section);
  if (typeof document === "undefined") return;
  if (section === "primary") document.documentElement.setAttribute("data-section", "primary");
  else document.documentElement.removeAttribute("data-section");
}

/** Offline copies belong to one person in one school, so switching school never shows the other school's lists. */
function readCacheOwner(): string | undefined {
  const user = getStoredUser();
  return user ? `${user.id}:${user.section ?? "secondary"}` : undefined;
}

export function setTokens(access: string, user?: StoredUser): void {
  // A new login may belong to a different person on this browser. Drop cached
  // portal responses before the new identity starts issuing queries.
  queryClient.clear();
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(ACCESS_REFRESHED_AT_KEY, String(Date.now() + 1));
  // Remove a token written by old SPA releases. The backend has already moved
  // the replacement into its HttpOnly cookie.
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  localStorage.setItem(SESSION_ACTIVITY_KEY, String(Date.now()));
  localStorage.removeItem(INACTIVITY_LOGOUT_KEY);
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    rememberSection(user.section);
    applySectionTheme(user.section);
  }
  dispatchAuthStateChange();
}

export function clearAuth(): void {
  queryClient.clear();
  clearReadCache();
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  localStorage.removeItem(ACCESS_REFRESHED_AT_KEY);
  localStorage.removeItem(USER_KEY);
  applySectionTheme(undefined);
  localStorage.removeItem(SESSION_ACTIVITY_KEY);
  sessionStorage.removeItem(CSRF_TOKEN_SESSION_KEY);
  dispatchAuthStateChange();
}

export function getStoredUser(): StoredUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export interface LoginResponse {
  access: string;
  /** Present only for non-browser API clients using the legacy JSON transport. */
  refresh?: string;
  user: {
    id: number;
    email: string;
    username: string;
    role?: string;
    full_name?: string;
    must_change_password?: boolean;
    mfa_setup_required?: boolean;
    section?: SchoolSection;
    sections?: SchoolSection[];
  };
}

export interface ApiError {
  detail?: unknown;
  [key: string]: unknown;
}

function formatErrorValue(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") return [String(value)];
  if (Array.isArray(value)) return value.flatMap(formatErrorValue);
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, nested]) => {
      const messages = formatErrorValue(nested);
      return messages.map(message => `${key}: ${message}`);
    });
  }
  return [];
}

/** Extract a user-facing message from an API error or thrown value. */
export function getErrorMessage(err: unknown): string {
  if (err == null) return "Something went wrong.";
  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const error = err as ApiError;
    const detailMessages = formatErrorValue(error.detail);
    if (detailMessages.length) return detailMessages.join(" ");

    // Django REST Framework validation responses put errors under fields such
    // as `email` or `username`, without a top-level `detail` key.
    const fieldMessages = Object.entries(error)
      .filter(([key]) => !["status", "statusText", "code", "message"].includes(key))
      .flatMap(([field, value]) => formatErrorValue(value).map(message => `${field}: ${message}`));
    if (fieldMessages.length) return fieldMessages.join(" ");
    if ("message" in error) return String(error.message);
  }
  return "Something went wrong.";
}

async function request<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string>; cookieSession?: boolean } = {}
): Promise<T> {
  const { params, cookieSession = false, ...init } = options;
  const base = getApiBaseUrl();
  let url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;
  if (params && Object.keys(params).length) {
    const search = new URLSearchParams(params).toString();
    url += (url.includes("?") ? "&" : "?") + search;
  }
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (!(init.body instanceof FormData)) {
    headers["Content-Type"] = headers["Content-Type"] || "application/json";
  }
  if (cookieSession) {
    headers[SESSION_MODE_HEADER] = SESSION_MODE_COOKIE;
    if (!isSafeMethod(init.method)) headers[CSRF_HEADER] = await getCsrfToken();
  }
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, credentials: cookieSession ? "include" : init.credentials });
  } catch {
    // Only a plain read can be answered from the saved copy; anything that changes data must really reach the server.
    const userId = readCacheOwner();
    if ((init.method ?? "GET") === "GET" && userId !== undefined && isCacheable(path)) {
      const saved = loadRead<T>(userId, url);
      if (saved) return saved.data;
    }
    const offline: ApiError = { detail: "Unable to reach the server. Please check your internet connection or try again later." };
    Object.defineProperty(offline, "offline", { value: true, enumerable: false });
    throw offline;
  }
  // Renew an expired access token once, then retry the protected request.
  if (res.status === 401 && token && !/\/auth\/(login|mfa\/verify|token\/refresh)\//.test(path)) {
    try {
      const refreshedToken = await refreshAccessToken(token);
      (headers as Record<string, string>)["Authorization"] = `Bearer ${refreshedToken}`;
      res = await fetch(url, { ...init, headers });
    } catch {
      revokeSession();
      clearAuth();
    }
  }
  if (cookieSession && res.ok && !isCookieSessionEnabled(res)) {
    throw { detail: "The server must be updated before secure browser sessions can be used." } satisfies ApiError;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: ApiError = typeof data === "object" && data !== null ? data : {};
    // Keep DRF's field errors intact. Replacing them with the HTTP status text
    // made valid-looking form submissions surface only as "Bad Request".
    if (!Object.keys(err).length) err.detail = res.statusText || `Request failed (${res.status})`;
    // Not enumerable, so it never shows up among the form-field errors.
    Object.defineProperty(err, "status", { value: res.status, enumerable: false });
    throw err;
  }
  if ((init.method ?? "GET") === "GET" && isCacheable(path)) {
    const userId = readCacheOwner();
    if (userId !== undefined) saveRead(userId, url, data);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, params?: Record<string, string>) =>
    request<T>(path, { method: "GET", params }),

  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),

  /** First-party browser session mutation; refresh credentials remain HttpOnly. */
  postCookieSession: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined, cookieSession: true }),

  postForm: <T>(path: string, body: FormData) =>
    request<T>(path, { method: "POST", body }),

  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),

  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),

  patchForm: <T>(path: string, body: FormData) =>
    request<T>(path, { method: "PATCH", body }),

  delete: <T>(path: string) =>
    request<T>(path, { method: "DELETE" }),
};

/** Fetches a file that only signed-in people may see (the browser cannot attach the login to a plain image link). */
export async function fetchAuthenticatedBlob(path: string): Promise<Blob> {
  const base = getApiBaseUrl();
  const apiBase = new URL(base, window.location.origin);
  const url = path.startsWith("http")
    ? new URL(path).toString()
    : new URL(`${apiBase.pathname.replace(/\/$/, "")}${path.startsWith("/") ? "" : "/"}${path}`, apiBase.origin).toString();
  const apiOrigin = apiBase.origin;
  const token = getToken();
  const sendAuthorization = new URL(url).origin === apiOrigin;
  const fetchFile = (accessToken?: string | null) => fetch(url, {
    headers: sendAuthorization && accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    credentials: sendAuthorization ? "include" : "omit",
  });

  let response = await fetchFile(sendAuthorization ? token : null);
  if (response.status === 401 && token && sendAuthorization) {
    try {
      response = await fetchFile(await refreshAccessToken(token));
    } catch {
      revokeSession();
      clearAuth();
    }
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw data && typeof data === "object" ? data : { detail: "Could not download this file." };
  }
  return response.blob();
}

export async function downloadAuthenticatedFile(path: string, filename: string): Promise<void> {
  const objectUrl = URL.createObjectURL(await fetchAuthenticatedBlob(path));
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename || "download";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/** Returned instead of tokens when the account has two-step verification turned on. */
export interface MfaChallenge {
  mfa_required: true;
  mfa_token: string;
  mfa_method: "email" | "totp";
  masked_destination: string | null;
  expires_in: number;
}

export type LoginResult = LoginResponse | MfaChallenge;

export function isMfaChallenge(result: LoginResult): result is MfaChallenge {
  return (result as MfaChallenge).mfa_required === true;
}

/** Step 1: password. Resolves with tokens, or with an MfaChallenge that must be completed via verifyMfa(). */
export async function login(email: string, password: string, section?: SchoolSection): Promise<LoginResult> {
  const data = await api.postCookieSession<LoginResult>("/auth/login/", section ? { email, password, section } : { email, password });
  if (isMfaChallenge(data)) return data;
  setTokens(data.access, data.user);
  return data;
}

/** Move a signed-in person between the Secondary and Primary schools they may use. */
export async function switchSection(section: SchoolSection): Promise<LoginResponse> {
  const data = await api.post<LoginResponse>("/auth/switch-section/", { section });
  setTokens(data.access, data.user);
  return data;
}

/** Step 2: the 6-digit code from the authenticator app (or email). */
export async function verifyMfa(mfaToken: string, code: string): Promise<LoginResponse> {
  const data = await api.postCookieSession<LoginResponse>("/auth/mfa/verify/", { mfa_token: mfaToken, code });
  setTokens(data.access, data.user);
  return data;
}

export async function resendMfaCode(mfaToken: string): Promise<{ detail: string; mfa_token: string; masked_destination: string | null; expires_in: number }> {
  return api.post("/auth/mfa/resend/", { mfa_token: mfaToken });
}

/** Store a fresh access token after a password change; the refresh token is in an HttpOnly cookie. */
export function applySessionTokens(access: string, _legacyRefresh?: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(ACCESS_REFRESHED_AT_KEY, String(Date.now() + 1));
  localStorage.removeItem(LEGACY_REFRESH_KEY);
}

const REVOKE_TIMEOUT_MS = 2500;

/**
 * Tell the server to revoke this device's refresh token. Resolves when the server has answered, when the
 * network is unreachable, or after a short timeout, so a slow server can never trap someone on a portal.
 * It fetches a CSRF token first when the page has none, so the revoke is not silently skipped.
 */
export async function revokeSession(): Promise<void> {
  const base = getApiBaseUrl().replace(/\/$/, "");
  const send = async () => {
    const csrf = csrfToken || sessionStorage.getItem(CSRF_TOKEN_SESSION_KEY) || readCookie("csrftoken") || await getCsrfToken();
    await fetch(`${base}/auth/logout/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [SESSION_MODE_HEADER]: SESSION_MODE_COOKIE,
        [CSRF_HEADER]: csrf,
      },
      credentials: "include",
      body: "{}",
      keepalive: true,
    });
  };
  await Promise.race([send().catch(() => undefined), new Promise<void>((resolve) => setTimeout(resolve, REVOKE_TIMEOUT_MS))]);
}

let endingSession: Promise<void> | null = null;

/**
 * End this browser's session: revoke the refresh token on the server, then wipe the local session and cached portal
 * data. Safe to call twice (a double click, or the idle timer and a button together): the second call joins the first.
 * Callers decide where to go next.
 */
export function endSession(): Promise<void> {
  if (!endingSession) {
    endingSession = revokeSession().then(clearAuth).finally(() => { endingSession = null; });
  }
  return endingSession;
}

/** Sign out on every device (lost phone, shared computer), then end this browser's session too. */
export async function signOutEverywhere(): Promise<number> {
  const result = await api.post<{ sessions_ended: number }>("/auth/logout-all/", {});
  clearAuth();
  return result.sessions_ended;
}

/**
 * The one way every Sign Out button ends a session: revoke on the server, wipe the local session and cached portal data,
 * then leave the portal with a full page load so nothing from the previous user stays in memory. Pass the click event
 * when used from a link so the link itself does not navigate.
 */
export function signOutAndLeave(event?: { preventDefault: () => void }): void {
  event?.preventDefault();
  void endSession().finally(() => window.location.assign("/auth"));
}

export async function signup(payload: {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  role: "student" | "parent" | "teacher" | "accounts";
  additional_info?: Record<string, unknown>;
}): Promise<{ detail: string }> {
  return api.post<{ detail: string }>("/auth/signup/", payload);
}

let refreshInFlight: Promise<string> | null = null;

/**
 * Get a new access token. Refresh tokens rotate and the old one is blacklisted, so two requests that
 * expire together must share ONE refresh call: the second call with the same token would be rejected
 * and sign the user out. Everything that needs a refresh waits for the same promise.
 */
export function refreshAccessToken(rejectedToken?: string): Promise<string> {
  if (!refreshInFlight) {
    const requestedAt = Date.now();
    const refresh = async () => {
      const latest = getToken();
      const refreshedAt = Number(localStorage.getItem(ACCESS_REFRESHED_AT_KEY) || 0);
      // Another tab may have rotated the shared HttpOnly cookie and stored its
      // new short-lived access token while this tab waited for the browser lock.
      if (latest && ((rejectedToken && latest !== rejectedToken) || refreshedAt > requestedAt)) return latest;
      return requestNewTokens();
    };
    const lockManager = typeof navigator !== "undefined" ? navigator.locks : undefined;
    const work = lockManager
      ? lockManager.request(REFRESH_LOCK_NAME, { mode: "exclusive" }, refresh)
      : refresh();
    refreshInFlight = work.finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function requestNewTokens(): Promise<string> {
  const base = getApiBaseUrl();
  const refreshUrl = `${base.replace(/\/$/, "")}/auth/token/refresh/`;
  const legacyRefresh = localStorage.getItem(LEGACY_REFRESH_KEY);
  const res = await fetch(refreshUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      [SESSION_MODE_HEADER]: SESSION_MODE_COOKIE,
      [CSRF_HEADER]: await getCsrfToken(),
    },
    credentials: "include",
    body: JSON.stringify(legacyRefresh ? { refresh: legacyRefresh } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String((data as ApiError).detail) || "Refresh failed");
  if (!isCookieSessionEnabled(res)) throw new Error("The server must be updated before secure browser sessions can be used.");
  const tokens = data as { access?: string; refresh?: string };
  if (!tokens.access) throw new Error("Refresh response did not include an access token");
  const access = tokens.access;
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(ACCESS_REFRESHED_AT_KEY, String(Date.now() + 1));
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  dispatchAuthStateChange();
  return access;
}

/** Restore or upgrade a browser session without ever persisting a new refresh token. */
export async function restoreSession(): Promise<string> {
  const access = getToken();
  if (localStorage.getItem(LEGACY_REFRESH_KEY)) return refreshAccessToken(access ?? undefined);
  if (access) return access;
  return refreshAccessToken();
}

function isSafeMethod(method?: string): boolean {
  return ["GET", "HEAD", "OPTIONS", "TRACE"].includes((method || "GET").toUpperCase());
}

function isCookieSessionEnabled(response: Response): boolean {
  return response.headers.get(REFRESH_COOKIE_MODE_HEADER)?.toLowerCase() === "enabled";
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const cookie = document.cookie.split(";").map(value => value.trim()).find(value => value.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
}

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  const savedToken = sessionStorage.getItem(CSRF_TOKEN_SESSION_KEY);
  if (savedToken) {
    csrfToken = savedToken;
    return savedToken;
  }
  if (!csrfInFlight) {
    csrfInFlight = (async () => {
      const base = getApiBaseUrl().replace(/\/$/, "");
      const response = await fetch(`${base}/auth/csrf/`, { method: "GET", credentials: "include" });
      const data = await response.json().catch(() => ({})) as { csrfToken?: string };
      if (!response.ok || !data.csrfToken) throw new Error("Could not start a secure browser session. Refresh the page and try again.");
      const receivedToken = data.csrfToken;
      csrfToken = receivedToken;
      sessionStorage.setItem(CSRF_TOKEN_SESSION_KEY, receivedToken);
      return receivedToken;
    })().finally(() => { csrfInFlight = null; });
  }
  return await csrfInFlight;
}
