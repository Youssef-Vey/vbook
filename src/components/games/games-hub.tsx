"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Brain,
  CircleDot,
  Gamepad2,
  Hash,
  Scissors,
  Trophy,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import {
  GAME_CATALOG,
  QUIZ_LANGUAGES,
  quizLanguageLabel,
  type GameType,
  type QuizLanguage,
} from "@/lib/games/types";
import type { LeaderboardEntry, MyRoomSummary } from "@/lib/games/service";


const GAME_NAME_KEYS: Record<GameType, TranslationKey> = {
  QUIZ: "games.quiz.name",
  TIC_TAC_TOE: "games.ticTacToe.name",
  CONNECT_FOUR: "games.connectFour.name",
  ROCK_PAPER_SCISSORS: "games.rps.name",
};

const GAME_DESCRIPTION_KEYS: Record<GameType, TranslationKey> = {
  QUIZ: "games.quiz.description",
  TIC_TAC_TOE: "games.ticTacToe.description",
  CONNECT_FOUR: "games.connectFour.description",
  ROCK_PAPER_SCISSORS: "games.rps.description",
};

const GAME_ICONS: Record<GameType, typeof Brain> = {
  QUIZ: Brain,
  TIC_TAC_TOE: Hash,
  CONNECT_FOUR: CircleDot,
  ROCK_PAPER_SCISSORS: Scissors,
};

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Games hub: create a room (with a language choice for Quiz Battle),
 * join a friend's room by code, jump back into my active rooms, and the
 * points leaderboard.
 */
