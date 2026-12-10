import { describe, expect, it } from "vitest";
import {
  createCommentSchema,
  createPostSchema,
  reactionSchema,
} from "@/lib/validations/feed";

describe("createPostSchema", () => {
  it("accepts a valid post", () => {
    const result = createPostSchema.safeParse({ content: "Hello class!" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty post", () => {
    expect(createPostSchema.safeParse({ content: "" }).success).toBe(false);
    expect(createPostSchema.safeParse({ content: "   " }).success).toBe(false);
    expect(createPostSchema.safeParse({}).success).toBe(false);
  });

  it("rejects content over 5000 characters", () => {
    expect(createPostSchema.safeParse({ content: "x".repeat(5001) }).success).toBe(false);
    expect(createPostSchema.safeParse({ content: "x".repeat(5000) }).success).toBe(true);
  });

  it("rejects a bad linkUrl", () => {
    expect(
      createPostSchema.safeParse({ content: "hi", linkUrl: "not-a-url" }).success,
    ).toBe(false);
    expect(
      createPostSchema.safeParse({ content: "hi", linkUrl: "https://example.com" }).success,
    ).toBe(true);
  });

  it("accepts media items and rejects more than 10", () => {
    const media = Array.from({ length: 11 }, (_, i) => ({
      url: `https://example.com/${i}.jpg`,
      type: "IMAGE" as const,
    }));
    expect(createPostSchema.safeParse({ content: "hi", media }).success).toBe(false);
    expect(
      createPostSchema.safeParse({
        content: "hi",
        media: [{ url: "https://example.com/1.jpg", type: "IMAGE" }],
      }).success,
    ).toBe(true);
  });
});

describe("createCommentSchema", () => {
  it("rejects an empty comment and content over 2000 characters", () => {
    expect(createCommentSchema.safeParse({ content: "" }).success).toBe(false);
    expect(createCommentSchema.safeParse({ content: "x".repeat(2001) }).success).toBe(false);
    expect(createCommentSchema.safeParse({ content: "Nice!" }).success).toBe(true);
  });

  it("accepts a reply via parentId", () => {
    expect(
      createCommentSchema.safeParse({ content: "Agreed", parentId: "cm1234567890123456789012" })
        .success,
    ).toBe(true);
  });
});

describe("reactionSchema", () => {
  it("accepts every valid reaction type and an empty body", () => {
    for (const type of ["LIKE", "LOVE", "HAHA", "WOW", "SAD", "ANGRY"]) {
      expect(reactionSchema.safeParse({ type }).success).toBe(true);
    }
    expect(reactionSchema.safeParse({}).success).toBe(true);
  });

  it("rejects an invalid reaction type", () => {
    expect(reactionSchema.safeParse({ type: "DISLIKE" }).success).toBe(false);
    expect(reactionSchema.safeParse({ type: "like" }).success).toBe(false);
  });
});
