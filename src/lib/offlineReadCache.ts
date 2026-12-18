/**
 * Keeps the last good copy of the lists a teacher needs to work with no signal (classes, learners, subjects, exams,
 * the day's register). The copy is only used when the server cannot be reached, belongs to the signed-in person, and
 * is wiped when they sign out.
 */
const PREFIX = "ablegodcollege_readcache_v1:";
const MAX_BYTES = 1_500_000;
const CACHEABLE = /^\/(school\/(?!student-fees)|exams\/|attendance\/)/;

export function isCacheable(path: string): boolean {
  return CACHEABLE.test(path);
}

function cacheKey(userId: number | string, url: string) {
  return `${PREFIX}${userId}:${url}`;
}

export function saveRead(userId: number | string, url: string, data: unknown) {
  try {
    const text = JSON.stringify({ savedAt: Date.now(), data });
    if (text.length > MAX_BYTES) return;
    localStorage.setItem(cacheKey(userId, url), text);
  } catch {
    // A full device just means this copy is not kept.
  }
}

export function loadRead<T>(userId: number | string, url: string): { data: T; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(cacheKey(userId, url));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: T };
    return typeof parsed?.savedAt === "number" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearReadCache() {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
      (key): key is string => Boolean(key?.startsWith(PREFIX)),
    );
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing to clear.
  }
}
