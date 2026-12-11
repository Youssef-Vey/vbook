"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { MatchScore } from "./board-games";
import type {
  PublicGamePlayer,
  RpsPick,
  RpsPublicState,
} from "@/lib/games/types";

const PICKS: { pick: RpsPick; emoji: string; label: string }[] = [
  { pick: "rock", emoji: "✊", label: "Rock" },
  { pick: "paper", emoji: "✋", label: "Paper" },
  { pick: "scissors", emoji: "✌️", label: "Scissors" },
];

function pickEmoji(pick: RpsPick | null): string {
  return PICKS.find((p) => p.pick === pick)?.emoji ?? "❓";
}

export function RpsGame({
  state,
  players,
  meId,
  serverNow,
  busy,
  onPick,
}: {
  state: RpsPublicState;
  players: PublicGamePlayer[];
  meId: string;
  serverNow: number;
  busy: boolean;
  onPick: (pick: RpsPick) => void;
}) {
  const opponent = players.find((p) => p.userId !== meId);
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.pickDeadlineAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [state.pickDeadlineAt]);
  const secondsLeft =
    state.pickDeadlineAt === null
      ? null
      : Math.max(0, Math.ceil((state.pickDeadlineAt - (now + offset)) / 1000));

  const last = state.lastRound;
  const lastMine = last ? last.picks[meId] : null;
  const lastTheirs = last && opponent ? last.picks[opponent.userId] : null;

  return (
    <div className="space-y-4">
      <MatchScore
        players={players}
        wins={state.wins}
        meId={meId}
        round={state.round}
        targetLabel="Best of 5"
      />

      {last && !state.matchWinnerId && (
        <div className="rounded-lg border bg-muted/40 px-3 py-2 text-center text-sm">
          <p className="text-2xl">
            {pickEmoji(lastMine)} vs {pickEmoji(lastTheirs)}
          </p>
          <p className="font-medium">
            {last.winnerId === null
              ? `Round ${last.round}: draw — replay!`
              : last.winnerId === meId
                ? `Round ${last.round}: you win! 🎉`
                : `Round ${last.round}: ${opponent?.name ?? opponent?.username} wins.`}
            {last.timedOut ? " (timeout)" : ""}
          </p>
        </div>
      )}

      {!state.matchWinnerId && (
        <>
          <p className="text-center font-medium">
            {state.myPick
              ? state.opponentPicked
                ? "Revealing…"
                : `You picked ${pickEmoji(state.myPick)} — waiting for ${opponent?.name ?? opponent?.username}…`
              : state.opponentPicked
                ? `${opponent?.name ?? opponent?.username} has picked — your turn!`
                : "Pick one — in secret!"}
          </p>
          {secondsLeft !== null && (
            <p className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums text-destructive">
              <Clock className="h-4 w-4" /> {secondsLeft}s to pick or lose the
              round
            </p>
          )}
          <div className="mx-auto grid w-full max-w-sm grid-cols-3 gap-2">
            {PICKS.map(({ pick, emoji, label }) => (
              <button
                key={pick}
                type="button"
                disabled={busy || state.myPick !== null}
                onClick={() => onPick(pick)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-4 transition-colors",
                  state.myPick === pick
                    ? "border-primary bg-primary/10"
                    : "hover:bg-accent disabled:opacity-60"
                )}
              >
                <span className="text-4xl">{emoji}</span>
                <span className="text-sm font-medium">{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
