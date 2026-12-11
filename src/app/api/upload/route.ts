import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId, unauthorized } from "@/lib/api";
import { parseUploadFolder, uploadFile, validateUpload } from "@/lib/storage";

/**
 * POST /api/upload — upload one image/video file to Supabase Storage
 * (bucket "vbook-media"). Expects multipart/form-data with a `file` field
 * and an optional `folder` field restricted to exactly "posts", "avatars",
 * "covers" or "marketplace" (default "posts"). Returns { url, kind } on success, or
 * 503 with reason "storage-not-configured" when Supabase keys are missing.
 */
export async function POST(req: NextRequest) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file field provided" }, { status: 400 });
  }

  const folder = parseUploadFolder(form.get("folder"));
  if (folder === null) {
    return NextResponse.json(
      { error: "Invalid folder. Must be one of: posts, avatars, covers, marketplace." },
      { status: 400 },
    );
  }

  const validation = validateUpload(file);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.reason }, { status: 400 });
  }

  const result = await uploadFile(file, { folder: `${folder}/${viewerId}` });
  if (!result.ok) {
    const status = result.reason === "storage-not-configured" ? 503 : 500;
    return NextResponse.json({ error: result.reason }, { status });
  }
  return NextResponse.json({ url: result.url, kind: result.kind }, { status: 201 });
}
