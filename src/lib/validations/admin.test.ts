import { describe, expect, it } from "vitest";
import {
  adminReportQuerySchema,
  adminUserActionSchema,
  adminUserQuerySchema,
  changeRoleSchema,
  changeStatusSchema,
  resolveReportSchema,
  systemSettingsSchema,
} from "@/lib/validations/admin";

describe("changeRoleSchema", () => {
  it("accepts every Role enum value", () => {
    for (const role of ["SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT", "STAFF"]) {
      expect(changeRoleSchema.safeParse({ role }).success).toBe(true);
    }
  });

  it("rejects unknown roles", () => {
    expect(changeRoleSchema.safeParse({ role: "OWNER" }).success).toBe(false);
    expect(changeRoleSchema.safeParse({ role: "admin" }).success).toBe(false);
    expect(changeRoleSchema.safeParse({}).success).toBe(false);
  });
});

describe("changeStatusSchema", () => {
  it("accepts every AccountStatus value", () => {
    for (const status of ["PENDING", "ACTIVE", "SUSPENDED", "BANNED"]) {
      expect(changeStatusSchema.safeParse({ status }).success).toBe(true);
    }
  });

  it("rejects invalid statuses", () => {
    expect(changeStatusSchema.safeParse({ status: "DELETED" }).success).toBe(false);
    expect(changeStatusSchema.safeParse({ status: "REJECTED" }).success).toBe(false);
  });
});

describe("adminUserActionSchema", () => {
  it("accepts approve/suspend/ban/restore/reject without a role", () => {
    for (const action of ["approve", "reject", "suspend", "ban", "restore"]) {
      expect(adminUserActionSchema.safeParse({ action }).success).toBe(true);
    }
  });

  it("requires role when action is changeRole", () => {
    expect(
      adminUserActionSchema.safeParse({ action: "changeRole" }).success
    ).toBe(false);
    expect(
      adminUserActionSchema.safeParse({ action: "changeRole", role: "TEACHER" })
        .success
    ).toBe(true);
    expect(
      adminUserActionSchema.safeParse({ action: "changeRole", role: "OWNER" })
        .success
    ).toBe(false);
  });

  it("rejects unknown actions", () => {
    expect(adminUserActionSchema.safeParse({ action: "delete" }).success).toBe(false);
  });

  it("accepts adminScopes with changeRole, and only there", () => {
    expect(
      adminUserActionSchema.safeParse({
        action: "changeRole",
        role: "ADMIN",
        adminScopes: ["users.view", "users.approve"],
      }).success
    ).toBe(true);
    expect(
      adminUserActionSchema.safeParse({
        action: "changeRole",
        role: "ADMIN",
        adminScopes: [],
      }).success
    ).toBe(true);
    // "users.roles" is not a grantable scope — only SUPER_ADMIN changes roles.
    expect(
      adminUserActionSchema.safeParse({
        action: "changeRole",
        role: "ADMIN",
        adminScopes: ["users.roles"],
      }).success
    ).toBe(false);
    expect(
      adminUserActionSchema.safeParse({
        action: "approve",
        adminScopes: ["users.view"],
      }).success
    ).toBe(false);
  });
});

describe("resolveReportSchema", () => {
  it("accepts resolve/dismiss/review with an optional note", () => {
    expect(
      resolveReportSchema.safeParse({ status: "RESOLVED", note: "spam confirmed" })
        .success
    ).toBe(true);
    expect(resolveReportSchema.safeParse({ status: "DISMISSED" }).success).toBe(true);
  });

  it("rejects PENDING as a resolution status", () => {
    expect(resolveReportSchema.safeParse({ status: "PENDING" }).success).toBe(false);
  });

  it("rejects banUser unless the report is being resolved", () => {
    expect(
      resolveReportSchema.safeParse({ status: "DISMISSED", banUser: true }).success
    ).toBe(false);
    expect(
      resolveReportSchema.safeParse({ status: "RESOLVED", banUser: true }).success
    ).toBe(true);
  });
});

describe("adminUserQuerySchema / adminReportQuerySchema", () => {
  it("coerces page/pageSize and rejects out-of-range values", () => {
    expect(adminUserQuerySchema.safeParse({ page: "2", pageSize: "50" }).data).toEqual({
      page: 2,
      pageSize: 50,
    });
    expect(adminUserQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(adminUserQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(adminUserQuerySchema.safeParse({ role: "NOPE" }).success).toBe(false);
    expect(adminReportQuerySchema.safeParse({ status: "PENDING" }).success).toBe(true);
    expect(adminReportQuerySchema.safeParse({ targetType: "VIDEO" }).success).toBe(false);
  });
});

describe("systemSettingsSchema", () => {
  const valid = {
    schoolName: "VeeBook High",
    allowedEmailDomains: ["school.edu", "student.school.edu"],
    registrationOpen: true,
    requireEmailVerification: true,
    requireAdminApproval: true,
    allowTeacherRegistration: false,
    branding: { primaryColor: "#4f46e5", logoUrl: "https://example.com/logo.png" },
  };

  it("accepts a valid settings payload", () => {
    expect(systemSettingsSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects malformed domains, colours and URLs", () => {
    expect(
      systemSettingsSchema.safeParse({ ...valid, allowedEmailDomains: ["not a domain"] })
        .success
    ).toBe(false);
    expect(
      systemSettingsSchema.safeParse({ ...valid, allowedEmailDomains: ["https://school.edu"] })
        .success
    ).toBe(false);
    expect(
      systemSettingsSchema.safeParse({
        ...valid,
        branding: { primaryColor: "red" },
      }).success
    ).toBe(false);
    expect(
      systemSettingsSchema.safeParse({
        ...valid,
        branding: { logoUrl: "javascript:alert(1)" },
      }).success
    ).toBe(false);
  });

  it("requires a non-empty school name", () => {
    expect(systemSettingsSchema.safeParse({ ...valid, schoolName: "" }).success).toBe(false);
  });
});
