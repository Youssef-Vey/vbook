import { describe, expect, it, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

// POST /api/posts as a brand-new ACTIVE student (the Diana case):
// registration + admin approval leave the account ACTIVE, and posting a
// plain text post from the home feed must succeed (201) and return the
// serialized post. Both auth() and the database are mocked; no live DB.
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: {
    post: { create: vi.fn() },
    reaction: { findMany: vi.fn() },
    savedPost: { findMany: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { POST } from "./route";

const mockAuth = vi.mocked(auth);
const mockCreate = vi.mocked(db.post.create);
const mockReactions = vi.mocked(db.reaction.findMany);
const mockSaves = vi.mocked(db.savedPost.findMany);

const DIANA_ID = "cm-diana-00000000000000001";

function dianaSession() {
  mockAuth.mockResolvedValue({
    user: {
      id: DIANA_ID,
      username: "burnwood47",
      name: "Diana Burnwood",
      role: "STUDENT",
      status: "ACTIVE",
    },
  } as never);
}

function fakeCreatedPost() {
  return {
    id: "cm-post-00000000000000001",
    content: "Hello VeeBook, first post!",
    linkUrl: null,
    groupId: null,
    isAnnouncement: false,
    createdAt: new Date("2026-12-10T22:00:00.000Z"),
    updatedAt: new Date("2026-12-10T22:00:00.000Z"),
    author: {
      id: DIANA_ID,
      name: "Diana Burnwood",
      username: "burnwood47",
      avatarUrl: null,
      className: null,
      role: "STUDENT",
    },
    group: null,
    media: [],
    _count: { reactions: 0, comments: 0 },
  } as never;
}

function postRequest(body: unknown) {
  return new Request("http://localhost/api/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockReactions.mockResolvedValue([]);
  mockSaves.mockResolvedValue([]);
});

describe("POST /api/posts", () => {
  it("a fresh ACTIVE student can create a text post (201)", async () => {
    dianaSession();
    mockCreate.mockResolvedValue(fakeCreatedPost());

    const res = await POST(postRequest({ content: "Hello VeeBook, first post!" }));

    expect(res.status).toBe(201);
    const data = (await res.json()) as {
      post: { content: string; author: { id: string }; myReaction: unknown; isSaved: boolean };
    };
    expect(data.post.content).toBe("Hello VeeBook, first post!");
    expect(data.post.author.id).toBe(DIANA_ID);
    expect(data.post.myReaction).toBeNull();
    expect(data.post.isSaved).toBe(false);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          authorId: DIANA_ID,
          content: "Hello VeeBook, first post!",
        }),
      }),
    );
  });

  it("returns 401 without a session", async () => {
    mockAuth.mockResolvedValue(null as never);

    const res = await POST(postRequest({ content: "Hello" }));

    expect(res.status).toBe(401);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("returns 400 for an empty post", async () => {
    dianaSession();

    const res = await POST(postRequest({ content: "   " }));

    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
