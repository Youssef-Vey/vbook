import { describe, expect, it, vi, beforeEach } from "vitest";

// src/lib/auth.ts is owned by the auth phase and does not exist yet — mock
// it so importing src/lib/admin.ts works. The mocked `auth` is never called
// by these tests: requireAdmin / assertCanAssignRole are pure functions of
// the session object passed in (RBAC tested with mocked sessions, no DB).
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

vi.mock("@/lib/db", () => {
  // getAdminStats builds its $transaction array eagerly, so every delegate
  // method it calls must exist (the calls return undefined; $transaction
  // itself is mocked per-test, so the values never matter).
  const delegate = () => ({
    count: vi.fn(),
    groupBy: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  });
  return {
    db: {
      $transaction: vi.fn(),
      user: delegate(),
      post: delegate(),
      comment: delegate(),
      message: delegate(),
      reaction: delegate(),
      group: delegate(),
      report: delegate(),
    },
  };
});

import { db } from "@/lib/db";
import {
  AdminForbiddenError,
  assertCanAssignRole,
  getAdminStats,
  parsePagination,
  requireAdmin,
  requireScope,
  requireSuperAdmin,
} from "@/lib/admin";

const mockTransaction = vi.mocked(db.$transaction);

describe("requireAdmin", () => {
  it("allows ADMIN and SUPER_ADMIN", () => {
    expect(requireAdmin({ user: { id: "a1", role: "ADMIN" } })).toEqual({
      userId: "a1",
      role: "ADMIN",
    });
    expect(requireAdmin({ user: { id: "a2", role: "SUPER_ADMIN" } })).toEqual({
      userId: "a2",
      role: "SUPER_ADMIN",
    });
  });

  it("rejects STUDENT, TEACHER and STAFF with 403 forbidden", () => {
    for (const role of ["STUDENT", "TEACHER", "STAFF"]) {
      try {
        requireAdmin({ user: { id: "u1", role } });
        expect.unreachable(`role ${role} should have been rejected`);
      } catch (error) {
        expect(error).toBeInstanceOf(AdminForbiddenError);
        expect((error as AdminForbiddenError).status).toBe(403);
        expect((error as AdminForbiddenError).reason).toBe("forbidden");
      }
    }
  });

  it("rejects a missing session / missing user id as unauthenticated (401)", () => {
    for (const session of [null, undefined, {}, { user: null }, { user: {} }]) {
      try {
        requireAdmin(session as never);
        expect.unreachable("missing session should have been rejected");
      } catch (error) {
        expect(error).toBeInstanceOf(AdminForbiddenError);
        expect((error as AdminForbiddenError).reason).toBe("unauthenticated");
      }
    }
  });
});

describe("requireSuperAdmin", () => {
  it("allows SUPER_ADMIN but rejects ADMIN", () => {
    expect(
      requireSuperAdmin({ user: { id: "s1", role: "SUPER_ADMIN" } })
    ).toEqual({ userId: "s1", role: "SUPER_ADMIN" });
    expect(() =>
      requireSuperAdmin({ user: { id: "a1", role: "ADMIN" } })
    ).toThrow(AdminForbiddenError);
  });
});

describe("requireScope (granular admin permissions)", () => {
  it("allows an ADMIN who holds the scope", () => {
    expect(
      requireScope(
        { userId: "a1", role: "ADMIN", scopes: ["users.approve"] },
        "users.approve"
      )
    ).toEqual({
      userId: "a1",
      role: "ADMIN",
      scopes: ["users.approve"],
    });
  });

  it("rejects an ADMIN who does not hold the scope", () => {
    expect(() =>
      requireScope(
        { userId: "a1", role: "ADMIN", scopes: ["users.view"] },
        "users.approve"
      )
    ).toThrow(AdminForbiddenError);
  });

  it("rejects a plain ADMIN with no scopes at all", () => {
    expect(() =>
      requireScope({ userId: "a1", role: "ADMIN", scopes: [] }, "users.view")
    ).toThrow(AdminForbiddenError);
  });

  it("SUPER_ADMIN passes every scope with an empty stored list", () => {
    const checked = requireScope(
      { userId: "s1", role: "SUPER_ADMIN", scopes: [] },
      "settings.manage"
    );
    expect(checked.userId).toBe("s1");
    expect(checked.scopes).toHaveLength(7);
  });
});

