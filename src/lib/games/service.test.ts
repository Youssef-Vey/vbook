import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Room service tests against an in-memory fake of the Prisma client
 * (auth is the routes' job; the service takes a userId). The fake mimics
 * the exact query shapes service.ts uses, including $transaction +
 * $queryRaw row locking, so join rules, move validation, secret
 * stripping, language selection and once-only points are all exercised
 * without a live database.
 */

interface FakeUser {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  points: number;
  status: string;
}
interface FakeRoom {
  id: string;
  code: string;
  game: string;
  hostId: string;
  status: string;
  state: Record<string, unknown>;
  pointsAwarded: boolean;
  createdAt: Date;
  updatedAt: Date;
}
interface FakePlayer {
  id: string;
  roomId: string;
  userId: string;
  seat: number;
  score: number;
  joinedAt: Date;
}

const store = vi.hoisted(() => ({
  users: new Map<string, FakeUser>(),
  rooms: new Map<string, FakeRoom>(),
  players: [] as FakePlayer[],
  seq: 0,
}));

vi.mock("@/lib/db", () => {
  const clone = <T,>(value: T): T => structuredClone(value);

  function withPlayers(room: FakeRoom) {
    const players = store.players
      .filter((p) => p.roomId === room.id)
      .sort((a, b) => a.seat - b.seat)
      .map((p) => {
        const user = store.users.get(p.userId)!;
        return {
          ...clone(p),
          user: {
            id: user.id,
            name: user.name,
            username: user.username,
            avatarUrl: user.avatarUrl,
          },
        };
      });
    return { ...clone(room), players };
  }

  function createPlayer(roomId: string, userId: string, seat: number) {
    const player: FakePlayer = {
      id: `player-${++store.seq}`,
      roomId,
      userId,
      seat,
      score: 0,
      joinedAt: new Date(),
    };
    store.players.push(player);
    const user = store.users.get(userId)!;
    return {
      ...clone(player),
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  const fake = {
    gameRoom: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const room: FakeRoom = {
          id: `room-${++store.seq}`,
          code: data.code as string,
          game: data.game as string,
          hostId: data.hostId as string,
          status: data.status as string,
          state: clone(data.state) as Record<string, unknown>,
          pointsAwarded: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.rooms.set(room.id, room);
        const nested = (data.players as { create: unknown }).create;
        const creates = Array.isArray(nested) ? nested : [nested];
        for (const c of creates as { userId: string; seat: number }[]) {
          createPlayer(room.id, c.userId, c.seat);
        }
        return withPlayers(room);
      }),
      findUnique: vi.fn(
        async ({
          where,
          include,
          select,
        }: {
          where: { id?: string; code?: string };
          include?: unknown;
          select?: unknown;
        }) => {
          const room = where.id
            ? store.rooms.get(where.id)
            : [...store.rooms.values()].find((r) => r.code === where.code);
          if (!room) return null;
          if (select) return { id: room.id };
          return include ? withPlayers(room) : clone(room);
        }
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<FakeRoom>;
        }) => {
          const room = store.rooms.get(where.id)!;
          Object.assign(room, clone(data), { updatedAt: new Date() });
          return clone(room);
        }
      ),
    },
    gamePlayer: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { roomId: string; userId: string; seat: number };
        }) => createPlayer(data.roomId, data.userId, data.seat)
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<FakePlayer>;
        }) => {
          const player = store.players.find((p) => p.id === where.id)!;
          Object.assign(player, data);
          return clone(player);
        }
      ),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { userId: string; room: { status: { in: string[] } } };
        }) =>
          store.players
            .filter((p) => p.userId === where.userId)
            .filter((p) =>
              where.room.status.in.includes(store.rooms.get(p.roomId)!.status)
            )
            .map((p) => {
              const room = store.rooms.get(p.roomId)!;
              return {
                ...clone(p),
                room: {
                  ...clone(room),
                  _count: {
                    players: store.players.filter((x) => x.roomId === room.id)
                      .length,
                  },
                },
              };
            })
      ),
    },
    user: {
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { points: { increment: number } };
        }) => {
          const user = store.users.get(where.id)!;
          user.points += data.points.increment;
          return clone(user);
        }
      ),
      findMany: vi.fn(async () =>
        [...store.users.values()]
          .filter((u) => u.points > 0 && u.status === "ACTIVE")
          .sort((a, b) => b.points - a.points)
          .slice(0, 20)
          .map((u) => clone(u))
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const user = store.users.get(where.id);
        return user ? { points: user.points } : null;
      }),
      count: vi.fn(
        async ({
          where,
        }: {
          where: { points: { gt: number }; status: string };
        }) =>
          [...store.users.values()].filter(
            (u) => u.points > where.points.gt && u.status === where.status
          ).length
      ),
    },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(fake)
    ),
  };
  return { db: fake };
});

