import { describe, expect, it } from "vitest";
import { INACTIVITY_TIMEOUT_MS, inactivityMsLeft, warningSecondsLeft } from "./session";

const T0 = 1_000_000;

describe("idle session timing", () => {
  it("gives no warning while the person is active", () => {
    expect(warningSecondsLeft(T0, T0)).toBeNull();
    expect(warningSecondsLeft(T0, T0 + 8 * 60_000)).toBeNull();
  });

  it("warns for the last minute and counts down in whole seconds", () => {
    expect(warningSecondsLeft(T0, T0 + INACTIVITY_TIMEOUT_MS - 60_000)).toBe(60);
    expect(warningSecondsLeft(T0, T0 + INACTIVITY_TIMEOUT_MS - 59_001)).toBe(60);
    expect(warningSecondsLeft(T0, T0 + INACTIVITY_TIMEOUT_MS - 1_000)).toBe(1);
  });

  it("stops warning once the time has run out", () => {
    expect(warningSecondsLeft(T0, T0 + INACTIVITY_TIMEOUT_MS)).toBeNull();
    expect(inactivityMsLeft(T0, T0 + INACTIVITY_TIMEOUT_MS + 5_000)).toBe(0);
  });

  it("treats a session with no recorded activity as fresh", () => {
    expect(inactivityMsLeft(null, T0)).toBe(INACTIVITY_TIMEOUT_MS);
    expect(warningSecondsLeft(null, T0)).toBeNull();
  });
});
