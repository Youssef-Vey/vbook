/**
 * Shared types + catalog for the Games section.
 *
 * This file is pure (no DB, no secrets) so both server code and client
 * components can import it. The quiz question banks deliberately live in
 * quiz-questions.ts and are only imported by server code, so correct
 * answers never ship in a client bundle.
 */

export type GameType =
  | "QUIZ"
  | "TIC_TAC_TOE"
  | "CONNECT_FOUR"
  | "ROCK_PAPER_SCISSORS";

export type GameRoomStatus = "WAITING" | "PLAYING" | "FINISHED";

/** Language the host picks for a Quiz Battle room. */
export type QuizLanguage = "ar" | "fr" | "en";

export const QUIZ_LANGUAGES: { code: QuizLanguage; label: string }[] = [
  { code: "ar", label: "العربية" },
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
];

export function isQuizLanguage(value: unknown): value is QuizLanguage {
  return value === "ar" || value === "fr" || value === "en";
}

export function quizLanguageLabel(code: QuizLanguage): string {
  return QUIZ_LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

export interface GameCatalogEntry {
  type: GameType;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  playersLabel: string;
}

export const GAME_CATALOG: GameCatalogEntry[] = [
  {
    type: "QUIZ",
    name: "Quiz Battle",
    description:
      "10 questions, 15 seconds each. Answer fast, score big, top the podium. In Arabic, French or English.",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 players",
  },
  {
    type: "TIC_TAC_TOE",
    name: "Tic-Tac-Toe",
    description: "The classic X and O duel. First to win 3 rounds takes the match.",
    minPlayers: 2,
    maxPlayers: 2,
    playersLabel: "1 vs 1",
  },
  {
    type: "CONNECT_FOUR",
    name: "Connect 4",
    description: "Drop your discs and line up four in a row. First to win 2 rounds.",
    minPlayers: 2,
    maxPlayers: 2,
    playersLabel: "1 vs 1",
  },
  {
    type: "ROCK_PAPER_SCISSORS",
    name: "Rock Paper Scissors",
    description: "Pick in secret, reveal together. Best of 5 rounds wins.",
    minPlayers: 2,
    maxPlayers: 2,
    playersLabel: "1 vs 1",
  },
];

export function gameCatalogEntry(type: GameType): GameCatalogEntry {
  const entry = GAME_CATALOG.find((g) => g.type === type);
  if (!entry) throw new Error(`Unknown game type: ${type}`);
  return entry;
}

export function isGameType(value: unknown): value is GameType {
  return GAME_CATALOG.some((g) => g.type === value);
}

/** A player as sent to clients (never includes email/password fields). */
export interface PublicGamePlayer {
  userId: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  seat: number;
  /** In-game score: quiz points, or rounds won in board/RPS games. */
  score: number;
  isHost: boolean;
}

export interface QuizPublicState {
  kind: "QUIZ";
  language: QuizLanguage;
  phase: "waiting" | "question" | "reveal" | "finished";
  questionIndex: number;
  totalQuestions: number;
  /** Current question; null while waiting. Never carries the answer. */
  question: { category: string; text: string; choices: string[] } | null;
  /** Epoch ms deadlines (server clock); compare against serverNow. */
  deadlineAt: number | null;
  revealEndsAt: number | null;
  /** My chosen answer for the current question, if any. */
  myAnswer: number | null;
  answeredCount: number;
  /** Only set during reveal/finished. */
  correctIndex: number | null;
  /** Per-player answers, only during reveal/finished. */
  answers: { userId: string; choice: number; points: number }[] | null;
}

export interface TicTacToePublicState {
  kind: "TIC_TAC_TOE";
  /** 9 cells, row-major; seat number or null. Seat 0 = X, seat 1 = O. */
  board: (0 | 1 | null)[];
  turnUserId: string | null;
  round: number;
  wins: Record<string, number>;
  draws: number;
  roundWinnerId: string | "draw" | null;
  winningLine: number[] | null;
  matchWinnerId: string | null;
}

export interface ConnectFourPublicState {
  kind: "CONNECT_FOUR";
  /** 42 cells, row-major from the top row; seat number or null. */
  board: (0 | 1 | null)[];
  turnUserId: string | null;
  round: number;
  wins: Record<string, number>;
  draws: number;
  roundWinnerId: string | "draw" | null;
  winningCells: number[] | null;
  matchWinnerId: string | null;
}

export type RpsPick = "rock" | "paper" | "scissors";

export interface RpsPublicState {
  kind: "ROCK_PAPER_SCISSORS";
  round: number;
  wins: Record<string, number>;
  /** My secret pick this round (only ever my own). */
  myPick: RpsPick | null;
  /** Whether the opponent has picked — never WHAT they picked. */
  opponentPicked: boolean;
  /** Epoch ms: if only one player picked by then, they win the round. */
  pickDeadlineAt: number | null;
  lastRound: {
    round: number;
    picks: Record<string, RpsPick | null>;
    winnerId: string | null;
    timedOut: boolean;
  } | null;
  matchWinnerId: string | null;
}

export type PublicGameState =
  | QuizPublicState
  | TicTacToePublicState
  | ConnectFourPublicState
  | RpsPublicState;

/** Full room payload returned by the games APIs (polling + mutations). */
export interface PublicGameRoom {
  id: string;
  code: string;
  game: GameType;
  gameName: string;
  status: GameRoomStatus;
  hostId: string;
  createdAt: string;
  /** Server clock (epoch ms) so clients can sync countdowns. */
  serverNow: number;
  players: PublicGamePlayer[];
  me: { userId: string; seat: number; isHost: boolean };
  state: PublicGameState;
  /** User.points earned from this room, set once it finishes. */
  pointsEarned: Record<string, number> | null;
  /** Set when someone created a rematch room from this finished room. */
  rematchRoomId: string | null;
}