import {
  createRoom,
  getRoom,
  joinRoom,
  leaderboard,
  moveRoom,
  myRooms,
  rematchRoom,
  startRoom,
} from "./service";
import { QUIZ_QUESTIONS } from "./quiz-questions";
import { GameError } from "./errors";

const HOST = "user-host";
const GUEST = "user-guest";
const THIRD = "user-third";

beforeEach(() => {
  store.users.clear();
  store.rooms.clear();
  store.players.length = 0;
  store.seq = 0;
  for (const [id, username] of [
    [HOST, "host"],
    [GUEST, "guest"],
    [THIRD, "third"],
  ] as const) {
    store.users.set(id, {
      id,
      name: username,
      username,
      avatarUrl: null,
      points: 0,
      status: "ACTIVE",
    });
  }
});

afterEach(() => {
  vi.useRealTimers();
});

describe("room creation and joining", () => {
  it("creates a waiting room with a join code; guest joins by code", async () => {
    const created = await createRoom(HOST, "TIC_TAC_TOE", undefined);
    expect(created.status).toBe("WAITING");
    expect(created.code).toHaveLength(6);
    expect(created.me).toEqual({ userId: HOST, seat: 0, isHost: true });

    const joined = await joinRoom(GUEST, created.code.toLowerCase());
    expect(joined.players).toHaveLength(2);
    expect(joined.me.seat).toBe(1);

    // Re-joining is idempotent for existing players.
    const again = await joinRoom(GUEST, created.code);
    expect(again.players).toHaveLength(2);
  });

  it("rejects bad codes, unknown codes, full rooms and started rooms", async () => {
    await expect(joinRoom(GUEST, "nope!")).rejects.toThrow(GameError);
    await expect(joinRoom(GUEST, "ZZZZZZ")).rejects.toThrow("No room found");

    const created = await createRoom(HOST, "TIC_TAC_TOE", undefined);
    await joinRoom(GUEST, created.code);
    await expect(joinRoom(THIRD, created.code)).rejects.toThrow("full");

    await startRoom(HOST, created.id);
    await expect(joinRoom(THIRD, created.code)).rejects.toThrow(
      "already started"
    );
  });

  it("rejects joining an expired waiting room", async () => {
    const created = await createRoom(HOST, "CONNECT_FOUR", undefined);
    const room = store.rooms.get(created.id)!;
    room.createdAt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    await expect(joinRoom(GUEST, created.code)).rejects.toThrow("expired");
    await expect(startRoom(HOST, created.id)).rejects.toThrow("expired");
  });

  it("only players can read a room; only the host can start", async () => {
    const created = await createRoom(HOST, "ROCK_PAPER_SCISSORS", undefined);
    await expect(getRoom(GUEST, created.id)).rejects.toThrow("not a player");
    await joinRoom(GUEST, created.code);
    await expect(startRoom(GUEST, created.id)).rejects.toThrow("Only the host");
    const started = await startRoom(HOST, created.id);
    expect(started.status).toBe("PLAYING");
  });

  it("cannot start before enough players joined", async () => {
    const created = await createRoom(HOST, "QUIZ", "fr");
    await expect(startRoom(HOST, created.id)).rejects.toThrow("at least 2");
  });
});

