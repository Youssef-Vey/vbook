"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, Gamepad2, Play, RotateCcw } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { QuizGame } from "./quiz-game";
import { ConnectFourBoard, TicTacToeBoard } from "./board-games";
import { RpsGame } from "./rps-game";
import {
  gameCatalogEntry,
  quizLanguageLabel,
  type GameType,
  type PublicGameRoom,
  type RpsPick,
} from "@/lib/games/types";

const GAME_NAME_KEYS: Record<GameType, TranslationKey> = {
  QUIZ: "games.quiz.name",
  TIC_TAC_TOE: "games.ticTacToe.name",
  CONNECT_FOUR: "games.connectFour.name",
  ROCK_PAPER_SCISSORS: "games.rps.name",
};

const POLL_MS = 1800;

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

async function postJson(
  url: string,
  body: unknown,
  fallbackError: string
): Promise<{ room?: PublicGameRoom; error?: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    room?: PublicGameRoom;
    error?: string;
  };
  if (!res.ok) return { error: data.error ?? fallbackError };
  return data;
}

/**
 * One game room. Syncs by polling the room state every ~1.8s (Socket.IO
 * doesn't run on Vercel); stops polling once the game is FINISHED.
 * Invite links carry ?code=XXXXXX so a friend who isn't a player yet
 * gets a Join button here.
 */