describe("assertCanAssignRole (SUPER_ADMIN-only elevation)", () => {
  it("forbids an ADMIN from granting the ADMIN role", () => {
    expect(() => assertCanAssignRole("ADMIN", "ADMIN")).toThrow(
      AdminForbiddenError
    );
    expect(() => assertCanAssignRole("ADMIN", "SUPER_ADMIN")).toThrow(
      AdminForbiddenError
    );
  });

  it("allows a SUPER_ADMIN to grant ADMIN / SUPER_ADMIN", () => {
    expect(() => assertCanAssignRole("SUPER_ADMIN", "ADMIN")).not.toThrow();
    expect(() => assertCanAssignRole("SUPER_ADMIN", "SUPER_ADMIN")).not.toThrow();
  });

  it("allows an ADMIN to grant ordinary roles", () => {
    for (const role of ["TEACHER", "STUDENT", "STAFF"] as const) {
      expect(() => assertCanAssignRole("ADMIN", role)).not.toThrow();
    }
  });
});

describe("parsePagination", () => {
  it("defaults to page 1, size 20", () => {
    expect(parsePagination(new URLSearchParams())).toEqual({
      page: 1,
      pageSize: 20,
      skip: 0,
    });
  });

  it("clamps pageSize to 100 and page to >= 1", () => {
    expect(
      parsePagination(new URLSearchParams("page=0&pageSize=500"))
    ).toEqual({ page: 1, pageSize: 100, skip: 0 });
    expect(
      parsePagination(new URLSearchParams("page=3&pageSize=10"))
    ).toEqual({ page: 3, pageSize: 10, skip: 20 });
  });
});

describe("getAdminStats (mocked DB — no live database)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps raw counts into the dashboard shape", async () => {
    mockTransaction.mockResolvedValue([
      10, // totalUsers
      7, // verified
      2, // pending
      6, // active
      1, // suspended
      1, // banned
      [
        { role: "STUDENT", _count: { _all: 7 } },
        { role: "ADMIN", _count: { _all: 1 } },
      ], // usersByRole
      [
        { status: "ACTIVE", _count: { _all: 6 } },
        { status: "PENDING", _count: { _all: 2 } },
      ], // usersByStatus
      3, // signedUpLast7Days
      42, // totalPosts
      15, // totalComments
      8, // totalMessages
      30, // totalReactions
      4, // totalGroups
      5, // pendingReports
      9, // totalReports
      [
        { status: "PENDING", _count: { _all: 5 } },
        { status: "RESOLVED", _count: { _all: 4 } },
      ], // reportsByStatus
      [{ targetType: "POST", _count: { _all: 9 } }], // reportsByTarget
    ]);

    const stats = await getAdminStats();

    expect(stats.users).toEqual({
      total: 10,
      verified: 7,
      pending: 2,
      active: 6,
      suspended: 1,
      banned: 1,
      byRole: { STUDENT: 7, ADMIN: 1 },
      byStatus: { ACTIVE: 6, PENDING: 2 },
      signedUpLast7Days: 3,
    });
    expect(stats.content).toEqual({
      totalPosts: 42,
      totalComments: 15,
      totalMessages: 8,
      totalReactions: 30,
      totalGroups: 4,
    });
    expect(stats.moderation).toEqual({
      pendingReports: 5,
      totalReports: 9,
      reportsByStatus: { PENDING: 5, RESOLVED: 4 },
      reportsByTarget: { POST: 9 },
    });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
  });
});
