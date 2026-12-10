import { z } from "zod";

/**
 * Messaging validation schemas (Zod v4).
 *
 * A message needs either text content (1–5000 chars) or an image URL
 * (attachments are uploaded through the feed agent's storage helper and
 * referenced here by URL — there is no messaging upload endpoint).
 * Sending targets either an existing conversation or a recipient user.
 */

export const sendMessageSchema = z
  .object({
    conversationId: z.string().min(1).optional(),
    recipientId: z.string().min(1).optional(),
    content: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(5000, "Message is too long (max 5000 characters)")
      .optional(),
    imageUrl: z.string().url("imageUrl must be a valid URL").optional(),
  })
  .refine((v) => v.conversationId || v.recipientId, {
    message: "Provide conversationId or recipientId",
  })
  .refine((v) => !(v.conversationId && v.recipientId), {
    message: "Provide only one of conversationId or recipientId",
  })
  .refine((v) => v.content !== undefined || v.imageUrl !== undefined, {
    message: "A message needs text content or an imageUrl",
  });

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const createConversationSchema = z.object({
  recipientId: z.string().min(1, "recipientId is required"),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;

/** Body for PATCH /api/messages/[id] — marks one message as read. */
export const markMessageReadSchema = z.object({});

export type MarkMessageReadInput = z.infer<typeof markMessageReadSchema>;

/** Reason for reporting a message (POST /api/messages/[id]/report). */
export const reportMessageSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "A reason is required")
    .max(1000, "Reason is too long (max 1000 characters)"),
});

export type ReportMessageInput = z.infer<typeof reportMessageSchema>;

/** Block a user (POST /api/blocks). */
export const blockUserSchema = z.object({
  userId: z.string().min(1, "userId is required"),
});

export type BlockUserInput = z.infer<typeof blockUserSchema>;

/** Shared cursor pagination for list endpoints (parsed from query params). */
export const paginationSchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
