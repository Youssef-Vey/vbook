import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { RoomClient } from "@/components/games/room-client";

/**
 * GET /games/room/[id] — one game room (waiting room + game + result).
 * Invite links are /games/room/[id]?code=XXXXXX: a signed-in friend who
 * isn't a player yet sees a Join button. State syncs by polling.
 */
export default async function GameRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  const { id } = await params;
  const { code } = await searchParams;
  return <RoomClient roomId={id} inviteCode={code} />;
}
