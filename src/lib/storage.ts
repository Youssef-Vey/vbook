import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * File upload helper (Supabase Storage bucket "vbook-media").
 *
 * If Supabase env is not configured, uploads fail closed with
 * { ok: false, reason: "storage-not-configured" } — no fake URLs are ever
 * invented. Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (see .env.example)
 * to enable uploads.
 */

export const STORAGE_BUCKET = "vbook-media";

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm"] as const;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export type UploadValidation =
  | { ok: true; kind: "image" | "video" }
  | { ok: false; reason: string };

export type UploadedFileLike = {
  name: string;
  type: string;
  size: number;
};

/**
 * Pure, testable validation: allowed types are images (jpg/png/webp/gif)
 * and videos (mp4/webm); max 10 MB for images, 50 MB for videos.
 */
export function validateUpload(file: UploadedFileLike): UploadValidation {
  const mime = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  const imageExts = ["jpg", "jpeg", "png", "webp", "gif"];
  const videoExts = ["mp4", "webm"];

  const isImage =
    (IMAGE_MIME_TYPES as readonly string[]).includes(mime) ||
    (mime === "" && imageExts.includes(ext));
  const isVideo =
    (VIDEO_MIME_TYPES as readonly string[]).includes(mime) ||
    (mime === "" && videoExts.includes(ext));

  if (!isImage && !isVideo) {
    return {
      ok: false,
      reason:
        "Unsupported file type. Only JPG, PNG, WebP, GIF images and MP4, WebM videos are allowed.",
    };
  }

  const kind = isImage ? ("image" as const) : ("video" as const);
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > max) {
    return {
      ok: false,
      reason: `File is too large. Max ${kind === "image" ? "10 MB" : "50 MB"} for ${kind}s.`,
    };
  }
  if (file.size <= 0) {
    return { ok: false, reason: "File is empty." };
  }
  return { ok: true, kind };
}

export function isStorageConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseServiceRoleKey);
}

export const UPLOAD_FOLDERS = ["posts", "avatars", "covers", "marketplace"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/**
 * Parse the optional `folder` form field of /api/upload.
 * Returns "posts" when the field is missing/empty, the folder when it is
 * exactly "posts", "avatars", "covers" or "marketplace", and null for
 * anything else so the caller can reject it — arbitrary storage paths
 * are never allowed.
 */
export function parseUploadFolder(value: unknown): UploadFolder | null {
  if (value === null || value === undefined || value === "") return "posts";
  if (typeof value !== "string") return null;
  const folder = value.trim();
  if (folder === "") return "posts";
  return (UPLOAD_FOLDERS as readonly string[]).includes(folder)
    ? (folder as UploadFolder)
    : null;
}

export type UploadResult =
  | { ok: true; url: string; path: string; kind: "image" | "video" }
  | { ok: false; reason: string };

/**
 * Upload a browser File to Supabase Storage and return its public URL.
 * Returns { ok: false, reason: "storage-not-configured" } when Supabase
 * env keys are missing.
 */
export async function uploadFile(
  file: File,
  opts: { folder?: string } = {},
): Promise<UploadResult> {
  const validation = validateUpload(file);
  if (!validation.ok) return validation;
  if (!isStorageConfigured()) {
    return { ok: false, reason: "storage-not-configured" };
  }

  const supabase = createClient(
    env.supabaseUrl as string,
    env.supabaseServiceRoleKey as string,
  );
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${opts.folder ?? "posts"}/${crypto.randomUUID()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, buffer, {
      contentType: file.type || undefined,
      upsert: false,
    });
  if (error) {
    return { ok: false, reason: `upload failed: ${error.message}` };
  }
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return { ok: true, url: data.publicUrl, path, kind: validation.kind };
}
