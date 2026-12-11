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
import {
  GAME_CATALOG,
  QUIZ_LANGUAGES,
  quizLanguageLabel,
  type GameType,
  type QuizLanguage,
} from "@/lib/games/types";
import type { LeaderboardEntry, MyRoomSummary } from "@/lib/games/service";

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
  const [language, setLanguage] = useState<QuizLanguage>("ar");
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
        setError(data.error ?? "Could not create the room. Try again.");
        return;
      }
      router.push(`/games/room/${data.room.id}`);
    } catch {
      setError("Could not create the room. Try again.");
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
        setError(data.error ?? "Could not join that room.");
        return;
      }
      router.push(`/games/room/${data.room.id}`);
    } catch {
      setError("Could not join that room.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Gamepad2 className="h-7 w-7 text-primary" /> Games
          </h1>
          <p className="text-sm text-muted-foreground">
            Play with your friends, win points, top the leaderboard.
          </p>
        </div>
        {myPoints && (
          <Badge variant="secondary" className="text-sm">
            ⭐ {myPoints.points} pts
            {myPoints.rank ? ` · #${myPoints.rank}` : ""}
          </Badge>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Join with a code</CardTitle>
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
              placeholder="Room code, e.g. K7PX2A"
              maxLength={10}
              autoCapitalize="characters"
              autoCorrect="off"
              className="min-w-0 flex-1 text-center font-mono tracking-[0.3em]"
              aria-label="Room code"
            />
            <Button type="submit" disabled={joining || !joinCode.trim()}>
              {joining ? "Joining…" : "Join"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {rooms !== null && rooms.length > 0 && (
        <section aria-label="My active rooms" className="space-y-3">
          <h2 className="text-lg font-semibold">My active rooms</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {rooms.map((room) => (
              <Link key={room.id} href={`/games/room/${room.id}`}>
                <Card className="transition-colors hover:bg-accent/50">
                  <CardContent className="flex items-center justify-between gap-3 pt-6">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {room.gameName}
                        {room.language
                          ? ` · ${quizLanguageLabel(room.language)}`
                          : ""}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Code{" "}
                        <span className="font-mono font-semibold">
                          {room.code}
                        </span>{" "}
                        · {room.playerCount}/{room.maxPlayers} players
                        {room.isHost ? " · you host" : ""}
                      </p>
                    </div>
                    <Badge
                      variant={room.status === "PLAYING" ? "default" : "secondary"}
                    >
                      {room.status === "PLAYING" ? "Playing" : "Waiting"}
                    </Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Create a room" className="space-y-3">
        <h2 className="text-lg font-semibold">Create a room</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {GAME_CATALOG.map((game) => {
            const Icon = GAME_ICONS[game.type];
            return (
              <Card key={game.type} className="flex flex-col">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Icon className="h-5 w-5 text-primary" />
                    {game.name}
                    <Badge variant="outline" className="ml-auto">
                      <Users className="mr-1 h-3 w-3" />
                      {game.playersLabel}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <p className="flex-1 text-sm text-muted-foreground">
                    {game.description}
                  </p>
                  {game.type === "QUIZ" && (
                    <div
                      className="flex gap-1 rounded-md border p-1"
                      role="radiogroup"
                      aria-label="Quiz language"
                    >
                      {QUIZ_LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          role="radio"
                          aria-checked={language === lang.code}
                          onClick={() => setLanguage(lang.code)}
                          className={cn(
                            "flex-1 rounded px-2 py-1.5 text-sm font-medium transition-colors",
                            language === lang.code
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:bg-accent"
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
                    {creating === game.type ? "Creating…" : "Create room"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-label="Leaderboard" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Trophy className="h-5 w-5 text-primary" /> Leaderboard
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
                No points yet — finish a game to get on the board. 🏆
              </p>
            ) : (
              <ol className="divide-y">
                {leaders.map((entry) => (
                  <li key={entry.userId}>
                    <Link
                      href={`/profile/${entry.username}`}
                      className="flex items-center gap-3 py-2.5"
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
                      <Avatar className="h-9 w-9 shrink-0">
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
                        <span className="block truncate text-xs text-muted-foreground">
                          @{entry.username}
                        </span>
                      </span>
                      <Badge variant="secondary">⭐ {entry.points} pts</Badge>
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
