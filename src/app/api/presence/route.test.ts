import { describe, expect, it, vi, beforeEach } from "vitest";

// POST /api/presence stamps ONLY the signed-in user's lastSeenAt.
// Auth and the database are mocked; no live DB is touched.
vi.mock("@/lib/session", () => ({ getSessionUserId: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: {
    user: { update: vi.fn() },
  },
}));

import { getSessionUserId } from "@/lib/session";
import { db } from "@/lib/db";
import { POST } from "./route";

const OWNER_ID = "cm-owner-0000000000000001";

const mockSessionUserId = vi.mocked(getSessionUserId);
const mockUserUpdate = vi.mocked(db.user.update);

beforeEach(() => {
  vi.clearAllMocks();
  mockSessionUserId.mockResolvedValue(OWNER_ID);
  mockUserUpdate.mockResolvedValue({} as never);
});

describe("POST /api/presence", () => {
  it("returns 401 when logged out and never touches the DB", async () => {
    mockSessionUserId.mockResolvedValue(null);
    const res = await POST();
    expect(res.status).toBe(401);
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it("updates only the caller's lastSeenAt to roughly now", async () => {
    const before = Date.now();
    const res = await POST();
    const after = Date.now();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(mockUserUpdate).toHaveBeenCalledTimes(1);
    const args = mockUserUpdate.mock.calls[0][0] as {
      where: { id: string };
      data: { lastSeenAt: Date };
    };
    expect(args.where).toEqual({ id: OWNER_ID });
    expect(args.data.lastSeenAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(args.data.lastSeenAt.getTime()).toBeLessThanOrEqual(after);
  });

  it("still returns ok when the write fails (best-effort heartbeat)", async () => {
    mockUserUpdate.mockRejectedValue(new Error("db down"));
    const res = await POST();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });
});
