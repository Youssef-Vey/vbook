import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sharePostSchema } from "@/lib/validations/feed";
import { canViewPost, getSessionUserId, postInclude, serializePosts, unauthorized } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/posts/[id]/share — share a post to your own feed.
 * The schema has no sharedPostId column, so the share is a new post whose
 * content quotes the original and whose linkUrl points at /posts/[id].
 */
export async function POST(req: NextRequest, { params }: Params) {
  const viewerId = await getSessionUserId();
  if (!viewerId) return unauthorized();
  const { id } = await params;

  const original = await db.post.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true, username: true, privacy: true } },
      group: { select: { privacy: true } },
    },
  });
  if (!original) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (!(await canViewPost(viewerId, original))) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = sharePostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const authorLabel = original.author.name ?? `@${original.author.username}`;
  const sharedContent = [
    parsed.data.content,
    `Shared ${authorLabel}'s post: ${original.content.slice(0, 500)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const post = await db.post.create({
    data: {
      authorId: viewerId,
      content: sharedContent,
      linkUrl: `/posts/${original.id}`,
      groupId: null,
    },
    include: postInclude,
  });

  return NextResponse.json(
    { post: (await serializePosts([post], viewerId))[0] },
    { status: 201 },
  );
}
