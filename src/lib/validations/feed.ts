import { z } from "zod";

/** Reaction types mirror the Prisma ReactionType enum. */
export const reactionTypeSchema = z.enum([
  "LIKE",
  "LOVE",
  "HAHA",
  "WOW",
  "SAD",
  "ANGRY",
]);
export type ReactionTypeInput = z.infer<typeof reactionTypeSchema>;

export const mediaItemSchema = z.object({
  url: z.string().url("media url must be a valid URL"),
  type: z.enum(["IMAGE", "VIDEO"]),
});

export const createPostSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "post content is required")
    .max(5000, "post content must be at most 5000 characters"),
  linkUrl: z.string().url("link must be a valid URL").optional().nullable(),
  groupId: z.string().cuid().optional().nullable(),
  media: z.array(mediaItemSchema).max(10, "at most 10 media items").optional(),
  isAnnouncement: z.boolean().optional(),
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

export const editPostSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "post content is required")
      .max(5000, "post content must be at most 5000 characters")
      .optional(),
    linkUrl: z.string().url("link must be a valid URL").optional().nullable(),
  })
  .refine((v) => v.content !== undefined || v.linkUrl !== undefined, {
    message: "nothing to update",
  });
export type EditPostInput = z.infer<typeof editPostSchema>;

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "comment content is required")
    .max(2000, "comment content must be at most 2000 characters"),
  parentId: z.string().cuid().optional().nullable(),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const editCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "comment content is required")
    .max(2000, "comment content must be at most 2000 characters"),
});

export const reactionSchema = z.object({
  /** Omit `type` to toggle a plain LIKE; pass a type to set/change it. */
  type: reactionTypeSchema.optional(),
});
export type ReactionInput = z.infer<typeof reactionSchema>;

export const reportSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "a reason is required")
    .max(1000, "reason must be at most 1000 characters"),
});
export type ReportInput = z.infer<typeof reportSchema>;

export const sharePostSchema = z.object({
  content: z
    .string()
    .trim()
    .max(5000, "share text must be at most 5000 characters")
    .optional(),
});
export type SharePostInput = z.infer<typeof sharePostSchema>;
