/**
 * Tests for the register flow's pure pieces (no live database):
 * registration validation, Argon2 hashing and the 6-digit code helpers
 * in src/lib/email.ts (kept as tested utilities even though sign-up no
 * longer sends a verification code — accounts now wait for admin
 * approval). The route itself needs Postgres (see README) so it is not
 * exercised here.
 */
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/passwords";
import {
  checkVerificationCode,
  generateVerificationCode,
  hashSecret,
} from "@/lib/email";
import { registerSchema } from "@/lib/validations/auth";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";

describe("register validation", () => {
  const valid = {
    name: "Jane Doe",
    username: "janedoe",
    email: "jane@school.edu",
    password: "secret123",
    confirmPassword: "secret123",
    department: "AAOC",
    role: "STUDENT" as const,
  };

  it("accepts a complete valid registration", () => {
    const parsed = registerSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.role).toBe("STUDENT");
      expect(parsed.data.email).toBe("jane@school.edu");
      expect(parsed.data.department).toBe("AAOC");
    }
  });

  it("requires the branch (department)", () => {
    const { department, ...noDepartment } = valid;
    expect(registerSchema.safeParse(noDepartment).success).toBe(false);
    expect(
      registerSchema.safeParse({ ...valid, department: "" }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...valid, department: "   " }).success,
    ).toBe(false);
  });

  it("ignores class and school ID sent at registration", () => {
    // Class / school ID are not collected at sign-up any more; if a
    // client still sends them they are stripped, not stored.
    const parsed = registerSchema.safeParse({
      ...valid,
      className: "10B",
      schoolId: "S123",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("className" in parsed.data).toBe(false);
      expect("schoolId" in parsed.data).toBe(false);
    }
  });

  it("defaults role to STUDENT", () => {
    const { role, ...rest } = valid;
    const parsed = registerSchema.safeParse(rest);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.role).toBe("STUDENT");
  });

  it("rejects bad input", () => {
    const cases: Record<string, unknown>[] = [
      { ...valid, name: "J" },
      { ...valid, username: "jane doe" },
      { ...valid, username: "ab" },
      { ...valid, username: "a".repeat(31) },
      { ...valid, email: "not-an-email" },
      { ...valid, password: "short1", confirmPassword: "short1" },
      { ...valid, password: "allletters", confirmPassword: "allletters" },
      { ...valid, password: "12345678", confirmPassword: "12345678" },
      { ...valid, confirmPassword: "different1" },
      { ...valid, role: "SUPER_ADMIN" },
      { ...valid, role: "ADMIN" },
    ];
    for (const input of cases) {
      expect(registerSchema.safeParse(input).success, JSON.stringify(input)).toBe(false);
    }
  });
});

describe("register: 6-digit verification code", () => {
  it("is 6 digits and random across draws", () => {
    const codes = Array.from({ length: 100 }, () => generateVerificationCode());
    for (const code of codes) {
      expect(code).toMatch(/^\d{6}$/);
    }
    expect(new Set(codes).size).toBeGreaterThan(90);
  });

  it("is stored only as a hash and verifies through the pure checker", () => {
    const code = generateVerificationCode();
    const record = {
      codeHash: hashSecret(code),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 0,
      used: false,
    };
    expect(checkVerificationCode(record, code)).toEqual({ ok: true });
    expect(checkVerificationCode(record, "000000")).toEqual({
      ok: false,
      error: "invalid-code",
    });
    const expired = { ...record, expiresAt: new Date(Date.now() - 1000) };
    expect(checkVerificationCode(expired, code)).toEqual({
      ok: false,
      error: "expired",
    });
  });
});

describe("register: Argon2 password hash", () => {
  it("verifies and differs from the plaintext", async () => {
    const hash = await hashPassword("secret123");
    expect(hash).not.toBe("secret123");
    expect(await verifyPassword(hash, "secret123")).toBe(true);
    expect(await verifyPassword(hash, "Secret123")).toBe(false);
  });
});

describe("register: rate limiting", () => {
  it("allows up to the limit, then blocks", () => {
    resetRateLimits();
    const key = `register-test:${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      expect(rateLimit(key, 5, 15 * 60 * 1000).allowed).toBe(true);
    }
    const blocked = rateLimit(key, 5, 15 * 60 * 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    resetRateLimits();
  });
});