export function GamesHub({ initialCode }: { initialCode?: string }) {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [language, setLanguage] = useState<QuizLanguage>(locale);
  const [joinCode, setJoinCode] = useState(initialCode ?? "");
  const [creating, setCreating] = useState<GameType | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<MyRoomSummary[] | null>(null);
  const [leaders, setLeaders] = useState<LeaderboardEntry[] | null>(null);
  const [myPoints, setMyPoints] = useState<{ points: number; rank: number | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const [mineRes, boardRes] = await Promise.all([
        fetch("/api/games/rooms/mine"),
        fetch("/api/games/leaderboard"),
      ]);
      if (mineRes.ok) {
        const data = (await mineRes.json()) as { rooms: MyRoomSummary[] };
        setRooms(data.rooms ?? []);
      } else {
        setRooms([]);
      }
      if (boardRes.ok) {
        const data = (await boardRes.json()) as {
          leaders: LeaderboardEntry[];
          me: { points: number; rank: number | null };
        };
        setLeaders(data.leaders ?? []);
        setMyPoints(data.me ?? null);
      } else {
        setLeaders([]);
      }
    } catch {
      setRooms([]);
      setLeaders([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createRoom(game: GameType) {
    setCreating(game);
    setError(null);
    try {
      const res = await fetch("/api/games/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          game === "QUIZ" ? { game, language } : { game }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        room?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.room) {
        setError(data.error ?? t("games.createError"));
        return;
      }
      router.push(`/games/room/${data.room.id}`);
    } catch {
      setError(t("games.createError"));
    } finally {
      setCreating(null);
    }
  }

  async function joinRoom() {
    const code = joinCode.trim();
    if (!code || joining) return;
    setJoining(true);
    setError(null);
    try {
      const res = await fetch("/api/games/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        room?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.room) {
        setError(data.error ?? t("games.joinError"));
        return;
      }
      router.push(`/games/room/${data.room.id}`);
    } catch {
      setError(t("games.joinError"));
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="bg-brand-gradient relative overflow-hidden rounded-[1.75rem] p-6 text-white shadow-glow sm:p-7">
        <Gamepad2
          className="pointer-events-none absolute -bottom-6 -end-4 h-36 w-36 rotate-12 text-white/10"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 text-3xl font-extrabold tracking-tight">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
                <Gamepad2 className="h-6 w-6" />
              </span>
              {t("common.games")}
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/85">
              {t("games.subtitle")}
            </p>
          </div>
          {myPoints && (
            <Badge
              variant="secondary"
              className="bg-white/20 text-sm font-bold text-white backdrop-blur hover:bg-white/25"
            >
            ⭐ {t("common.points", { count: myPoints.points })}
              {myPoints.rank ? ` ${t("games.myRank", { rank: myPoints.rank })}` : ""}
            </Badge>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("games.joinWithCode")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void joinRoom();
            }}
          >
            <Input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t("games.roomCodePlaceholder")}
              dir="ltr"
              maxLength={10}
              autoCapitalize="characters"
              autoCorrect="off"
              className="min-w-0 flex-1 text-center font-mono tracking-[0.3em]"
              aria-label={t("games.roomCode")}
            />
            <Button type="submit" disabled={joining || !joinCode.trim()}>
              {joining ? t("games.joining") : t("common.join")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {rooms !== null && rooms.length > 0 && (
        <section aria-label={t("games.myActiveRooms")} className="space-y-3">
          <h2 className="text-lg font-extrabold tracking-tight">{t("games.myActiveRooms")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {rooms.map((room) => (
              <Link key={room.id} href={`/games/room/${room.id}`}>
                <Card className="transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:hover:shadow-none">
                  <CardContent className="flex items-center justify-between gap-3 pt-6">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {t(GAME_NAME_KEYS[room.game])}
                        {room.language
                          ? ` · ${quizLanguageLabel(room.language)}`
                          : ""}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t("games.code")}{" "}
                        <span dir="ltr" className="font-mono font-semibold">
                          {room.code}
                        </span>{" "}
                        ·{" "}
                        {t("games.playersFraction", {
                          count: room.playerCount,
                          max: room.maxPlayers,
                        })}
                        {room.isHost ? ` ${t("games.youHost")}` : ""}
                      </p>
                    </div>
                    <Badge
                      variant={room.status === "PLAYING" ? "default" : "secondary"}
                    >
                      {room.status === "PLAYING"
                        ? t("games.status.playing")
                        : t("games.status.waiting")}
                    </Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section aria-label={t("games.createHeading")} className="space-y-3">
        <h2 className="text-lg font-extrabold tracking-tight">{t("games.createHeading")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {GAME_CATALOG.map((game) => {
            const Icon = GAME_ICONS[game.type];
            return (
              <Card key={game.type} className="group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lift dark:hover:shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2.5 text-base font-bold">
                    <span className="bg-brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-glow transition-transform duration-300 group-hover:scale-110">
                      <Icon className="h-5 w-5" />
                    </span>
                    {t(GAME_NAME_KEYS[game.type])}
                    <Badge variant="outline" className="ms-auto">
                      <Users className="me-1 h-3 w-3" />
                      {game.minPlayers === game.maxPlayers
                        ? t("games.playersVersus")
                        : t("games.playersRange", {
                            min: game.minPlayers,
                            max: game.maxPlayers,
                          })}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <p className="flex-1 text-sm text-muted-foreground">
                    {t(GAME_DESCRIPTION_KEYS[game.type])}
                  </p>
                  {game.type === "QUIZ" && (
                    <div
                      className="flex gap-1 rounded-full bg-muted/80 p-1"
                      role="radiogroup"
                      aria-label={t("games.quizLanguage")}
                    >
                      {QUIZ_LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          role="radio"
                          aria-checked={language === lang.code}
                          onClick={() => setLanguage(lang.code)}
                          className={cn(
                            "min-h-10 flex-1 rounded-full px-2 py-1.5 text-sm font-semibold transition-all active:scale-95",
                            language === lang.code
                              ? "bg-brand-gradient text-white shadow-glow"
                              : "text-muted-foreground hover:bg-card hover:text-foreground"
                          )}
                        >
                          {lang.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <Button
                    onClick={() => void createRoom(game.type)}
                    disabled={creating !== null}
                    className="w-full"
                  >
                    {creating === game.type ? t("games.creating") : t("games.createButton")}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-label={t("games.leaderboard")} className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <Trophy className="h-5 w-5 text-amber-500" /> {t("games.leaderboard")}
        </h2>
        <Card>
          <CardContent className="pt-6">
            {leaders === null ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : leaders.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("games.leaderboardEmpty")}
              </p>
            ) : (
              <ol className="divide-y divide-border/60">
                {leaders.map((entry) => (
                  <li key={entry.userId}>
                    <Link
                      href={`/profile/${entry.username}`}
                      className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-accent/60"
                    >
                      <span className="w-8 shrink-0 text-center font-bold">
                        {entry.rank === 1
                          ? "🥇"
                          : entry.rank === 2
                            ? "🥈"
                            : entry.rank === 3
                              ? "🥉"
                              : `#${entry.rank}`}
                      </span>
                      <Avatar className="h-10 w-10 shrink-0 ring-2 ring-primary/15">
                        <AvatarImage
                          src={entry.avatarUrl ?? undefined}
                          alt={entry.username}
                        />
                        <AvatarFallback>
                          {initials(entry.name, entry.username)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {entry.name ?? entry.username}
                        </span>
                        <span
                          dir="ltr"
                          className="block truncate text-start text-xs text-muted-foreground"
                        >
                          @{entry.username}
                        </span>
                      </span>
                      <Badge variant="secondary">
                        ⭐ {t("common.points", { count: entry.points })}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
