import { describe, expect, it, beforeEach } from "vitest";
import { adminRateLimit, rateLimit, resetRateLimits } from "@/lib/rate-limit";

describe("rateLimit (in-memory sliding window)", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows requests up to the limit, then blocks", () => {
    for (let i = 0; i < 3; i++) {
      const r = rateLimit("user-1", 3, 60_000);
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(2 - i);
    }
    const blocked = rateLimit("user-1", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.resetAt).toBeGreaterThan(Date.now());
  });

  it("tracks keys independently", () => {
    rateLimit("a", 1, 60_000);
    expect(rateLimit("a", 1, 60_000).allowed).toBe(false);
    expect(rateLimit("b", 1, 60_000).allowed).toBe(true);
  });

  it("adminRateLimit allows 120 requests per minute per admin", () => {
    const first = adminRateLimit("admin-1");
    expect(first.allowed).toBe(true);
    expect(first.limit).toBe(120);
    expect(first.remaining).toBe(119);
  });
});