describe("tic-tac-toe match flow", () => {
  it("validates turns, finishes, awards points once, rematches swapped", async () => {
    const created = await createRoom(HOST, "TIC_TAC_TOE", undefined);
    await joinRoom(GUEST, created.code);
    await startRoom(HOST, created.id);

    // Guest (O) cannot move first.
    await expect(
      moveRoom(GUEST, created.id, { type: "place", index: 0 })
    ).rejects.toThrow("not your turn");

    const place = (user: string, index: number) =>
      moveRoom(user, created.id, { type: "place", index });
    const nextRound = () =>
      moveRoom(HOST, created.id, { type: "nextRound" });

    // Round 1 (X starts): X top row.
    await place(HOST, 0);
    await expect(place(GUEST, 0)).rejects.toThrow("already taken");
    await place(GUEST, 3);
    await place(HOST, 1);
    await place(GUEST, 4);
    let room = await place(HOST, 2);
    expect(room.state.kind).toBe("TIC_TAC_TOE");
    if (room.state.kind === "TIC_TAC_TOE") {
      expect(room.state.roundWinnerId).toBe(HOST);
      expect(room.state.wins[HOST]).toBe(1);
    }
    await nextRound();
    // Round 2 (O starts): X still takes the top row.
    await place(GUEST, 3);
    await place(HOST, 0);
    await place(GUEST, 4);
    await place(HOST, 1);
    await place(GUEST, 6);
    await place(HOST, 2);
    await nextRound();
    // Round 3 (X starts): X wins the match 3–0.
    await place(HOST, 0);
    await place(GUEST, 3);
    await place(HOST, 1);
    await place(GUEST, 4);
    room = await place(HOST, 2);
    expect(room.status).toBe("FINISHED");
    expect(room.pointsEarned).toEqual({ [HOST]: 20, [GUEST]: 5 });
    expect(store.users.get(HOST)!.points).toBe(20);
    expect(store.users.get(GUEST)!.points).toBe(5);

    // Polling the finished room must not award points again.
    await getRoom(HOST, created.id);
    await getRoom(GUEST, created.id);
    expect(store.users.get(HOST)!.points).toBe(20);
    expect(store.users.get(GUEST)!.points).toBe(5);

    // Rematch: new room, playing immediately, seats swapped; the other
    // player's rematch click lands in the same room.
    const rematch = await rematchRoom(GUEST, created.id);
    expect(rematch.id).not.toBe(created.id);
    expect(rematch.status).toBe("PLAYING");
    expect(rematch.me.seat).toBe(0); // guest was O, now X
    const rematch2 = await rematchRoom(HOST, created.id);
    expect(rematch2.id).toBe(rematch.id);
    expect(rematch2.me.seat).toBe(1);
  });
});

describe("rock paper scissors secrecy", () => {
  it("never exposes the opponent's secret pick", async () => {
    const created = await createRoom(HOST, "ROCK_PAPER_SCISSORS", undefined);
    await joinRoom(GUEST, created.code);
    await startRoom(HOST, created.id);
    await moveRoom(HOST, created.id, { type: "pick", pick: "rock" });

    const guestView = await getRoom(GUEST, created.id);
    expect(guestView.state.kind).toBe("ROCK_PAPER_SCISSORS");
    if (guestView.state.kind === "ROCK_PAPER_SCISSORS") {
      expect(guestView.state.myPick).toBeNull();
      expect(guestView.state.opponentPicked).toBe(true);
      expect(guestView.state.lastRound).toBeNull();
    }
    expect(JSON.stringify(guestView)).not.toContain('"rock"');

    const hostView = await getRoom(HOST, created.id);
    if (hostView.state.kind === "ROCK_PAPER_SCISSORS") {
      expect(hostView.state.myPick).toBe("rock");
    }
  });
});

