import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_TOKEN_KEY, refreshAccessToken } from "@/lib/api";

const REFRESH_KEY = "ablegodcollege_refresh_token";
const CSRF_KEY = "ablegodcollege_csrf_token";
const REFRESHED_AT_KEY = "ablegodcollege_access_refreshed_at";
const cookieModeHeaders = {
  "Content-Type": "application/json",
  "X-Refresh-Cookie-Mode": "enabled",
};
const json = (status: number, body: unknown, headers: Record<string, string> = { "Content-Type": "application/json" }) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers }));

describe("refreshAccessToken", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(ACCESS_TOKEN_KEY, "access-1");
    sessionStorage.setItem(CSRF_KEY, "csrf-1");
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    if (Object.prototype.hasOwnProperty.call(navigator, "locks")) {
      delete (navigator as Navigator & { locks?: LockManager }).locks;
    }
  });

  it("shares one cookie refresh between requests that expire together", async () => {
    const fetchMock = vi.fn(() => json(200, { access: "access-2" }, cookieModeHeaders));
    vi.stubGlobal("fetch", fetchMock);

    const results = await Promise.all([
      refreshAccessToken("access-1"),
      refreshAccessToken("access-1"),
      refreshAccessToken("access-1"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results).toEqual(["access-2", "access-2", "access-2"]);
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("access-2");
    expect(localStorage.getItem(REFRESH_KEY)).toBeNull();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.credentials).toBe("include");
    expect(JSON.parse(String(init.body))).toEqual({});
    expect(new Headers(init.headers).get("X-Session-Mode")).toBe("cookie");
    expect(new Headers(init.headers).get("X-CSRFToken")).toBe("csrf-1");
  });

  it("upgrades an old browser refresh token once, then removes it from local storage", async () => {
    localStorage.setItem(REFRESH_KEY, "legacy-refresh");
    const fetchMock = vi.fn(() => json(200, { access: "access-2" }, cookieModeHeaders));
    vi.stubGlobal("fetch", fetchMock);

    await expect(refreshAccessToken("access-1")).resolves.toBe("access-2");

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ refresh: "legacy-refresh" });
    expect(localStorage.getItem(REFRESH_KEY)).toBeNull();
  });

  it("uses a token refreshed in another tab while waiting for the browser lock", async () => {
    const lockRequest = vi.fn(async (_name: string, _options: unknown, callback: () => Promise<string>) => {
      localStorage.setItem(ACCESS_TOKEN_KEY, "access-from-other-tab");
      localStorage.setItem(REFRESHED_AT_KEY, String(Date.now() + 100));
      return callback();
    });
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request: lockRequest },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(refreshAccessToken("access-1")).resolves.toBe("access-from-other-tab");
    expect(lockRequest).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid session without persisting a new refresh token", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(401, { detail: "Refresh session is missing." })));

    await expect(refreshAccessToken("access-1")).rejects.toThrow("Refresh session is missing.");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("access-1");
    expect(localStorage.getItem(REFRESH_KEY)).toBeNull();
  });
});
