import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";

/**
 * DELETE /api/blocks/[id] — unblock. `[id]` is the Block row id; a user id
 * of the blocked user is also accepted for convenience.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const result = await db.block.deleteMany({
    where: {
      blockerId: userId,
      OR: [{ id }, { blockedId: id }],
    },
  });
  if (result.count === 0) {
    return NextResponse.json({ error: "Block not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
