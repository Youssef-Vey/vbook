import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  db: {
    auditLog: { create: vi.fn() },
  },
}));

import { db } from "@/lib/db";
import { AUDIT_ACTIONS, writeAudit } from "@/lib/audit";

const mockCreate = vi.mocked(db.auditLog.create);

describe("writeAudit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreate.mockResolvedValue({ id: "log-1" } as never);
  });

  it("writes the actor, action, target and details to db.auditLog", async () => {
    await writeAudit({
      actorId: "admin-1",
      action: AUDIT_ACTIONS.USER_BANNED,
      targetType: "USER",
      targetId: "user-9",
      details: { reason: "spam", previousStatus: "ACTIVE" },
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        actorId: "admin-1",
        action: "USER_BANNED",
        targetType: "USER",
        targetId: "user-9",
        details: { reason: "spam", previousStatus: "ACTIVE" },
      },
    });
  });

  it("nulls actor/target when omitted (system actions)", async () => {
    await writeAudit({ action: AUDIT_ACTIONS.SETTINGS_VIEWED });

    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        actorId: null,
        action: "SETTINGS_VIEWED",
        targetType: null,
        targetId: null,
        details: undefined,
      },
    });
  });
});

describe("AUDIT_ACTIONS", () => {
  it("covers every admin mutation type used by the admin routes", () => {
    for (const action of [
      "USER_APPROVED",
      "USER_REJECTED",
      "USER_SUSPENDED",
      "USER_BANNED",
      "USER_RESTORED",
      "USER_ROLE_CHANGED",
      "USER_SOFT_DELETED",
      "USER_HARD_DELETED",
      "REPORT_RESOLVED",
      "REPORT_DISMISSED",
      "REPORT_REVIEWED",
      "CONTENT_REMOVED",
    ] as const) {
      expect(AUDIT_ACTIONS[action]).toBe(action);
    }
  });
});
