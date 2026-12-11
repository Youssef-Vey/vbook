import { GameError } from "./errors";

/**
 * Tic-Tac-Toe (Morpion), 1v1. Seat 0 plays X and starts round 1; the
 * starting seat alternates every round. First to win 3 rounds takes the
 * match (and the points). Pure logic — the room service owns persistence.
 */

export const TTT_WIN_TARGET = 3;

export type TttCell = 0 | 1 | null;

export interface TicTacToeState {
  board: TttCell[];
  turnSeat: 0 | 1;
  starterSeat: 0 | 1;
  round: number;
  wins: [number, number];
  draws: number;
  roundWinnerSeat: 0 | 1 | "draw" | null;
  winningLine: number[] | null;
  matchWinnerSeat: 0 | 1 | null;
}

const LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createTicTacToeState(): TicTacToeState {
  return {
    board: Array<TttCell>(9).fill(null),
    turnSeat: 0,
    starterSeat: 0,
    round: 1,
    wins: [0, 0],
    draws: 0,
    roundWinnerSeat: null,
    winningLine: null,
    matchWinnerSeat: null,
  };
}

/** Winning seat + line for a board, or null when nobody has won (yet). */
export function ticTacToeWinner(
  board: TttCell[]
): { seat: 0 | 1; line: number[] } | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[b] === board[c]) {
      return { seat: board[a] as 0 | 1, line };
    }
  }
  return null;
}

function clone(state: TicTacToeState): TicTacToeState {
  return {
    ...state,
    board: [...state.board],
    wins: [...state.wins] as [number, number],
    winningLine: state.winningLine ? [...state.winningLine] : null,
  };
}

/** Place the current player's mark. Throws GameError on illegal moves. */
export function applyTicTacToeMove(
  state: TicTacToeState,
  seat: 0 | 1,
  index: number
): TicTacToeState {
  if (state.matchWinnerSeat !== null) {
    throw new GameError("This match is already finished.");
  }
  if (state.roundWinnerSeat !== null) {
    throw new GameError("This round is over — start the next round.");
  }
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new GameError("Invalid cell.");
  }
  if (seat !== state.turnSeat) {
    throw new GameError("It's not your turn.");
  }
  if (state.board[index] !== null) {
    throw new GameError("That cell is already taken.");
  }

  const next = clone(state);
  next.board[index] = seat;

  const winner = ticTacToeWinner(next.board);
  if (winner) {
    next.roundWinnerSeat = winner.seat;
    next.winningLine = winner.line;
    next.wins[winner.seat] += 1;
    if (next.wins[winner.seat] >= TTT_WIN_TARGET) {
      next.matchWinnerSeat = winner.seat;
    }
    return next;
  }
  if (next.board.every((cell) => cell !== null)) {
    next.roundWinnerSeat = "draw";
    next.draws += 1;
    return next;
  }
  next.turnSeat = seat === 0 ? 1 : 0;
  return next;
}

/** Start the next round after a win/draw. Starter alternates each round. */
export function nextTicTacToeRound(state: TicTacToeState): TicTacToeState {
  if (state.matchWinnerSeat !== null) {
    throw new GameError("This match is already finished.");
  }
  if (state.roundWinnerSeat === null) {
    throw new GameError("The round is still in progress.");
  }
  const starterSeat = state.starterSeat === 0 ? 1 : 0;
  return {
    ...clone(state),
    board: Array<TttCell>(9).fill(null),
    starterSeat,
    turnSeat: starterSeat,
    round: state.round + 1,
    roundWinnerSeat: null,
    winningLine: null,
  };
}
