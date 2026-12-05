import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discard, enqueue, flushOutbox, isOfflineError, listOutbox, retryFailed } from "@/lib/offlineOutbox";
import { clearReadCache, isCacheable, loadRead, saveRead } from "@/lib/offlineReadCache";

const entry = (key: string, userId = 1) => ({ key, kind: "attendance" as const, path: "/attendance/attendance/", body: { key }, label: key, userId });

describe("offline outbox", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("keeps only the newest copy of the same entry", () => {
    enqueue(entry("a"));
    enqueue({ ...entry("a"), body: { key: "a", newer: true } });
    const items = listOutbox(1);
    expect(items).toHaveLength(1);
    expect(items[0].body).toEqual({ key: "a", newer: true });
  });

  it("only sends the signed-in person's entries", async () => {
    enqueue(entry("mine", 1));
    enqueue(entry("theirs", 2));
    const sent: string[] = [];
    const result = await flushOutbox(1, async (item) => { sent.push(item.key); });
    expect(sent).toEqual(["mine"]);
    expect(result).toMatchObject({ sent: 1, failed: 0, remaining: 0 });
    expect(listOutbox(2)).toHaveLength(1);
  });

  it("stops at a network failure and keeps everything for later, in order", async () => {
    enqueue(entry("one"));
    enqueue(entry("two"));
    enqueue(entry("three"));
    const sent: string[] = [];
    const result = await flushOutbox(1, async (item) => {
      if (item.key === "two") throw Object.defineProperty({}, "offline", { value: true });
      sent.push(item.key);
    });
    expect(sent).toEqual(["one"]);
    expect(result.remaining).toBe(2);
    expect(listOutbox(1).map((i) => i.key)).toEqual(["two", "three"]);
  });

  it("keeps an entry the server rejects, marks it failed and carries on", async () => {
    enqueue(entry("bad"));
    enqueue(entry("good"));
    const result = await flushOutbox(1, async (item) => {
      if (item.key === "bad") throw Object.defineProperty({ detail: "Marks are locked." }, "status", { value: 400 });
    });
    expect(result).toMatchObject({ sent: 1, failed: 1, remaining: 0 });
    const [failed] = listOutbox(1);
    expect(failed).toMatchObject({ key: "bad", status: "failed", error: "Marks are locked." });
    retryFailed(1);
    expect(listOutbox(1)[0].status).toBe("pending");
    discard(listOutbox(1)[0].id);
    expect(listOutbox(1)).toHaveLength(0);
  });

  it("treats server errors and expired logins as try-later, not as rejected", async () => {
    enqueue(entry("a"));
    for (const status of [500, 401, 429]) {
      await flushOutbox(1, async () => { throw Object.defineProperty({}, "status", { value: status }); });
      expect(listOutbox(1)[0].status).toBe("pending");
    }
  });

  it("recognises a lost connection", () => {
    expect(isOfflineError(Object.defineProperty({}, "offline", { value: true }))).toBe(true);
    expect(isOfflineError({ detail: "Bad request" })).toBe(false);
  });
});

describe("offline read cache", () => {
  beforeEach(() => localStorage.clear());

  it("only saves school, exam and attendance lists, never fees or admissions", () => {
    expect(isCacheable("/school/students/")).toBe(true);
    expect(isCacheable("/exams/exams/")).toBe(true);
    expect(isCacheable("/attendance/attendance/")).toBe(true);
    expect(isCacheable("/school/student-fees/")).toBe(false);
    expect(isCacheable("/finance/payments/")).toBe(false);
    expect(isCacheable("/admissions/admissions/")).toBe(false);
  });

  it("keeps copies per person and wipes them all on sign-out", () => {
    saveRead(1, "/api/school/students/", [{ id: 1 }]);
    expect(loadRead(1, "/api/school/students/")?.data).toEqual([{ id: 1 }]);
    expect(loadRead(2, "/api/school/students/")).toBeNull();
    clearReadCache();
    expect(loadRead(1, "/api/school/students/")).toBeNull();
  });
});
