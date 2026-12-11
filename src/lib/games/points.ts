/**
 * User.points awards for finished games (the profile/leaderboard points,
 * distinct from in-game scores).
 *
 * - Quiz Battle: placement points — 1st 50, 2nd 30, 3rd 15, everyone
 *   else who finished 5. Tied scores share the better placement's points
 *   (competition ranking: two players tied for 1st both get 50, the next
 *   player is 3rd).
 * - Board / RPS matches: winner 20, loser 5.
 */

export const QUIZ_PLACEMENT_POINTS = [50, 30, 15] as const;
export const QUIZ_FINISH_POINTS = 5;
export const MATCH_WINNER_POINTS = 20;
export const MATCH_LOSER_POINTS = 5;

export function quizPlacementPoints(
  scores: { userId: string; score: number }[]
): Record<string, number> {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const awards: Record<string, number> = {};
  for (const entry of sorted) {
    // Competition ranking: placement = 1 + number of strictly better scores.
    const better = sorted.filter((s) => s.score > entry.score).length;
    const placement = better + 1;
    awards[entry.userId] =
      placement <= QUIZ_PLACEMENT_POINTS.length
        ? QUIZ_PLACEMENT_POINTS[placement - 1]
        : QUIZ_FINISH_POINTS;
  }
  return awards;
}

export function matchPoints(
  winnerId: string,
  playerIds: string[]
): Record<string, number> {
  const awards: Record<string, number> = {};
  for (const id of playerIds) {
    awards[id] = id === winnerId ? MATCH_WINNER_POINTS : MATCH_LOSER_POINTS;
  }
  return awards;
}
