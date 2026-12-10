import { z } from "zod";

/**
 * Phase 1 placeholder for Zod validation schemas.
 *
 * Other agents (auth, feed, friends, messaging, admin phases) extend this
 * file with real schemas. Keep every schema here so validation stays in one
 * place and server actions / API routes share the same rules.
 *
 * Helper: use `parseOrThrow(schema, input)` in server code so invalid input
 * fails fast with a readable Zod error instead of a silent bad write.
 */
export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  return schema.parse(input);
}

/** Example placeholder — replaced/extended by the auth phase. */
export const placeholderSchema = z.object({});

/**
 * TODO (auth phase): add registerSchema, loginSchema,
 * emailVerificationSchema, passwordResetSchema.
 * TODO (feed phase): add postSchema, commentSchema, reactionSchema.
 * TODO (friends phase): add friendRequestSchema.
 * TODO (messaging phase): add messageSchema.
 * TODO (admin phase): add reportReviewSchema, userStatusSchema.
 */
