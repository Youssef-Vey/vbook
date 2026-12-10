import { describe, expect, it } from "vitest";
import {
  clearFailedLogins,
  hashPassword,
  isLoginLocked,
  recordFailedLogin,
  resetFailedLogins,
  verifyPassword,
} from "@/lib/passwords";
import {
  checkResetToken,
  checkVerificationCode,
  generateResetToken,
  generateVerificationCode,
  hashSecret,
  verifySecretHash,
} from "@/lib/email";
import {
  changePasswordSchema,
  loginSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
  verifyCodeSchema,
} from "@/lib/validations/auth";

describe("auth Zod schemas", () => {
  it("registerSchema rejects bad input", () => {
    const base = {
      name: "Jane Doe",
      username: "janedoe",
      email: "jane@school.edu",
      password: "secret123",
      confirmPassword: "secret123",
      department: "AAOC",
    };
    expect(registerSchema.safeParse(base).success).toBe(true);
    // branch is required
    expect(registerSchema.safeParse({ ...base, department: "" }).success).toBe(false);
    const { department, ...noDepartment } = base;
    expect(registerSchema.safeParse(noDepartment).success).toBe(false);
    // short username
    expect(registerSchema.safeParse({ ...base, username: "ab" }).success).toBe(false);
    // username with a dash is not allowed
    expect(registerSchema.safeParse({ ...base, username: "jane-doe" }).success).toBe(false);
    // bad email
    expect(registerSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    // password without a number
    expect(registerSchema.safeParse({ ...base, password: "password", confirmPassword: "password" }).success).toBe(false);
    // password too short
    expect(registerSchema.safeParse({ ...base, password: "a1b2c3", confirmPassword: "a1b2c3" }).success).toBe(false);
    // mismatched confirmation
    expect(registerSchema.safeParse({ ...base, confirmPassword: "different1" }).success).toBe(false);
    // admin roles cannot self-register
    expect(registerSchema.safeParse({ ...base, role: "ADMIN" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, role: "TEACHER" }).success).toBe(true);
  });

  it("loginSchema requires a valid email and a password", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });

  it("verifyCodeSchema only accepts exactly 6 digits", () => {
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "123456" }).success).toBe(true);
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "12345" }).success).toBe(false);
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "1234567" }).success).toBe(false);
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "abcdef" }).success).toBe(false);
  });

  it("resetPasswordSchema requires matching passwords", () => {
    const good = { email: "a@b.co", token: "tok", password: "newpass1", confirmPassword: "newpass1" };
    expect(resetPasswordSchema.safeParse(good).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ ...good, confirmPassword: "otherpass1" }).success).toBe(false);
  });

  it("changePasswordSchema rejects same-as-current and mismatched passwords", () => {
    const good = { currentPassword: "oldpass1", newPassword: "newpass1", confirmPassword: "newpass1" };
    expect(changePasswordSchema.safeParse(good).success).toBe(true);
    expect(
      changePasswordSchema.safeParse({ ...good, newPassword: "oldpass1", confirmPassword: "oldpass1" }).success,
    ).toBe(false);
    expect(changePasswordSchema.safeParse({ ...good, confirmPassword: "nope1234" }).success).toBe(false);
  });

  it("profileUpdateSchema validates URLs and privacy values", () => {
    expect(profileUpdateSchema.safeParse({ bio: "hi" }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ avatarUrl: "not-a-url" }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ avatarUrl: "https://example.com/a.png" }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ privacy: "FRIENDS" }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ privacy: "EVERYONE" }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ bio: "x".repeat(501) }).success).toBe(false);
  });
});

describe("verification code generation", () => {
  it("is always 6 digits and random", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateVerificationCode()));
    for (const code of codes) expect(code).toMatch(/^\d{6}$/);
    // 200 draws from 1,000,000 values should almost never collide entirely.
    expect(codes.size).toBeGreaterThan(190);
  });

  it("reset tokens are 64 hex chars and random", () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe("Argon2 password hashing", () => {
  it("hash verifies and differs from the plaintext", async () => {
    const hash = await hashPassword("secret123");
    expect(hash).not.toBe("secret123");
    expect(hash).toContain("argon2");
    expect(await verifyPassword(hash, "secret123")).toBe(true);
    expect(await verifyPassword(hash, "wrongpass")).toBe(false);
  });
});

describe("code / token hashing", () => {
  it("hashSecret round-trips and is not reversible by inspection", () => {
    const hash = hashSecret("123456");
    expect(hash).not.toContain("123456");
    expect(verifySecretHash("123456", hash)).toBe(true);
    expect(verifySecretHash("654321", hash)).toBe(false);
  });
});

describe("checkVerificationCode (pure verify logic)", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const record = {
    codeHash: hashSecret("123456"),
    expiresAt: new Date("2026-12-09T12:05:00Z"),
    attempts: 0,
    used: false,
  };

  it("accepts the right code before expiry", () => {
    expect(checkVerificationCode(record, "123456", now)).toEqual({ ok: true });
  });
  it("rejects a wrong code", () => {
    expect(checkVerificationCode(record, "000000", now)).toEqual({
      ok: false,
      error: "invalid-code",
    });
  });
  it("rejects an expired code", () => {
    expect(
      checkVerificationCode(record, "123456", new Date("2026-12-09T12:06:00Z")),
    ).toEqual({ ok: false, error: "expired" });
  });
  it("rejects a used code", () => {
    expect(checkVerificationCode({ ...record, used: true }, "123456", now)).toEqual({
      ok: false,
      error: "already-used",
    });
  });
  it("rejects after 5 attempts", () => {
    expect(checkVerificationCode({ ...record, attempts: 5 }, "123456", now)).toEqual({
      ok: false,
      error: "too-many-attempts",
    });
    expect(checkVerificationCode({ ...record, attempts: 4 }, "123456", now)).toEqual({
      ok: true,
    });
  });
});

describe("brute-force lockout (in-memory)", () => {
  it("locks after 5 failed logins in 15 minutes, clears on success", () => {
    resetFailedLogins();
    const email = "brute@school.edu";
    expect(isLoginLocked(email)).toBe(false);
    for (let i = 0; i < 4; i++) {
      recordFailedLogin(email);
      expect(isLoginLocked(email)).toBe(false);
    }
    recordFailedLogin(email);
    expect(isLoginLocked(email)).toBe(true);
    clearFailedLogins(email);
    expect(isLoginLocked(email)).toBe(false);
    resetFailedLogins();
  });
});

describe("checkResetToken (pure verify logic)", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const record = {
    tokenHash: hashSecret("reset-token-abc"),
    expiresAt: new Date("2026-12-09T13:00:00Z"),
    used: false,
  };
  it("accepts the right token, rejects wrong / expired / used", () => {
    expect(checkResetToken(record, "reset-token-abc", now)).toEqual({ ok: true });
    expect(checkResetToken(record, "nope", now)).toEqual({
      ok: false,
      error: "invalid-token",
    });
    expect(
      checkResetToken(record, "reset-token-abc", new Date("2026-12-09T13:01:00Z")),
    ).toEqual({ ok: false, error: "expired" });
    expect(checkResetToken({ ...record, used: true }, "reset-token-abc", now)).toEqual({
      ok: false,
      error: "already-used",
    });
  });
});
