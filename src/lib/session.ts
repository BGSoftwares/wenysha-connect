export const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
/** How long before the automatic sign-out the person is warned. */
export const INACTIVITY_WARNING_MS = 60 * 1000;

/** Milliseconds left before an idle session is signed out; 0 once it has run out. */
export function inactivityMsLeft(lastActivity: number | null, now: number): number {
  if (lastActivity === null) return INACTIVITY_TIMEOUT_MS;
  return Math.max(0, INACTIVITY_TIMEOUT_MS - (now - lastActivity));
}

/** Whole seconds to show in the "you are about to be signed out" warning, or null when no warning is due. */
export function warningSecondsLeft(lastActivity: number | null, now: number): number | null {
  const left = inactivityMsLeft(lastActivity, now);
  return left > 0 && left <= INACTIVITY_WARNING_MS ? Math.ceil(left / 1000) : null;
}
