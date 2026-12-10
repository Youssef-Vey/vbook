import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reportSchema } from "@/lib/validations/feed";
import { canViewPost, getSessionUserId, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/** POST /api/posts/[id]/report — report a post for moderation review. */
export async function POST(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const post = await db.post.findUnique({
    where: { id },
    include: {
      author: { select: { privacy: true } },
      group: { select: { privacy: true } },
    },
  });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (!(await canViewPost(viewerId, post))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const report = await db.report.create({
    data: {
      reporterId: viewerId,
      targetType: "POST",
      targetId: id,
      postId: id,
      reason: parsed.data.reason,
    },
  });
  return NextResponse.json({ report: { id: report.id, status: report.status } }, { status: 201 });
}
