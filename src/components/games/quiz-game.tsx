"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Crown, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import type {
  PublicGamePlayer,
  QuizPublicState,
} from "@/lib/games/types";

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Milliseconds left until a server deadline, ticking locally. */
function useCountdown(deadlineAt: number | null, serverNow: number): number {
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadlineAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [deadlineAt]);
  if (deadlineAt === null) return 0;
  return Math.max(0, deadlineAt - (now + offset));
}

export function QuizGame({
  state,
  players,
  meId,
  serverNow,
  busy,
  onAnswer,
}: {
  state: QuizPublicState;
  players: PublicGamePlayer[];
  meId: string;
  serverNow: number;
  busy: boolean;
  onAnswer: (choice: number) => void;
}) {
  const { t } = useLocale();
  const remaining = useCountdown(
    state.phase === "question" ? state.deadlineAt : state.revealEndsAt,
    serverNow
  );
  const rtl = state.language === "ar";
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const answerByUser = new Map(
    (state.answers ?? []).map((a) => [a.userId, a])
  );

  if (!state.question) return null;

  const secondsLeft = Math.ceil(remaining / 1000);
  const totalMs = state.phase === "question" ? 15_000 : 5_000;
  const fraction = Math.min(1, remaining / totalMs);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">
          {t("games.questionProgress", {
            current: state.questionIndex + 1,
            total: state.totalQuestions,
          })}
        </span>
        <span
          className={cn(
            "flex items-center gap-1 font-semibold tabular-nums",
            state.phase === "question" && secondsLeft <= 5 && "text-destructive"
          )}
        >
          <Clock className="h-4 w-4" />
          {state.phase === "finished"
            ? "—"
            : t("games.secondsShort", { seconds: secondsLeft })}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-linear",
            state.phase === "reveal" ? "bg-green-500" : "bg-primary"
          )}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>

      <div dir={rtl ? "rtl" : "ltr"} className="space-y-4">
        <div>
          <Badge variant="outline">{state.question.category}</Badge>
          <p className="mt-2 text-lg font-semibold leading-snug">
            {state.question.text}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {state.question.choices.map((choice, index) => {
            const isMine = state.myAnswer === index;
            const isCorrect = state.correctIndex === index;
            const revealing = state.phase !== "question";
            return (
              <button
                key={index}
                type="button"
                disabled={
                  busy || state.myAnswer !== null || state.phase !== "question"
                }
                onClick={() => onAnswer(index)}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-start text-sm font-medium transition-colors",
                  !revealing &&
                    !isMine &&
                    "hover:bg-accent disabled:opacity-70",
                  !revealing &&
                    isMine &&
                    "border-primary bg-primary/10 text-primary",
                  revealing &&
                    isCorrect &&
                    "border-green-600 bg-green-600/15 text-green-700 dark:text-green-400",
                  revealing &&
                    isMine &&
                    !isCorrect &&
                    "border-destructive bg-destructive/10 text-destructive",
                  revealing && !isMine && !isCorrect && "opacity-60"
                )}
              >
                <span className="flex-1">{choice}</span>
                {revealing && isCorrect && <Check className="h-4 w-4 shrink-0" />}
                {revealing && isMine && !isCorrect && (
                  <X className="h-4 w-4 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {state.phase === "question" && (
        <p className="text-center text-sm text-muted-foreground">
          {state.myAnswer !== null
            ? t("games.answerLocked")
            : t("games.answeredCount", {
                count: state.answeredCount,
                total: players.length,
              })}
        </p>
      )}

      <div className="rounded-lg border">
        <p className="border-b px-3 py-2 text-sm font-semibold">
          {state.phase === "finished"
            ? t("games.finalRanking")
            : t("games.scores")}
        </p>
        <ol className="divide-y">
          {sorted.map((player, i) => {
            const answer = answerByUser.get(player.userId);
            return (
              <li
                key={player.userId}
                className={cn(
                  "flex items-center gap-3 px-3 py-2",
                  player.userId === meId && "bg-accent/50"
                )}
              >
                <span className="w-7 shrink-0 text-center font-bold">
                  {state.phase === "finished" && i === 0 ? (
                    <Crown className="mx-auto h-5 w-5 text-yellow-500" />
                  ) : (
                    `#${i + 1}`
                  )}
                </span>
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarImage
                    src={player.avatarUrl ?? undefined}
                    alt={player.username}
                  />
                  <AvatarFallback>
                    {initials(player.name, player.username)}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {player.name ?? player.username}
                  {player.userId === meId ? t("games.youSuffix") : ""}
                </span>
                {state.phase !== "question" && answer && (
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      answer.points > 0
                        ? "text-green-600 dark:text-green-400"
                        : "text-muted-foreground"
                    )}
                  >
                    +{answer.points}
                  </span>
                )}
                <Badge variant="secondary">
                  {t("common.points", { count: player.score })}
                </Badge>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
