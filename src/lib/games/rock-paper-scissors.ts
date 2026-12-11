import { GameError } from "./errors";
import type { RpsPick } from "./types";

/**
 * Rock Paper Scissors (Pierre-Feuille-Ciseaux), 1v1, best of 5 rounds
 * (first to 3 round wins; drawn rounds are replayed and don't count).
 *
 * Both players pick in secret; the round reveals when both have picked.
 * Timeout rule: the first pick starts a 20-second clock — if the other
 * player still hasn't picked when it runs out, the player who picked
 * wins the round. The deadline is enforced lazily by advanceRps() on
 * every room read/move (polling sync, no sockets).
 */

export const RPS_WIN_TARGET = 3;
export const RPS_PICK_TIMEOUT_MS = 20_000;

export interface RpsLastRound {
  round: number;
  picks: [RpsPick | null, RpsPick | null];
  winnerSeat: 0 | 1 | null;
  timedOut: boolean;
}

export interface RpsState {
  round: number;
  wins: [number, number];
  /** Secret picks for the current round — stripped from public state. */
  picks: [RpsPick | null, RpsPick | null];
  pickDeadlineAt: number | null;
  lastRound: RpsLastRound | null;
  matchWinnerSeat: 0 | 1 | null;
}

export function createRpsState(): RpsState {
  return {
    round: 1,
    wins: [0, 0],
    picks: [null, null],
    pickDeadlineAt: null,
    lastRound: null,
    matchWinnerSeat: null,
  };
}

const BEATS: Record<RpsPick, RpsPick> = {
  rock: "scissors",
  scissors: "paper",
  paper: "rock",
};

/** 0 = seat 0 wins, 1 = seat 1 wins, null = draw. */
export function rpsRoundWinner(a: RpsPick, b: RpsPick): 0 | 1 | null {
  if (a === b) return null;
  return BEATS[a] === b ? 0 : 1;
}

function clone(state: RpsState): RpsState {
  return {
    ...state,
    wins: [...state.wins] as [number, number],
    picks: [...state.picks] as [RpsPick | null, RpsPick | null],
    lastRound: state.lastRound
      ? {
          ...state.lastRound,
          picks: [...state.lastRound.picks] as [
            RpsPick | null,
            RpsPick | null,
          ],
        }
      : null,
  };
}

/** Record the outcome of a round and move to the next one (or finish). */
function resolveRound(
  state: RpsState,
  winnerSeat: 0 | 1 | null,
  timedOut: boolean
): RpsState {
  const next = clone(state);
  next.lastRound = {
    round: state.round,
    picks: [...state.picks] as [RpsPick | null, RpsPick | null],
    winnerSeat,
    timedOut,
  };
  if (winnerSeat !== null) {
    next.wins[winnerSeat] += 1;
    if (next.wins[winnerSeat] >= RPS_WIN_TARGET) {
      next.matchWinnerSeat = winnerSeat;
    }
  }
  next.picks = [null, null];
  next.pickDeadlineAt = null;
  if (next.matchWinnerSeat === null) {
    next.round = state.round + 1;
  }
  return next;
}

/** Make a secret pick. Resolves the round when both players have picked. */
export function applyRpsPick(
  state: RpsState,
  seat: 0 | 1,
  pick: RpsPick,
  now: number
): RpsState {
  if (state.matchWinnerSeat !== null) {
    throw new GameError("This match is already finished.");
  }
  if (pick !== "rock" && pick !== "paper" && pick !== "scissors") {
    throw new GameError("Invalid pick.");
  }
  if (state.picks[seat] !== null) {
    throw new GameError("You already picked for this round.");
  }
  const next = clone(state);
  next.picks[seat] = pick;
  const [a, b] = next.picks;
  if (a !== null && b !== null) {
    return resolveRound(next, rpsRoundWinner(a, b), false);
  }
  // First pick of the round starts the timeout clock.
  next.pickDeadlineAt = now + RPS_PICK_TIMEOUT_MS;
  return next;
}

/**
 * Apply the pick timeout if it has passed. Returns the (possibly
 * unchanged) state plus whether anything changed.
 */
export function advanceRps(
  state: RpsState,
  now: number
): { state: RpsState; changed: boolean } {
  if (
    state.matchWinnerSeat !== null ||
    state.pickDeadlineAt === null ||
    now <= state.pickDeadlineAt
  ) {
    return { state, changed: false };
  }
  const [a, b] = state.picks;
  if (a !== null && b === null) {
    return { state: resolveRound(state, 0, true), changed: true };
  }
  if (b !== null && a === null) {
    return { state: resolveRound(state, 1, true), changed: true };
  }
  // Both picked (should have resolved already) or neither: just clear
  // the stale deadline.
  const next = clone(state);
  next.pickDeadlineAt = null;
  return { state: next, changed: true };
}