export function RoomClient({
  roomId,
  inviteCode,
}: {
  roomId: string;
  inviteCode?: string;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [room, setRoom] = useState<PublicGameRoom | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const finishedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/rooms/${roomId}`);
      if (res.status === 403 && inviteCode) {
        setNeedsJoin(true);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        room?: PublicGameRoom;
        error?: string;
      };
      if (!res.ok || !data.room) {
        setLoadError(data.error ?? t("games.loadError"));
        return;
      }
      setRoom(data.room);
      setLoadError(null);
      setNeedsJoin(false);
      if (data.room.status === "FINISHED") finishedRef.current = true;
    } catch {
      // Keep the last good state; the next poll retries.
    }
  }, [roomId, inviteCode, t]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!finishedRef.current) void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const act = useCallback(
    async (fn: () => Promise<{ room?: PublicGameRoom; error?: string }>) => {
      if (busy) return;
      setBusy(true);
      setActionError(null);
      try {
        const data = await fn();
        if (data.error) {
          setActionError(data.error);
          void refresh();
          return;
        }
        if (data.room) {
          setRoom(data.room);
          if (data.room.status === "FINISHED") finishedRef.current = true;
        }
      } catch {
        setActionError(t("common.somethingWrong"));
      } finally {
        setBusy(false);
      }
    },
    [busy, refresh, t]
  );

  const move = useCallback(
    (action: unknown) =>
      act(() =>
        postJson(
          `/api/games/rooms/${roomId}/move`,
          action,
          t("common.somethingWrong")
        )
      ),
    [act, roomId, t]
  );

  async function copyInvite() {
    if (!room) return;
    const link = `${window.location.origin}/games/room/${room.id}?code=${room.code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError(t("games.shareCodeError", { code: room.code }));
    }
  }

  async function join() {
    if (!inviteCode) return;
    await act(() =>
      postJson(
        "/api/games/rooms/join",
        { code: inviteCode },
        t("common.somethingWrong")
      )
    );
  }

  async function rematch() {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const data = await postJson(
        `/api/games/rooms/${roomId}/rematch`,
        undefined,
        t("common.somethingWrong")
      );
      if (data.error || !data.room) {
        setActionError(data.error ?? t("games.rematchError"));
        return;
      }
      finishedRef.current = false;
      router.push(`/games/room/${data.room.id}`);
    } catch {
      setActionError(t("games.rematchError"));
    } finally {
      setBusy(false);
    }
  }

  if (needsJoin && !room) {
    return (
      <div className="mx-auto max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-primary" /> {t("games.invited")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("games.joinWithCodePrefix")}{" "}
              <span dir="ltr" className="font-mono font-bold text-foreground">
                {inviteCode}
              </span>
              .
            </p>
            {actionError && (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            )}
            <Button className="w-full" onClick={() => void join()} disabled={busy}>
              {busy ? t("games.joining") : t("games.joinGame")}
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/games">{t("games.backToGames")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {loadError ? (
          <Card>
            <CardContent className="space-y-3 py-10 text-center">
              <p className="text-muted-foreground">{loadError}</p>
              <Button asChild>
                <Link href="/games">{t("games.backToGames")}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-64 w-full" />
          </>
        )}
      </div>
    );
  }

  const entry = gameCatalogEntry(room.game);
  const quizLanguage =
    room.state.kind === "QUIZ" ? room.state.language : null;
  const winnerId =
    room.state.kind === "QUIZ"
      ? [...room.players].sort((a, b) => b.score - a.score)[0]?.userId
      : room.state.matchWinnerId;
  const winner = room.players.find((p) => p.userId === winnerId);
  const myPoints = room.pointsEarned?.[room.me.userId];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Gamepad2 className="h-6 w-6 text-primary" />
          {t(GAME_NAME_KEYS[room.game])}
        </h1>
        {quizLanguage && (
          <Badge variant="secondary">{quizLanguageLabel(quizLanguage)}</Badge>
        )}
        <Badge
          variant={room.status === "PLAYING" ? "default" : "outline"}
          className="ms-auto"
        >
          {room.status === "WAITING"
            ? t("games.status.waiting")
            : room.status === "PLAYING"
              ? t("games.status.playing")
              : t("games.status.finished")}
        </Badge>
      </div>

      {actionError && (
        <p
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          {room.status === "WAITING" && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">
                  {t("games.shareCodeHeading")}
                </p>
                <p
                  dir="ltr"
                  className="font-mono text-4xl font-bold tracking-[0.3em]"
                >
                  {room.code}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => void copyInvite()}
                >
                  {copied ? (
                    <Check className="me-1 h-4 w-4" />
                  ) : (
                    <Copy className="me-1 h-4 w-4" />
                  )}
                  {copied ? t("games.linkCopied") : t("games.copyInviteLink")}
                </Button>
              </div>

              <ul className="divide-y rounded-lg border">
                {room.players.map((player) => (
                  <li
                    key={player.userId}
                    className="flex items-center gap-3 px-3 py-2"
                  >
                    <Avatar className="h-9 w-9">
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
                      {player.userId === room.me.userId ? t("games.youSuffix") : ""}
                    </span>
                    {player.isHost && (
                      <Badge variant="secondary">
                        <Crown className="me-1 h-3 w-3" /> {t("games.host")}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>

              <p className="text-center text-sm text-muted-foreground">
                {t("games.playersFraction", {
                  count: room.players.length,
                  max: entry.maxPlayers,
                })}{" "}
                ·{" "}
                {entry.minPlayers === entry.maxPlayers
                  ? t("games.playersVersus")
                  : t("games.playersRange", {
                      min: entry.minPlayers,
                      max: entry.maxPlayers,
                    })}
              </p>

              {room.me.isHost ? (
                <Button
                  className="w-full"
                  size="lg"
                  disabled={busy || room.players.length < entry.minPlayers}
                  onClick={() =>
                    void act(() =>
                      postJson(
                        `/api/games/rooms/${roomId}/start`,
                        undefined,
                        t("common.somethingWrong")
                      )
                    )
                  }
                >
                  <Play className="me-1 h-4 w-4" />
                  {room.players.length < entry.minPlayers
                    ? t("games.waitingForPlayers", {
                        count: room.players.length,
                        min: entry.minPlayers,
                      })
                    : t("games.startGame")}
                </Button>
              ) : (
                <p className="text-center font-medium">
                  {t("games.waitingForHost")}
                </p>
              )}
            </div>
          )}

          {room.status !== "WAITING" && room.state.kind === "QUIZ" && (
            <QuizGame
              state={room.state}
              players={room.players}
              meId={room.me.userId}
              serverNow={room.serverNow}
              busy={busy}
              onAnswer={(choice) => void move({ type: "answer", choice })}
            />
          )}
          {room.status !== "WAITING" && room.state.kind === "TIC_TAC_TOE" && (
            <TicTacToeBoard
              state={room.state}
              players={room.players}
              meId={room.me.userId}
              busy={busy}
              onPlace={(index) => void move({ type: "place", index })}
              onNextRound={() => void move({ type: "nextRound" })}
            />
          )}
          {room.status !== "WAITING" && room.state.kind === "CONNECT_FOUR" && (
            <ConnectFourBoard
              state={room.state}
              players={room.players}
              meId={room.me.userId}
              busy={busy}
              onDrop={(column) => void move({ type: "drop", column })}
              onNextRound={() => void move({ type: "nextRound" })}
            />
          )}
          {room.status !== "WAITING" &&
            room.state.kind === "ROCK_PAPER_SCISSORS" && (
              <RpsGame
                state={room.state}
                players={room.players}
                meId={room.me.userId}
                serverNow={room.serverNow}
                busy={busy}
                onPick={(pick: RpsPick) => void move({ type: "pick", pick })}
              />
            )}

          {room.status === "FINISHED" && (
            <div className="space-y-3 border-t pt-4 text-center">
              <p className="text-xl font-bold">
                {winnerId === room.me.userId
                  ? t("games.youWin")
                  : t("games.nameWins", {
                      name:
                        winner?.name ??
                        winner?.username ??
                        t("games.someone"),
                    })}
              </p>
              {typeof myPoints === "number" && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-bold text-foreground">
                    {t("games.pointsEarned", { points: myPoints })}
                  </span>
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                {room.rematchRoomId ? (
                  <Button
                    className="flex-1"
                    onClick={() => {
                      finishedRef.current = false;
                      router.push(`/games/room/${room.rematchRoomId}`);
                    }}
                  >
                    <RotateCcw className="me-1 h-4 w-4" /> {t("games.joinRematch")}
                  </Button>
                ) : (
                  <Button
                    className="flex-1"
                    onClick={() => void rematch()}
                    disabled={busy}
                  >
                    <RotateCcw className="me-1 h-4 w-4" />
                    {busy ? t("games.creating") : t("games.rematch")}
                  </Button>
                )}
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/games">{t("games.backToGames")}</Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
