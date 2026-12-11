"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { MatchScore } from "./board-games";
import type {
  PublicGamePlayer,
  RpsPick,
  RpsPublicState,
} from "@/lib/games/types";

const PICKS: { pick: RpsPick; emoji: string; labelKey: TranslationKey }[] = [
  { pick: "rock", emoji: "✊", labelKey: "games.rock" },
  { pick: "paper", emoji: "✋", labelKey: "games.paper" },
  { pick: "scissors", emoji: "✌️", labelKey: "games.scissors" },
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
  const { t } = useLocale();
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
        targetLabel={t("games.rpsTarget")}
      />

      {last && !state.matchWinnerId && (
        <div className="rounded-lg border bg-muted/40 px-3 py-2 text-center text-sm">
          <p className="text-2xl">
            {pickEmoji(lastMine)} {t("games.versus")} {pickEmoji(lastTheirs)}
          </p>
          <p className="font-medium">
            {last.winnerId === null
              ? t("games.rpsRoundDraw", { round: last.round })
              : last.winnerId === meId
                ? t("games.rpsRoundYouWin", { round: last.round })
                : t("games.rpsRoundNameWins", {
                    round: last.round,
                    name: opponent?.name ?? opponent?.username ?? "",
                  })}
            {last.timedOut ? t("games.timeoutSuffix") : ""}
          </p>
        </div>
      )}

      {!state.matchWinnerId && (
        <>
          <p className="text-center font-medium">
            {state.myPick
              ? state.opponentPicked
                ? t("games.revealing")
                : t("games.youPickedWaiting", {
                    emoji: pickEmoji(state.myPick),
                    name: opponent?.name ?? opponent?.username ?? "",
                  })
              : state.opponentPicked
                ? t("games.namePickedYourTurn", {
                    name: opponent?.name ?? opponent?.username ?? "",
                  })
                : t("games.pickSecret")}
          </p>
          {secondsLeft !== null && (
            <p className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums text-destructive">
              <Clock className="h-4 w-4" />{" "}
              {t("games.pickCountdown", { seconds: secondsLeft })}
            </p>
          )}
          <div className="mx-auto grid w-full max-w-sm grid-cols-3 gap-2">
            {PICKS.map(({ pick, emoji, labelKey }) => (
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
                <span className="text-sm font-medium">{t(labelKey)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
