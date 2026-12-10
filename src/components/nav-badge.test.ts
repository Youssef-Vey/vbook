import { describe, expect, it } from "vitest";
import { formatBadgeCount } from "./nav-badge";

describe("formatBadgeCount", () => {
  it("returns null when there is nothing to show", () => {
    expect(formatBadgeCount(0)).toBeNull();
    expect(formatBadgeCount(-3)).toBeNull();
  });

  it("returns the count as a string", () => {
    expect(formatBadgeCount(1)).toBe("1");
    expect(formatBadgeCount(99)).toBe("99");
  });

  it('caps above 99 at "99+"', () => {
    expect(formatBadgeCount(100)).toBe("99+");
    expect(formatBadgeCount(1234)).toBe("99+");
  });
});
