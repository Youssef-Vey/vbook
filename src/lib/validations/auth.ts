import { z } from "zod";

/** Username: 3–30 chars, letters / digits / underscore only. */
export const usernameSchema = z
  .string()
  .trim()
  .min(3, "username must be at least 3 characters")
  .max(30, "username must be at most 30 characters")
  .regex(
    /^[a-zA-Z0-9_]+$/,
    "username may only contain letters, numbers and underscores",
  );

/** Password: at least 8 chars, with at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(8, "password must be at least 8 characters")
  .regex(/[A-Za-z]/, "password must contain at least one letter")
  .regex(/[0-9]/, "password must contain at least one number");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("enter a valid email address");

/** Roles a user may self-select at registration (never ADMIN / SUPER_ADMIN). */
export const registerRoleSchema = z.enum(["STUDENT", "TEACHER", "STAFF"]);
export type RegisterRole = z.infer<typeof registerRoleSchema>;

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "full name must be at least 2 characters")
      .max(100, "full name must be at most 100 characters"),
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    // The branch the student studies (e.g. AAOC) — required at sign-up.
    // Class and school ID are NOT collected at registration any more.
    department: z
      .string()
      .trim()
      .min(1, "branch is required")
      .max(100, "branch must be at most 100 characters"),
    role: registerRoleSchema.optional().default("STUDENT"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "passwords do not match",
    path: ["confirmPassword"],
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const verifyCodeSchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "verification code must be 6 digits"),
});
export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;

export const resendCodeSchema = z.object({
  email: emailSchema,
});
export type ResendCodeInput = z.infer<typeof resendCodeSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    token: z.string().min(1, "reset token is required"),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "passwords do not match",
    path: ["confirmPassword"],
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

const optionalUrl = z
  .union([z.string().url("must be a valid URL"), z.literal("")])
  .optional();

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "name must be at least 2 characters")
    .max(100, "name must be at most 100 characters")
    .optional(),
  bio: z
    .string()
    .max(500, "bio must be at most 500 characters")
    .optional()
    .nullable(),
  className: z.string().trim().max(100).optional().nullable(),
  department: z.string().trim().max(100).optional().nullable(),
  schoolId: z.string().trim().max(50).optional().nullable(),
  avatarUrl: optionalUrl,
  coverUrl: optionalUrl,
  privacy: z.enum(["PUBLIC", "FRIENDS", "PRIVATE"]).optional(),
});
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "current password is required"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "new password must be different from the current password",
    path: ["newPassword"],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const privacySchema = z.object({
  privacy: z.enum(["PUBLIC", "FRIENDS", "PRIVATE"]),
});
export type PrivacyInput = z.infer<typeof privacySchema>;
