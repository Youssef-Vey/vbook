import { GameError } from "./errors";

/**
 * Connect 4 (Puissance 4), 1v1 on a 7×6 grid. Seat 0 drops first in
 * round 1; the starting seat alternates every round. First to win 2
 * rounds takes the match (a single game already takes a few minutes).
 * Pure logic — the room service owns persistence.
 *
 * Board is a flat array of 42 cells, row-major from the TOP row:
 * index = row * 7 + column, row 0 at the top, row 5 at the bottom.
 */

export const C4_COLS = 7;
export const C4_ROWS = 6;
export const C4_WIN_TARGET = 2;

export type C4Cell = 0 | 1 | null;

export interface ConnectFourState {
  board: C4Cell[];
  turnSeat: 0 | 1;
  starterSeat: 0 | 1;
  round: number;
  wins: [number, number];
  draws: number;
  roundWinnerSeat: 0 | 1 | "draw" | null;
  winningCells: number[] | null;
  matchWinnerSeat: 0 | 1 | null;
}

export function createConnectFourState(): ConnectFourState {
  return {
    board: Array<C4Cell>(C4_COLS * C4_ROWS).fill(null),
    turnSeat: 0,
    starterSeat: 0,
    round: 1,
    wins: [0, 0],
    draws: 0,
    roundWinnerSeat: null,
    winningCells: null,
    matchWinnerSeat: null,
  };
}

function clone(state: ConnectFourState): ConnectFourState {
  return {
    ...state,
    board: [...state.board],
    wins: [...state.wins] as [number, number],
    winningCells: state.winningCells ? [...state.winningCells] : null,
  };
}

/** Lowest empty row in a column, or -1 when the column is full. */
export function connectFourDropRow(board: C4Cell[], column: number): number {
  for (let row = C4_ROWS - 1; row >= 0; row--) {
    if (board[row * C4_COLS + column] === null) return row;
  }
  return -1;
}

const DIRECTIONS: [number, number][] = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal down-right
  [1, -1], // diagonal down-left
];

/**
 * The 4 winning cells through (row, column) for `seat`, or null.
 * Checks all four directions, counting both ways from the placed disc.
 */
export function connectFourWinningCells(
  board: C4Cell[],
  row: number,
  column: number,
  seat: 0 | 1
): number[] | null {
  for (const [dr, dc] of DIRECTIONS) {
    const cells = [row * C4_COLS + column];
    for (const sign of [1, -1] as const) {
      let r = row + dr * sign;
      let c = column + dc * sign;
      while (
        r >= 0 &&
        r < C4_ROWS &&
        c >= 0 &&
        c < C4_COLS &&
        board[r * C4_COLS + c] === seat
      ) {
        cells.push(r * C4_COLS + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (cells.length >= 4) return cells.slice(0, 4).sort((a, b) => a - b);
  }
  return null;
}

/** Drop the current player's disc into a column. Throws on illegal moves. */
export function applyConnectFourMove(
  state: ConnectFourState,
  seat: 0 | 1,
  column: number
): ConnectFourState {
  if (state.matchWinnerSeat !== null) {
    throw new GameError("This match is already finished.");
  }
  if (state.roundWinnerSeat !== null) {
    throw new GameError("This round is over — start the next round.");
  }
  if (!Number.isInteger(column) || column < 0 || column >= C4_COLS) {
    throw new GameError("Invalid column.");
  }
  if (seat !== state.turnSeat) {
    throw new GameError("It's not your turn.");
  }
  const row = connectFourDropRow(state.board, column);
  if (row === -1) {
    throw new GameError("That column is full.");
  }

  const next = clone(state);
  next.board[row * C4_COLS + column] = seat;

  const winning = connectFourWinningCells(next.board, row, column, seat);
  if (winning) {
    next.roundWinnerSeat = seat;
    next.winningCells = winning;
    next.wins[seat] += 1;
    if (next.wins[seat] >= C4_WIN_TARGET) {
      next.matchWinnerSeat = seat;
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
export function nextConnectFourRound(
  state: ConnectFourState
): ConnectFourState {
  if (state.matchWinnerSeat !== null) {
    throw new GameError("This match is already finished.");
  }
  if (state.roundWinnerSeat === null) {
    throw new GameError("The round is still in progress.");
  }
  const starterSeat = state.starterSeat === 0 ? 1 : 0;
  return {
    ...clone(state),
    board: Array<C4Cell>(C4_COLS * C4_ROWS).fill(null),
    starterSeat,
    turnSeat: starterSeat,
    round: state.round + 1,
    roundWinnerSeat: null,
    winningCells: null,
  };
}
