import { describe, expect, it } from "vitest";
import {
  ADMIN_SCOPES,
  allAdminScopes,
  hasScope,
  isAdminScope,
  normalizeAdminScopes,
} from "@/lib/admin-scopes";

describe("isAdminScope", () => {
  it("accepts only the known scope names", () => {
    for (const scope of ADMIN_SCOPES) expect(isAdminScope(scope)).toBe(true);
    expect(isAdminScope("users.roles")).toBe(false);
    expect(isAdminScope("admin")).toBe(false);
    expect(isAdminScope(undefined)).toBe(false);
  });
});

describe("normalizeAdminScopes", () => {
  it("keeps known scopes in canonical order, de-duplicated", () => {
    expect(
      normalizeAdminScopes(["audit.view", "users.view", "users.view"])
    ).toEqual(["users.view", "audit.view"]);
  });

  it("drops unknown values and non-arrays", () => {
    expect(normalizeAdminScopes(["users.view", "users.roles", 42, null])).toEqual([
      "users.view",
    ]);
    expect(normalizeAdminScopes("users.view")).toEqual([]);
    expect(normalizeAdminScopes(undefined)).toEqual([]);
  });
});

describe("hasScope", () => {
  it("SUPER_ADMIN holds every scope even with an empty stored list", () => {
    for (const scope of ADMIN_SCOPES) {
      expect(hasScope("SUPER_ADMIN", [], scope)).toBe(true);
    }
    expect(allAdminScopes()).toEqual([...ADMIN_SCOPES]);
  });

  it("a plain ADMIN holds only the scopes granted to them", () => {
    expect(hasScope("ADMIN", ["users.view"], "users.view")).toBe(true);
    expect(hasScope("ADMIN", ["users.view"], "users.approve")).toBe(false);
    expect(hasScope("ADMIN", [], "users.view")).toBe(false);
  });

  it("non-admin roles hold no scope", () => {
    for (const role of ["STUDENT", "TEACHER", "STAFF", null, undefined]) {
      expect(hasScope(role, ["users.view"], "users.view")).toBe(false);
    }
  });
});
