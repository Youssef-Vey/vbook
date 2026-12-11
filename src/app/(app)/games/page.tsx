import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { GamesHub } from "@/components/games/games-hub";

/**
 * GET /games — Games hub: create a room (Quiz Battle with an Arabic /
 * French / English language choice, Tic-Tac-Toe, Connect 4, Rock Paper
 * Scissors), join by code, my active rooms, points leaderboard.
 * Invite links land here as /games?code=XXXXXX (prefills the join box).
 */
export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  const { code } = await searchParams;
  return <GamesHub initialCode={code} />;
}
