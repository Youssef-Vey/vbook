"use client";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";
import type {
  ConnectFourPublicState,
  PublicGamePlayer,
  TicTacToePublicState,
} from "@/lib/games/types";

function playerName(players: PublicGamePlayer[], userId: string | null): string {
  const player = players.find((p) => p.userId === userId);
  return player ? (player.name ?? player.username) : "…";
}

/** "You vs Opponent — round wins" strip shared by the 1v1 games. */
export function MatchScore({
  players,
  wins,
  meId,
  round,
  targetLabel,
}: {
  players: PublicGamePlayer[];
  wins: Record<string, number>;
  meId: string;
  round: number;
  targetLabel: string;
}) {
  const { t } = useLocale();
  const [a, b] = players;
  if (!a || !b) return null;
  return (
    <div className="flex items-center justify-center gap-3 text-center">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {a.name ?? a.username}
          {a.userId === meId ? t("games.youSuffix") : ""}
        </p>
        <p className="text-2xl font-bold tabular-nums">{wins[a.userId] ?? 0}</p>
      </div>
      <div className="shrink-0 text-xs text-muted-foreground">
        <p className="font-semibold">{t("games.round", { round })}</p>
        <p>{targetLabel}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {b.name ?? b.username}
          {b.userId === meId ? t("games.youSuffix") : ""}
        </p>
        <p className="text-2xl font-bold tabular-nums">{wins[b.userId] ?? 0}</p>
      </div>
    </div>
  );
}

export function TurnBanner({
  state,
  players,
  meId,
  busy,
  onNextRound,
}: {
  state: TicTacToePublicState | ConnectFourPublicState;
  players: PublicGamePlayer[];
  meId: string;
  busy: boolean;
  onNextRound: () => void;
}) {
  const { t } = useLocale();
  if (state.matchWinnerId) return null;
  if (state.roundWinnerId === "draw") {
    return (
      <div className="space-y-2 text-center">
        <p className="font-semibold">{t("games.draw")}</p>
        <Button onClick={onNextRound} disabled={busy}>
          {t("games.nextRound")}
        </Button>
      </div>
    );
  }
  if (state.roundWinnerId) {
    const iWon = state.roundWinnerId === meId;
    return (
      <div className="space-y-2 text-center">
        <p className="font-semibold">
          {iWon
            ? t("games.youWinRound")
            : t("games.nameWinsRound", {
                name: playerName(players, state.roundWinnerId),
              })}
        </p>
        <Button onClick={onNextRound} disabled={busy}>
          {t("games.nextRound")}
        </Button>
      </div>
    );
  }
  return (
    <p className="text-center font-medium">
      {state.turnUserId === meId
        ? t("games.yourTurn")
        : t("games.waitingForName", {
            name: playerName(players, state.turnUserId),
          })}
    </p>
  );
}

export function TicTacToeBoard({
  state,
  players,
  meId,
  busy,
  onPlace,
  onNextRound,
}: {
  state: TicTacToePublicState;
  players: PublicGamePlayer[];
  meId: string;
  busy: boolean;
  onPlace: (index: number) => void;
  onNextRound: () => void;
}) {
  const { t } = useLocale();
  const myTurn = state.turnUserId === meId && state.roundWinnerId === null;
  const mySeat = players.find((p) => p.userId === meId)?.seat;
  return (
    <div className="space-y-4">
      <MatchScore
        players={players}
        wins={state.wins}
        meId={meId}
        round={state.round}
        targetLabel={t("games.tttTarget")}
      />
      <p className="text-center text-sm text-muted-foreground">
        {t("games.youAre")}{" "}
        <span className="font-bold text-foreground">
          {mySeat === 0 ? "X" : "O"}
        </span>
      </p>
      <div dir="ltr" className="mx-auto grid w-full max-w-xs grid-cols-3 gap-2">
        {state.board.map((cell, index) => (
          <button
            key={index}
            type="button"
            aria-label={
              cell !== null
                ? t("games.cellWithMark", {
                    number: index + 1,
                    mark: cell === 0 ? "X" : "O",
                  })
                : t("games.cell", { number: index + 1 })
            }
            disabled={busy || !myTurn || cell !== null}
            onClick={() => onPlace(index)}
            className={cn(
              "flex aspect-square items-center justify-center rounded-lg border text-4xl font-bold transition-colors",
              cell === null && myTurn && "hover:bg-accent",
              cell === 0 && "text-primary",
              cell === 1 && "text-destructive",
              state.winningLine?.includes(index) &&
                "border-green-600 bg-green-600/15"
            )}
          >
            {cell === 0 ? "X" : cell === 1 ? "O" : ""}
          </button>
        ))}
      </div>
      <TurnBanner
        state={state}
        players={players}
        meId={meId}
        busy={busy}
        onNextRound={onNextRound}
      />
    </div>
  );
}

export function ConnectFourBoard({
  state,
  players,
  meId,
  busy,
  onDrop,
  onNextRound,
}: {
  state: ConnectFourPublicState;
  players: PublicGamePlayer[];
  meId: string;
  busy: boolean;
  onDrop: (column: number) => void;
  onNextRound: () => void;
}) {
  const { t } = useLocale();
  const myTurn = state.turnUserId === meId && state.roundWinnerId === null;
  const mySeat = players.find((p) => p.userId === meId)?.seat;
  return (
    <div className="space-y-4">
      <MatchScore
        players={players}
        wins={state.wins}
        meId={meId}
        round={state.round}
        targetLabel={t("games.c4Target")}
      />
      <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        {t("games.yourDiscs")}
        <span
          className={cn(
            "inline-block h-4 w-4 rounded-full",
            mySeat === 0 ? "bg-red-500" : "bg-yellow-400"
          )}
        />
        {mySeat === 0 ? t("games.red") : t("games.yellow")} ·{" "}
        {t("games.tapColumn")}
      </p>
      <div
        dir="ltr"
        className="mx-auto w-full max-w-sm rounded-xl bg-blue-700/90 p-2 dark:bg-blue-900"
      >
        <div className="grid grid-cols-7 gap-1.5">
          {state.board.map((cell, index) => {
            const column = index % 7;
            return (
              <button
                key={index}
                type="button"
                aria-label={t("games.dropInColumn", { number: column + 1 })}
                disabled={busy || !myTurn}
                onClick={() => onDrop(column)}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-full transition-transform",
                  cell === null && "bg-background/90",
                  cell === null && myTurn && "hover:scale-95",
                  cell === 0 && "bg-red-500",
                  cell === 1 && "bg-yellow-400",
                  state.winningCells?.includes(index) &&
                    "ring-4 ring-green-400"
                )}
              />
            );
          })}
        </div>
      </div>
      <TurnBanner
        state={state}
        players={players}
        meId={meId}
        busy={busy}
        onNextRound={onNextRound}
      />
    </div>
  );
}
