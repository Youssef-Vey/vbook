import { describe, expect, it } from "vitest";
import {
  HEARTBEAT_INTERVAL_MS,
  isOnline,
  ONLINE_WINDOW_MS,
} from "./presence";

const NOW = new Date("2026-12-10T22:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe("isOnline", () => {
  it("is false for null / undefined (never seen)", () => {
    expect(isOnline(null, NOW)).toBe(false);
    expect(isOnline(undefined, NOW)).toBe(false);
  });

  it("is true for a heartbeat within the 2-minute window", () => {
    expect(isOnline(ago(30 * 1000), NOW)).toBe(true);
    expect(isOnline(ago(ONLINE_WINDOW_MS), NOW)).toBe(true);
    expect(isOnline(NOW, NOW)).toBe(true);
  });

  it("is false once the heartbeat is older than the window", () => {
    expect(isOnline(ago(ONLINE_WINDOW_MS + 1000), NOW)).toBe(false);
    expect(isOnline(ago(10 * 60 * 1000), NOW)).toBe(false);
  });

  it("tolerates a timestamp slightly in the future (clock skew)", () => {
    expect(isOnline(new Date(NOW.getTime() + 5000), NOW)).toBe(true);
  });
});

describe("presence constants", () => {
  it("uses a 2-minute online window", () => {
    expect(ONLINE_WINDOW_MS).toBe(2 * 60 * 1000);
  });

  it("heartbeats at most once every 30 seconds", () => {
    expect(HEARTBEAT_INTERVAL_MS).toBe(30 * 1000);
  });
});
