import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionMock = vi.hoisted(() => ({
  userId: null as string | null,
}));
const serviceMock = vi.hoisted(() => ({
  createRoom: vi.fn(),
  moveRoom: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionUserId: vi.fn(async () => sessionMock.userId),
}));
vi.mock("@/lib/games/service", () => serviceMock);

import { POST as createRoomRoute } from "./route";
import { POST as moveRoute } from "./[id]/move/route";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/games/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sessionMock.userId = null;
  serviceMock.createRoom.mockReset();
  serviceMock.moveRoom.mockReset();
});

describe("games API auth", () => {
  it("rejects creating a room when signed out", async () => {
    const res = await createRoomRoute(jsonRequest({ game: "QUIZ", language: "ar" }));
    expect(res.status).toBe(401);
    expect(serviceMock.createRoom).not.toHaveBeenCalled();
  });

  it("rejects moves when signed out", async () => {
    const res = await moveRoute(jsonRequest({ type: "place", index: 0 }), {
      params: Promise.resolve({ id: "room-1" }),
    });
    expect(res.status).toBe(401);
    expect(serviceMock.moveRoom).not.toHaveBeenCalled();
  });

  it("passes the quiz language through for a signed-in host", async () => {
    sessionMock.userId = "user-1";
    serviceMock.createRoom.mockResolvedValue({ id: "room-1" });
    const res = await createRoomRoute(jsonRequest({ game: "QUIZ", language: "ar" }));
    expect(res.status).toBe(201);
    expect(serviceMock.createRoom).toHaveBeenCalledWith("user-1", "QUIZ", "ar");
  });
});
