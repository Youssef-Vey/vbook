import { z } from "zod";
import { createPostSchema } from "@/lib/validations/feed";

export const groupPrivacySchema = z.enum(["PUBLIC", "PRIVATE"]);

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "group name is required")
    .max(100, "group name must be at most 100 characters"),
  description: z
    .string()
    .trim()
    .max(2000, "description must be at most 2000 characters")
    .optional()
    .nullable(),
  privacy: groupPrivacySchema.default("PUBLIC"),
  coverUrl: z.string().url("cover must be a valid URL").optional().nullable(),
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const updateGroupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "group name is required")
      .max(100, "group name must be at most 100 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, "description must be at most 2000 characters")
      .optional()
      .nullable(),
    privacy: groupPrivacySchema.optional(),
    coverUrl: z.string().url("cover must be a valid URL").optional().nullable(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.description !== undefined ||
      v.privacy !== undefined ||
      v.coverUrl !== undefined,
    { message: "nothing to update" },
  );
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

/** A post created inside a group: same rules as createPost, groupId required. */
export const groupPostSchema = createPostSchema.extend({
  groupId: z.string().cuid("groupId must be a valid group id"),
});
export type GroupPostInput = z.infer<typeof groupPostSchema>;

export const groupMemberRoleSchema = z.object({
  role: z.enum(["MEMBER", "ADMIN"]),
});
export type GroupMemberRoleInput = z.infer<typeof groupMemberRoleSchema>;
