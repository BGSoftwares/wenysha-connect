import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_TOKEN_KEY, endSession } from "@/lib/api";

const CSRF_KEY = "ablegodcollege_csrf_token";
const ok = (body: unknown = {}, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("endSession", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(ACCESS_TOKEN_KEY, "access-1");
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it("revokes the refresh token on the server before wiping the local session", async () => {
    sessionStorage.setItem(CSRF_KEY, "csrf-1");
    const fetchMock = vi.fn((url: string) => ok({}, 204));
    vi.stubGlobal("fetch", fetchMock);

    await endSession();

    const logoutCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/auth/logout/"));
    expect(logoutCalls).toHaveLength(1);
    expect((logoutCalls[0][1] as RequestInit).credentials).toBe("include");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
    expect(sessionStorage.getItem(CSRF_KEY)).toBeNull();
  });

  it("fetches a CSRF token first when the page has none, so the revoke is not skipped", async () => {
    const fetchMock = vi.fn((url: string) => String(url).endsWith("/auth/csrf/") ? ok({ csrfToken: "csrf-new" }) : ok({}, 204));
    vi.stubGlobal("fetch", fetchMock);

    await endSession();

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.endsWith("/auth/csrf/"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/auth/logout/"))).toBe(true);
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it("still signs out locally when the network is down", async () => {
    sessionStorage.setItem(CSRF_KEY, "csrf-1");
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));

    await endSession();

    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
  });

  it("sends one logout request when called twice at once", async () => {
    sessionStorage.setItem(CSRF_KEY, "csrf-1");
    const fetchMock = vi.fn(() => ok({}, 204));
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([endSession(), endSession()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
