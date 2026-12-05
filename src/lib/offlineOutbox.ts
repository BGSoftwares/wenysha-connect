/**
 * Entries a teacher makes with no signal (marks, attendance) wait here and are sent as soon as the server can be
 * reached again. They live in this browser's local storage, so closing the app or restarting the phone does not lose
 * them. Each entry belongs to the person who made it and is only ever sent with that person's login.
 */
export const OUTBOX_KEY = "ablegodcollege_outbox_v1";
export const OUTBOX_EVENT = "ablegodcollege:outbox-changed";

export interface OutboxItem {
  id: string;
  /** Entering the same thing again replaces the waiting copy, so the newest value is the one sent. */
  key: string;
  kind: "attendance" | "marks";
  method: "POST";
  path: string;
  body: unknown;
  /** Short description shown to the teacher, such as "Marks: Form 2A Maths". */
  label: string;
  userId: number;
  createdAt: number;
  status: "pending" | "failed";
  error?: string;
}

export type OutboxSender = (item: OutboxItem) => Promise<unknown>;

export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return typeof error === "object" && error !== null && (error as { offline?: boolean }).offline === true;
}

function read(): OutboxItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is OutboxItem => Boolean(item) && typeof item.id === "string" && typeof item.path === "string")
      : [];
  } catch {
    return [];
  }
}

function write(items: OutboxItem[]) {
  try {
    if (items.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
    else localStorage.removeItem(OUTBOX_KEY);
  } catch {
    throw new Error("This device has no space left to keep your entries. Free some space and try again.");
  }
  window.dispatchEvent(new Event(OUTBOX_EVENT));
}

export function listOutbox(userId?: number): OutboxItem[] {
  return read().filter((item) => userId === undefined || item.userId === userId);
}

export function enqueue(entry: Omit<OutboxItem, "id" | "createdAt" | "status" | "error" | "method"> & { method?: "POST" }): OutboxItem {
  const item: OutboxItem = {
    ...entry,
    method: "POST",
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    status: "pending",
  };
  write([...read().filter((existing) => !(existing.userId === item.userId && existing.key === item.key)), item]);
  return item;
}

export function discard(id: string) {
  write(read().filter((item) => item.id !== id));
}

export function retryFailed(userId: number) {
  write(read().map((item) => (item.userId === userId && item.status === "failed" ? { ...item, status: "pending", error: undefined } : item)));
}

export function clearOutboxForTests() {
  localStorage.removeItem(OUTBOX_KEY);
}

let flushing = false;

/**
 * Sends waiting entries oldest first. Stops at the first network or server problem so nothing is sent out of order and
 * nothing is lost; an entry the server rejects as invalid is kept and marked failed so the teacher can see why.
 */
export async function flushOutbox(userId: number, send: OutboxSender): Promise<{ sent: number; failed: number; remaining: number }> {
  if (flushing) return { sent: 0, failed: 0, remaining: listOutbox(userId).filter((i) => i.status === "pending").length };
  flushing = true;
  let sent = 0;
  let failed = 0;
  try {
    const queue = listOutbox(userId).filter((item) => item.status === "pending").sort((a, b) => a.createdAt - b.createdAt);
    for (const item of queue) {
      // The entry may have been replaced or discarded while an earlier one was being sent.
      if (!read().some((current) => current.id === item.id)) continue;
      try {
        await send(item);
        write(read().filter((current) => current.id !== item.id));
        sent += 1;
      } catch (error) {
        const status = (error as { status?: number } | null)?.status;
        const rejected = typeof status === "number" && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
        if (!rejected) break;
        const message = describe(error);
        write(read().map((current) => (current.id === item.id ? { ...current, status: "failed", error: message } : current)));
        failed += 1;
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, failed, remaining: listOutbox(userId).filter((item) => item.status === "pending").length };
}

function describe(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const detail = (error as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    const first = Object.entries(error).find(([, value]) => value !== undefined);
    if (first) return `${first[0]}: ${Array.isArray(first[1]) ? first[1].join(" ") : String(first[1])}`;
  }
  return "The server did not accept this entry.";
}