describe("quiz battle with language choice", () => {
  it("stores the chosen language and serves questions from that bank", async () => {
    for (const lang of ["ar", "fr", "en"] as const) {
      const created = await createRoom(HOST, "QUIZ", lang);
      expect(created.state.kind).toBe("QUIZ");
      if (created.state.kind === "QUIZ") {
        expect(created.state.language).toBe(lang);
        expect(created.state.phase).toBe("waiting");
      }
      await joinRoom(GUEST, created.code);
      const started = await startRoom(HOST, created.id);
      expect(started.state.kind).toBe("QUIZ");
      if (started.state.kind === "QUIZ") {
        expect(started.state.language).toBe(lang);
        expect(started.state.phase).toBe("question");
        expect(started.state.question).not.toBeNull();
        const bankTexts = new Set(QUIZ_QUESTIONS[lang].map((q) => q.text));
        expect(bankTexts.has(started.state.question!.text)).toBe(true);
        // Correct answer hidden before the reveal.
        expect(started.state.correctIndex).toBeNull();
        expect(started.state.answers).toBeNull();
        expect(JSON.stringify(started.state)).not.toContain("correctIndex\":0");
      }
      // Hub summary carries the language too.
      const mine = await myRooms(HOST);
      expect(mine.find((r) => r.id === created.id)?.language).toBe(lang);
    }
  });

  it("plays a full quiz, awards placement points once", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));

    const created = await createRoom(HOST, "QUIZ", "ar");
    await joinRoom(GUEST, created.code);
    await startRoom(HOST, created.id);

    for (let q = 0; q < 10; q++) {
      const stored = store.rooms.get(created.id)!;
      const state = stored.state as {
        questions: { correctIndex: number }[];
        questionIndex: number;
      };
      const correct = state.questions[state.questionIndex].correctIndex;
      // Host answers correctly and fast; guest answers wrong.
      vi.setSystemTime(new Date(Date.now() + 1000));
      await moveRoom(HOST, created.id, { type: "answer", choice: correct });
      const reveal = await moveRoom(GUEST, created.id, {
        type: "answer",
        choice: (correct + 1) % 4,
      });
      expect(reveal.state.kind).toBe("QUIZ");
      if (reveal.state.kind === "QUIZ") {
        expect(reveal.state.phase).toBe("reveal");
        expect(reveal.state.correctIndex).toBe(correct);
      }
      // Reveal lasts 5s, then the next question (or the finish).
      vi.setSystemTime(new Date(Date.now() + 6000));
      await getRoom(HOST, created.id);
    }

    const finished = await getRoom(HOST, created.id);
    expect(finished.status).toBe("FINISHED");
    expect(finished.pointsEarned).toEqual({ [HOST]: 50, [GUEST]: 30 });
    expect(store.users.get(HOST)!.points).toBe(50);
    expect(store.users.get(GUEST)!.points).toBe(30);
    const hostScore = finished.players.find((p) => p.userId === HOST)!.score;
    expect(hostScore).toBeGreaterThan(1000);

    // Re-reading must not double-award.
    await getRoom(GUEST, created.id);
    expect(store.users.get(HOST)!.points).toBe(50);

    // Quiz rematch keeps the language and waits for the host.
    const rematch = await rematchRoom(GUEST, created.id);
    expect(rematch.status).toBe("WAITING");
    expect(rematch.players).toHaveLength(2);
    if (rematch.state.kind === "QUIZ") {
      expect(rematch.state.language).toBe("ar");
    }
    expect(rematch.me.isHost).toBe(true);
  });
});

describe("leaderboard and my rooms", () => {
  it("ranks by points and lists active rooms", async () => {
    store.users.get(HOST)!.points = 120;
    store.users.get(GUEST)!.points = 200;
    const board = await leaderboard(HOST);
    expect(board.leaders.map((l) => l.username)).toEqual(["guest", "host"]);
    expect(board.me).toEqual({ points: 120, rank: 2 });

    const created = await createRoom(HOST, "CONNECT_FOUR", undefined);
    const mine = await myRooms(HOST);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      id: created.id,
      game: "CONNECT_FOUR",
      status: "WAITING",
      playerCount: 1,
      isHost: true,
      language: null,
    });
  });
});
