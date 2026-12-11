import type { GamePlayer, GameRoom, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { GameError } from "./errors";
import {
  generateRoomCode,
  isRoomExpired,
  isValidRoomCode,
  normalizeRoomCode,
} from "./code";
import { matchPoints, quizPlacementPoints } from "./points";
import {
  applyTicTacToeMove,
  createTicTacToeState,
  nextTicTacToeRound,
  type TicTacToeState,
} from "./tic-tac-toe";
import {
  applyConnectFourMove,
  createConnectFourState,
  nextConnectFourRound,
  type ConnectFourState,
} from "./connect-four";
import {
  advanceRps,
  applyRpsPick,
  createRpsState,
  type RpsState,
} from "./rock-paper-scissors";
import {
  advanceQuiz,
  applyQuizAnswer,
  createQuizState,
  quizScores,
  QUIZ_QUESTIONS_PER_GAME,
  type QuizState,
} from "./quiz";
import {
  gameCatalogEntry,
  isGameType,
  isQuizLanguage,
  type GameType,
  type PublicGameRoom,
  type PublicGameState,
  type QuizLanguage,
  type RpsPick,
} from "./types";

/**
 * Room service: all Games persistence + server-side rule enforcement.
 *
 * Sync model: clients poll GET /api/games/rooms/[id] every ~1.8s.
 * Time-based transitions (quiz deadlines/reveals, RPS pick timeout) are
 * applied lazily on every read/move ("advance"), inside a transaction
 * that row-locks the room so simultaneous moves/polls can't corrupt
 * state or double-award points.
 */

type PlayerRow = GamePlayer & {
  user: {
    id: string;
    name: string | null;
    username: string;
    avatarUrl: string | null;
  };
};
type RoomRow = GameRoom & { players: PlayerRow[] };

/** Extra fields stored alongside the per-game state in GameRoom.state. */
interface StoredExtras {
  language?: QuizLanguage;
  awards?: Record<string, number>;
  rematchRoomId?: string;
}

const roomInclude = {
  players: {
    orderBy: { seat: "asc" },
    include: {
      user: {
        select: { id: true, name: true, username: true, avatarUrl: true },
      },
    },
  },
} satisfies Prisma.GameRoomInclude;

type Tx = Prisma.TransactionClient;

async function loadRoom(
  client: Tx | typeof db,
  where: Prisma.GameRoomWhereUniqueInput
): Promise<RoomRow | null> {
  return client.gameRoom.findUnique({
    where,
    include: roomInclude,
  }) as Promise<RoomRow | null>;
}

/** Run `fn` with the room row locked (SELECT … FOR UPDATE). */
async function withLockedRoom<T>(
  roomId: string,
  fn: (tx: Tx, room: RoomRow) => Promise<T>
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "GameRoom" WHERE "id" = ${roomId} FOR UPDATE`;
    const room = await loadRoom(tx, { id: roomId });
    if (!room) throw new GameError("Room not found.", 404);
    return fn(tx, room);
  });
}

function extras(state: unknown): StoredExtras {
  return (state ?? {}) as StoredExtras;
}

function requirePlayer(room: RoomRow, userId: string): PlayerRow {
  const player = room.players.find((p) => p.userId === userId);
  if (!player) {
    throw new GameError("You are not a player in this room.", 403);
  }
  return player;
}

/** In-game score per user, derived from the authoritative state. */
function scoreByUser(room: RoomRow, state: unknown): Record<string, number> {
  if (room.game === "QUIZ") {
    return quizScores(state as QuizState);
  }
  const wins = (state as { wins?: [number, number] }).wins ?? [0, 0];
  const scores: Record<string, number> = {};
  for (const p of room.players) scores[p.userId] = wins[p.seat] ?? 0;
  return scores;
}

/** Winner userId when the game is over, else null. Quiz: phase finished. */
function finishedWinner(room: RoomRow, state: unknown): string | null {
  if (room.game === "QUIZ") {
    return (state as QuizState).phase === "finished" ? "quiz" : null;
  }
  const seat = (state as { matchWinnerSeat?: 0 | 1 | null }).matchWinnerSeat;
  if (seat === null || seat === undefined) return null;
  return room.players.find((p) => p.seat === seat)?.userId ?? null;
}

/**
 * Persist a mutated state: sync GamePlayer.score, flip to FINISHED and
 * award User.points exactly once (guarded by pointsAwarded, inside the
 * room lock) when the game just ended.
 */
async function persistState(
  tx: Tx,
  room: RoomRow,
  state: Record<string, unknown>
): Promise<RoomRow> {
  const scores = scoreByUser(room, state);
  for (const player of room.players) {
    const score = scores[player.userId] ?? 0;
    if (player.score !== score) {
      await tx.gamePlayer.update({
        where: { id: player.id },
        data: { score },
      });
      player.score = score;
    }
  }

  let status = room.status;
  let pointsAwarded = room.pointsAwarded;
  const winner = room.status === "PLAYING" ? finishedWinner(room, state) : null;
  if (winner !== null) {
    status = "FINISHED";
    if (!pointsAwarded) {
      const awards =
        room.game === "QUIZ"
          ? quizPlacementPoints(
              room.players.map((p) => ({
                userId: p.userId,
                score: scores[p.userId] ?? 0,
              }))
            )
          : matchPoints(
              winner,
              room.players.map((p) => p.userId)
            );
      for (const [userId, points] of Object.entries(awards)) {
        await tx.user.update({
          where: { id: userId },
          data: { points: { increment: points } },
        });
      }
      state.awards = awards;
      pointsAwarded = true;
    }
  }

  await tx.gameRoom.update({
    where: { id: room.id },
    data: {
      state: state as Prisma.InputJsonValue,
      status,
      pointsAwarded,
    },
  });
  room.state = state as Prisma.JsonValue;
  room.status = status;
  room.pointsAwarded = pointsAwarded;
  return room;
}

/** Apply time-based transitions (quiz phases, RPS timeout) if due. */
async function advanceRoom(
  tx: Tx,
  room: RoomRow,
  now: number
): Promise<RoomRow> {
  if (room.status !== "PLAYING") return room;
  if (room.game === "QUIZ") {
    const { state, changed } = advanceQuiz(room.state as unknown as QuizState, now);
    if (changed) {
      return persistState(tx, room, {
        ...(room.state as Record<string, unknown>),
        ...state,
      });
    }
  } else if (room.game === "ROCK_PAPER_SCISSORS") {
    const { state, changed } = advanceRps(room.state as unknown as RpsState, now);
    if (changed) {
      return persistState(tx, room, {
        ...(room.state as Record<string, unknown>),
        ...state,
      });
    }
  }
  return room;
}

function initialState(
  game: GameType,
  language: QuizLanguage
): Record<string, unknown> {
  switch (game) {
    case "QUIZ":
      // Questions are built at start; waiting state only holds language.
      return { language };
    case "TIC_TAC_TOE":
      return { ...createTicTacToeState() };
    case "CONNECT_FOUR":
      return { ...createConnectFourState() };
    case "ROCK_PAPER_SCISSORS":
      return { ...createRpsState() };
  }
}

async function freshCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRoomCode();
    const existing = await db.gameRoom.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new GameError("Could not create a room code. Try again.", 500);
}

export async function createRoom(
  userId: string,
  game: unknown,
  language: unknown
): Promise<PublicGameRoom> {
  if (!isGameType(game)) {
    throw new GameError("Unknown game.");
  }
  const quizLanguage: QuizLanguage = isQuizLanguage(language)
    ? language
    : "ar";
  const code = await freshCode();
  const room = (await db.gameRoom.create({
    data: {
      code,
      game,
      hostId: userId,
      status: "WAITING",
      state: initialState(game, quizLanguage) as Prisma.InputJsonValue,
      players: { create: { userId, seat: 0 } },
    },
    include: roomInclude,
  })) as RoomRow;
  return toPublicRoom(room, userId, Date.now());
}

export async function joinRoom(
  userId: string,
  rawCode: unknown
): Promise<PublicGameRoom> {
  if (typeof rawCode !== "string") {
    throw new GameError("Enter a room code.");
  }
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    throw new GameError("That code doesn't look right — check it and try again.");
  }
  const found = await db.gameRoom.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!found) {
    throw new GameError("No room found with that code.", 404);
  }
  const now = Date.now();
  return withLockedRoom(found.id, async (tx, room) => {
    if (room.players.some((p) => p.userId === userId)) {
      return toPublicRoom(room, userId, now);
    }
    if (room.status !== "WAITING") {
      throw new GameError("This game has already started.");
    }
    if (isRoomExpired(room.createdAt, now)) {
      throw new GameError("This room has expired. Ask for a new code.", 410);
    }
    const entry = gameCatalogEntry(room.game);
    if (room.players.length >= entry.maxPlayers) {
      throw new GameError("This room is full.");
    }
    const seat = room.players.length;
    const player = await tx.gamePlayer.create({
      data: { roomId: room.id, userId, seat },
      include: {
        user: {
          select: { id: true, name: true, username: true, avatarUrl: true },
        },
      },
    });
    room.players = [...room.players, player as PlayerRow].sort(
      (a, b) => a.seat - b.seat
    );
    return toPublicRoom(room, userId, now);
  });
}

export async function getRoom(
  userId: string,
  roomId: string
): Promise<PublicGameRoom> {
  const now = Date.now();
  return withLockedRoom(roomId, async (tx, room) => {
    requirePlayer(room, userId);
    const advanced = await advanceRoom(tx, room, now);
    return toPublicRoom(advanced, userId, now);
  });
}

export async function startRoom(
  userId: string,
  roomId: string
): Promise<PublicGameRoom> {
  const now = Date.now();
  return withLockedRoom(roomId, async (tx, room) => {
    requirePlayer(room, userId);
    if (room.hostId !== userId) {
      throw new GameError("Only the host can start the game.", 403);
    }
    if (room.status !== "WAITING") {
      throw new GameError("This game has already started.");
    }
    if (isRoomExpired(room.createdAt, now)) {
      throw new GameError("This room has expired. Create a new one.", 410);
    }
    const entry = gameCatalogEntry(room.game);
    if (room.players.length < entry.minPlayers) {
      throw new GameError(
        `You need at least ${entry.minPlayers} players to start.`
      );
    }
    const language = extras(room.state).language ?? "ar";
    const state =
      room.game === "QUIZ"
        ? { ...createQuizState(language, now) }
        : initialState(room.game, language);
    room.status = "PLAYING";
    await tx.gameRoom.update({
      where: { id: room.id },
      data: { status: "PLAYING", state: state as Prisma.InputJsonValue },
    });
    room.state = state as Prisma.JsonValue;
    return toPublicRoom(room, userId, now);
  });
}

export async function moveRoom(
  userId: string,
  roomId: string,
  action: unknown
): Promise<PublicGameRoom> {
  const now = Date.now();
  let moveError: unknown = null;
  const result = await withLockedRoom(roomId, async (tx, room) => {
    const player = requirePlayer(room, userId);
    if (room.status === "WAITING") {
      throw new GameError("The game hasn't started yet.");
    }
    // Time-based transitions first (a late quiz answer then correctly
    // hits "answers are closed"; an RPS timeout resolves before a pick).
    let current = await advanceRoom(tx, room, now);
    if (current.status === "FINISHED") {
      moveError = new GameError("This game is already finished.");
      return toPublicRoom(current, userId, now);
    }
    try {
      const nextState = applyAction(current, player, action, now);
      current = await persistState(tx, current, nextState);
    } catch (error) {
      // Persist the advance above even when the move itself is rejected:
      // capture the error and rethrow after the transaction commits.
      moveError = error;
    }
    return toPublicRoom(current, userId, now);
  });
  if (moveError) throw moveError;
  return result;
}

function applyAction(
  room: RoomRow,
  player: PlayerRow,
  action: unknown,
  now: number
): Record<string, unknown> {
  if (!action || typeof action !== "object") {
    throw new GameError("Invalid move.");
  }
  const { type } = action as { type?: unknown };
  const seat = player.seat as 0 | 1;
  const base = room.state as Record<string, unknown>;

  switch (room.game) {
    case "QUIZ": {
      if (type !== "answer") throw new GameError("Invalid move.");
      const { choice } = action as { choice?: unknown };
      const state = applyQuizAnswer(
        room.state as unknown as QuizState,
        player.userId,
        choice as number,
        now,
        room.players.length
      );
      return { ...base, ...state };
    }
    case "TIC_TAC_TOE": {
      const state = room.state as unknown as TicTacToeState;
      if (type === "place") {
        const { index } = action as { index?: unknown };
        return { ...base, ...applyTicTacToeMove(state, seat, index as number) };
      }
      if (type === "nextRound") {
        return { ...base, ...nextTicTacToeRound(state) };
      }
      throw new GameError("Invalid move.");
    }
    case "CONNECT_FOUR": {
      const state = room.state as unknown as ConnectFourState;
      if (type === "drop") {
        const { column } = action as { column?: unknown };
        return {
          ...base,
          ...applyConnectFourMove(state, seat, column as number),
        };
      }
      if (type === "nextRound") {
        return { ...base, ...nextConnectFourRound(state) };
      }
      throw new GameError("Invalid move.");
    }
    case "ROCK_PAPER_SCISSORS": {
      if (type !== "pick") throw new GameError("Invalid move.");
      const { pick } = action as { pick?: unknown };
      const state = applyRpsPick(
        room.state as unknown as RpsState,
        seat,
        pick as RpsPick,
        now
      );
      return { ...base, ...state };
    }
  }
}

export async function rematchRoom(
  userId: string,
  roomId: string
): Promise<PublicGameRoom> {
  const now = Date.now();
  const code = await freshCode();
  return withLockedRoom(roomId, async (tx, room) => {
    requirePlayer(room, userId);
    if (room.status !== "FINISHED") {
      throw new GameError("Rematch is available once the game finishes.");
    }
    const existingId = extras(room.state).rematchRoomId;
    if (existingId) {
      const existing = await loadRoom(tx, { id: existingId });
      if (existing && existing.players.some((p) => p.userId === userId)) {
        return toPublicRoom(existing, userId, now);
      }
    }

    const language = extras(room.state).language ?? "ar";
    const isQuiz = room.game === "QUIZ";
    // 1v1 games swap seats for fairness and start immediately (both
    // players are already here); quiz keeps seats and waits for the
    // (new) host to start so more friends can still join.
    const seats = room.players.map((p) => ({
      userId: p.userId,
      seat: isQuiz ? p.seat : 1 - p.seat,
    }));
    const hostId = isQuiz
      ? userId
      : (seats.find((s) => s.seat === 0)?.userId ?? userId);

    const created = (await tx.gameRoom.create({
      data: {
        code,
        game: room.game,
        hostId,
        status: isQuiz ? "WAITING" : "PLAYING",
        state: initialState(room.game, language) as Prisma.InputJsonValue,
        players: { create: seats },
      },
      include: roomInclude,
    })) as RoomRow;

    const oldState = {
      ...(room.state as Record<string, unknown>),
      rematchRoomId: created.id,
    };
    await tx.gameRoom.update({
      where: { id: room.id },
      data: { state: oldState as Prisma.InputJsonValue },
    });
    return toPublicRoom(created, userId, now);
  });
}

export interface MyRoomSummary {
  id: string;
  code: string;
  game: GameType;
  gameName: string;
  status: RoomRow["status"];
  language: QuizLanguage | null;
  playerCount: number;
  maxPlayers: number;
  isHost: boolean;
  createdAt: string;
}

export async function myRooms(userId: string): Promise<MyRoomSummary[]> {
  const now = Date.now();
  const memberships = await db.gamePlayer.findMany({
    where: {
      userId,
      room: { status: { in: ["WAITING", "PLAYING"] } },
    },
    include: { room: { include: { _count: { select: { players: true } } } } },
    orderBy: { joinedAt: "desc" },
    take: 20,
  });
  return memberships
    .filter(
      (m) =>
        m.room.status === "PLAYING" || !isRoomExpired(m.room.createdAt, now)
    )
    .map((m) => ({
      id: m.room.id,
      code: m.room.code,
      game: m.room.game,
      gameName: gameCatalogEntry(m.room.game).name,
      status: m.room.status,
      language:
        m.room.game === "QUIZ"
          ? (extras(m.room.state).language ?? "ar")
          : null,
      playerCount: m.room._count.players,
      maxPlayers: gameCatalogEntry(m.room.game).maxPlayers,
      isHost: m.room.hostId === userId,
      createdAt: m.room.createdAt.toISOString(),
    }));
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  points: number;
}

export async function leaderboard(userId: string): Promise<{
  leaders: LeaderboardEntry[];
  me: { points: number; rank: number | null };
}> {
  const [top, me] = await Promise.all([
    db.user.findMany({
      where: { points: { gt: 0 }, status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
        points: true,
      },
      orderBy: [{ points: "desc" }, { username: "asc" }],
      take: 20,
    }),
    db.user.findUnique({
      where: { id: userId },
      select: { points: true },
    }),
  ]);
  const myPoints = me?.points ?? 0;
  const rank =
    myPoints > 0
      ? (await db.user.count({
          where: { points: { gt: myPoints }, status: "ACTIVE" },
        })) + 1
      : null;
  return {
    leaders: top.map((u, i) => ({
      rank: i + 1,
      userId: u.id,
      name: u.name,
      username: u.username,
      avatarUrl: u.avatarUrl,
      points: u.points,
    })),
    me: { points: myPoints, rank },
  };
}

/** Build the client payload, stripping every secret from the state. */
export function toPublicRoom(
  room: RoomRow,
  viewerId: string,
  now: number
): PublicGameRoom {
  const me = requirePlayer(room, viewerId);
  const ex = extras(room.state);
  return {
    id: room.id,
    code: room.code,
    game: room.game,
    gameName: gameCatalogEntry(room.game).name,
    status: room.status,
    hostId: room.hostId,
    createdAt: room.createdAt.toISOString(),
    serverNow: now,
    players: room.players.map((p) => ({
      userId: p.userId,
      name: p.user.name,
      username: p.user.username,
      avatarUrl: p.user.avatarUrl,
      seat: p.seat,
      score: p.score,
      isHost: p.userId === room.hostId,
    })),
    me: { userId: viewerId, seat: me.seat, isHost: room.hostId === viewerId },
    state: toPublicState(room, viewerId),
    pointsEarned: ex.awards ?? null,
    rematchRoomId: ex.rematchRoomId ?? null,
  };
}

function winsByUser(
  room: RoomRow,
  wins: [number, number]
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of room.players) out[p.userId] = wins[p.seat] ?? 0;
  return out;
}

function userIdAtSeat(room: RoomRow, seat: number | null): string | null {
  if (seat === null) return null;
  return room.players.find((p) => p.seat === seat)?.userId ?? null;
}

function toPublicState(room: RoomRow, viewerId: string): PublicGameState {
  switch (room.game) {
    case "QUIZ": {
      const language = extras(room.state).language ?? "ar";
      if (room.status === "WAITING") {
        return {
          kind: "QUIZ",
          language,
          phase: "waiting",
          questionIndex: 0,
          totalQuestions: QUIZ_QUESTIONS_PER_GAME,
          question: null,
          deadlineAt: null,
          revealEndsAt: null,
          myAnswer: null,
          answeredCount: 0,
          correctIndex: null,
          answers: null,
        };
      }
      const state = room.state as unknown as QuizState;
      const question = state.questions[state.questionIndex];
      const revealing = state.phase !== "question";
      const revealed = state.history[state.questionIndex];
      return {
        kind: "QUIZ",
        language: state.language ?? language,
        phase: state.phase,
        questionIndex: state.questionIndex,
        totalQuestions: state.questions.length,
        question: question
          ? {
              category: question.category,
              text: question.text,
              choices: [...question.choices],
            }
          : null,
        deadlineAt: state.phase === "question" ? state.deadlineAt : null,
        revealEndsAt: state.phase === "reveal" ? state.revealEndsAt : null,
        myAnswer: state.answers[viewerId]?.choice ?? null,
        answeredCount: Object.keys(state.answers).length,
        correctIndex: revealing ? (question?.correctIndex ?? null) : null,
        answers:
          revealing && revealed
            ? Object.entries(revealed.answers).map(([userId, a]) => ({
                userId,
                choice: a.choice,
                points: a.points,
              }))
            : null,
      };
    }
    case "TIC_TAC_TOE": {
      const state = room.state as unknown as TicTacToeState;
      return {
        kind: "TIC_TAC_TOE",
        board: [...state.board],
        turnUserId:
          room.status === "PLAYING" && state.roundWinnerSeat === null
            ? userIdAtSeat(room, state.turnSeat)
            : null,
        round: state.round,
        wins: winsByUser(room, state.wins),
        draws: state.draws,
        roundWinnerId:
          state.roundWinnerSeat === "draw"
            ? "draw"
            : userIdAtSeat(room, state.roundWinnerSeat),
        winningLine: state.winningLine,
        matchWinnerId: userIdAtSeat(room, state.matchWinnerSeat),
      };
    }
    case "CONNECT_FOUR": {
      const state = room.state as unknown as ConnectFourState;
      return {
        kind: "CONNECT_FOUR",
        board: [...state.board],
        turnUserId:
          room.status === "PLAYING" && state.roundWinnerSeat === null
            ? userIdAtSeat(room, state.turnSeat)
            : null,
        round: state.round,
        wins: winsByUser(room, state.wins),
        draws: state.draws,
        roundWinnerId:
          state.roundWinnerSeat === "draw"
            ? "draw"
            : userIdAtSeat(room, state.roundWinnerSeat),
        winningCells: state.winningCells,
        matchWinnerId: userIdAtSeat(room, state.matchWinnerSeat),
      };
    }
    case "ROCK_PAPER_SCISSORS": {
      const state = room.state as unknown as RpsState;
      const mySeat = room.players.find((p) => p.userId === viewerId)?.seat ?? 0;
      const otherSeat = mySeat === 0 ? 1 : 0;
      const lastPicks: Record<string, RpsPick | null> = {};
      if (state.lastRound) {
        for (const p of room.players) {
          lastPicks[p.userId] = state.lastRound.picks[p.seat] ?? null;
        }
      }
      return {
        kind: "ROCK_PAPER_SCISSORS",
        round: state.round,
        wins: winsByUser(room, state.wins),
        myPick: state.picks[mySeat] ?? null,
        opponentPicked: (state.picks[otherSeat] ?? null) !== null,
        pickDeadlineAt: state.pickDeadlineAt,
        lastRound: state.lastRound
          ? {
              round: state.lastRound.round,
              picks: lastPicks,
              winnerId: userIdAtSeat(room, state.lastRound.winnerSeat),
              timedOut: state.lastRound.timedOut,
            }
          : null,
        matchWinnerId: userIdAtSeat(room, state.matchWinnerSeat),
      };
    }
  }
}
