import { describe, expect, it } from "vitest";
import {
  generateRoomCode,
  isRoomExpired,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_EXPIRY_MS,
} from "./code";
import { matchPoints, quizPlacementPoints } from "./points";
import {
  applyTicTacToeMove,
  createTicTacToeState,
  nextTicTacToeRound,
  ticTacToeWinner,
  type TicTacToeState,
} from "./tic-tac-toe";
import {
  applyConnectFourMove,
  connectFourWinningCells,
  createConnectFourState,
  nextConnectFourRound,
  type ConnectFourState,
} from "./connect-four";
import {
  advanceRps,
  applyRpsPick,
  createRpsState,
  rpsRoundWinner,
  RPS_PICK_TIMEOUT_MS,
} from "./rock-paper-scissors";
import {
  advanceQuiz,
  applyQuizAnswer,
  createQuizState,
  quizAnswerPoints,
  quizScores,
  QUIZ_QUESTION_MS,
  QUIZ_REVEAL_MS,
} from "./quiz";
import { QUIZ_QUESTIONS } from "./quiz-questions";

describe("room codes", () => {
  it("generates 6-char codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(6);
      expect(isValidRoomCode(code)).toBe(true);
      for (const ch of code) expect(ROOM_CODE_ALPHABET).toContain(ch);
    }
  });

  it("uses the injected randomness (deterministic)", () => {
    let n = 0;
    const code = generateRoomCode(() => n++ % ROOM_CODE_ALPHABET.length);
    expect(code).toBe(ROOM_CODE_ALPHABET.slice(0, 6));
  });

  it("normalises typed codes and rejects invalid ones", () => {
    expect(normalizeRoomCode(" k7p-x2a ")).toBe("K7PX2A");
    expect(isValidRoomCode("K7PX2A")).toBe(true);
    expect(isValidRoomCode("K7PX2")).toBe(false);
    expect(isValidRoomCode("K7PX20")).toBe(false); // 0 not in alphabet
    expect(isValidRoomCode("K7PX2O")).toBe(false); // O not in alphabet
  });

  it("expires waiting rooms after 2 hours", () => {
    const created = new Date(1_000_000);
    expect(isRoomExpired(created, 1_000_000 + ROOM_EXPIRY_MS)).toBe(false);
    expect(isRoomExpired(created, 1_000_001 + ROOM_EXPIRY_MS)).toBe(true);
  });
});

describe("points", () => {
  it("awards quiz placement points with ties sharing the better rank", () => {
    const awards = quizPlacementPoints([
      { userId: "a", score: 900 },
      { userId: "b", score: 900 },
      { userId: "c", score: 500 },
      { userId: "d", score: 100 },
      { userId: "e", score: 0 },
    ]);
    expect(awards).toEqual({ a: 50, b: 50, c: 15, d: 5, e: 5 });
  });

  it("awards match winner 20 and loser 5", () => {
    expect(matchPoints("a", ["a", "b"])).toEqual({ a: 20, b: 5 });
  });
});

describe("tic-tac-toe", () => {
  function playRoundXWins(state: TicTacToeState): TicTacToeState {
    // X takes the top row; O plays middle row. Works for either starter
    // as long as X (seat 0) moves first — only used in round 1 / odd rounds.
    let s = applyTicTacToeMove(state, 0, 0);
    s = applyTicTacToeMove(s, 1, 3);
    s = applyTicTacToeMove(s, 0, 1);
    s = applyTicTacToeMove(s, 1, 4);
    s = applyTicTacToeMove(s, 0, 2);
    return s;
  }

  it("detects wins in rows, columns and diagonals", () => {
    expect(ticTacToeWinner([0, 0, 0, null, 1, null, 1, null, null])?.seat).toBe(0);
    expect(ticTacToeWinner([1, 0, null, 1, 0, null, 1, null, null])?.seat).toBe(1);
    expect(ticTacToeWinner([0, 1, null, null, 0, 1, null, null, 0])?.line).toEqual([0, 4, 8]);
    expect(ticTacToeWinner([1, null, 0, null, 0, 1, 0, null, 1])?.line).toEqual([2, 4, 6]);
    expect(ticTacToeWinner(Array(9).fill(null))).toBeNull();
  });

  it("enforces turn order and occupied cells", () => {
    const s = createTicTacToeState();
    expect(() => applyTicTacToeMove(s, 1, 0)).toThrow("not your turn");
    const s2 = applyTicTacToeMove(s, 0, 4);
    expect(() => applyTicTacToeMove(s2, 1, 4)).toThrow("already taken");
    expect(() => applyTicTacToeMove(s2, 1, 9)).toThrow("Invalid cell");
  });

  it("detects a draw", () => {
    let s = createTicTacToeState();
    // X O X / X O O / O X X — full board, no winner.
    const moves: [0 | 1, number][] = [
      [0, 0], [1, 1], [0, 2], [1, 4], [0, 3], [1, 5], [0, 7], [1, 6], [0, 8],
    ];
    for (const [seat, index] of moves) s = applyTicTacToeMove(s, seat, index);
    expect(s.roundWinnerSeat).toBe("draw");
    expect(s.draws).toBe(1);
    expect(s.matchWinnerSeat).toBeNull();
  });

  it("first to 3 round wins takes the match, starter alternates", () => {
    let s = playRoundXWins(createTicTacToeState());
    expect(s.wins).toEqual([1, 0]);
    s = nextTicTacToeRound(s);
    expect(s.starterSeat).toBe(1);
    expect(s.turnSeat).toBe(1);
    // Round 2: O starts, X still wins the top row.
    s = applyTicTacToeMove(s, 1, 3);
    s = applyTicTacToeMove(s, 0, 0);
    s = applyTicTacToeMove(s, 1, 4);
    s = applyTicTacToeMove(s, 0, 1);
    s = applyTicTacToeMove(s, 1, 6);
    s = applyTicTacToeMove(s, 0, 2);
    expect(s.wins).toEqual([2, 0]);
    s = nextTicTacToeRound(s);
    s = playRoundXWins(s);
    expect(s.matchWinnerSeat).toBe(0);
    expect(() => applyTicTacToeMove(s, 1, 8)).toThrow("finished");
    expect(() => nextTicTacToeRound(s)).toThrow("finished");
  });
});

describe("connect four", () => {
  function dropSeq(
    state: ConnectFourState,
    moves: [0 | 1, number][]
  ): ConnectFourState {
    let s = state;
    for (const [seat, col] of moves) s = applyConnectFourMove(s, seat, col);
    return s;
  }

  it("discs fall to the lowest free cell and full columns reject", () => {
    let s = createConnectFourState();
    s = applyConnectFourMove(s, 0, 3);
    expect(s.board[5 * 7 + 3]).toBe(0);
    s = applyConnectFourMove(s, 1, 3);
    expect(s.board[4 * 7 + 3]).toBe(1);
    // Fill column 0 with alternating discs (no win), then try once more.
    let t = createConnectFourState();
    t = dropSeq(t, [[0, 0], [1, 0], [0, 0], [1, 0], [0, 0], [1, 0]]);
    expect(() => applyConnectFourMove(t, 0, 0)).toThrow("full");
    expect(() => applyConnectFourMove(t, 0, 7)).toThrow("Invalid column");
    expect(() => applyConnectFourMove(createConnectFourState(), 1, 0)).toThrow(
      "not your turn"
    );
  });

  it("detects horizontal, vertical and both diagonal wins", () => {
    // Horizontal: seat 0 bottom row cols 0-3.
    let s = dropSeq(createConnectFourState(), [
      [0, 0], [1, 6], [0, 1], [1, 6], [0, 2], [1, 5], [0, 3],
    ]);
    expect(s.roundWinnerSeat).toBe(0);
    expect(s.winningCells).toEqual([35, 36, 37, 38]);

    // Vertical: seat 1 stacks column 2.
    s = dropSeq(createConnectFourState(), [
      [0, 0], [1, 2], [0, 1], [1, 2], [0, 0], [1, 2], [0, 1], [1, 2],
    ]);
    expect(s.roundWinnerSeat).toBe(1);
    expect(s.winningCells).toEqual([16, 23, 30, 37]);

    // Diagonal up-right for seat 0: (5,0) (4,1) (3,2) (2,3), with
    // support discs underneath (seat 0 also supports column 3 so seat 1
    // doesn't complete a vertical four there first).
    s = dropSeq(createConnectFourState(), [
      [0, 0], [1, 1], [0, 1], [1, 2], [0, 3], [1, 2], [0, 2],
      [1, 3], [0, 6], [1, 3], [0, 6], [1, 6], [0, 3],
    ]);
    expect(s.roundWinnerSeat).toBe(0);
    expect(s.winningCells).toEqual([17, 23, 29, 35]);

    // Diagonal down-right check via the pure helper.
    const board = Array(42).fill(null) as (0 | 1 | null)[];
    board[0 * 7 + 0] = 1;
    board[1 * 7 + 1] = 1;
    board[2 * 7 + 2] = 1;
    board[3 * 7 + 3] = 1;
    expect(connectFourWinningCells(board, 3, 3, 1)).toEqual([0, 8, 16, 24]);
  });

  it("detects a draw on a full board with no four in a row", () => {
    // Pattern with runs of at most 2 in every direction:
    // rows alternate 0011001 / 1100110 style blocks.
    const pattern = [
      0, 0, 1, 1, 0, 0, 1,
      1, 1, 0, 0, 1, 1, 0,
      0, 0, 1, 1, 0, 0, 1,
      1, 1, 0, 0, 1, 1, 0,
      0, 0, 1, 1, 0, 0, 1,
      1, 1, 0, 0, 1, 1, 0,
    ] as (0 | 1)[];
    // No cell completes four:
    for (let i = 0; i < 42; i++) {
      const row = Math.floor(i / 7);
      const col = i % 7;
      expect(connectFourWinningCells(pattern, row, col, pattern[i])).toBeNull();
    }
    // Fill the board legally: drop column by column from the bottom row
    // up is impossible with alternating turns for arbitrary patterns, so
    // verify the draw branch with a nearly-full state instead.
    const almost: ConnectFourState = {
      ...createConnectFourState(),
      board: pattern.map((v, i) => (i === 0 ? null : v)),
      turnSeat: pattern[0],
    };
    const done = applyConnectFourMove(almost, pattern[0], 0);
    expect(done.roundWinnerSeat).toBe("draw");
    expect(done.draws).toBe(1);
  });

  it("first to 2 round wins takes the match", () => {
    const winRound = (s: ConnectFourState, starter: 0 | 1) => {
      // Seat 0 builds a horizontal four on the bottom row.
      const other = (1 - starter) as 0 | 1;
      const seq: [0 | 1, number][] =
        starter === 0
          ? [[0, 0], [1, 6], [0, 1], [1, 6], [0, 2], [1, 5], [0, 3]]
          : [[1, 6], [0, 0], [1, 6], [0, 1], [1, 5], [0, 2], [1, 5], [0, 3]];
      void other;
      return dropSeq(s, seq);
    };
    let s = winRound(createConnectFourState(), 0);
    expect(s.wins).toEqual([1, 0]);
    expect(s.matchWinnerSeat).toBeNull();
    s = nextConnectFourRound(s);
    expect(s.starterSeat).toBe(1);
    s = winRound(s, 1);
    expect(s.wins).toEqual([2, 0]);
    expect(s.matchWinnerSeat).toBe(0);
  });
});

describe("rock paper scissors", () => {
  it("knows who beats whom", () => {
    expect(rpsRoundWinner("rock", "scissors")).toBe(0);
    expect(rpsRoundWinner("scissors", "paper")).toBe(0);
    expect(rpsRoundWinner("paper", "rock")).toBe(0);
    expect(rpsRoundWinner("scissors", "rock")).toBe(1);
    expect(rpsRoundWinner("rock", "rock")).toBeNull();
  });

  it("reveals only when both picked, draws replay, first to 3 wins", () => {
    let s = createRpsState();
    s = applyRpsPick(s, 0, "rock", 1000);
    expect(s.lastRound).toBeNull();
    expect(s.pickDeadlineAt).toBe(1000 + RPS_PICK_TIMEOUT_MS);
    expect(() => applyRpsPick(s, 0, "paper", 2000)).toThrow("already picked");
    s = applyRpsPick(s, 1, "scissors", 3000);
    expect(s.wins).toEqual([1, 0]);
    expect(s.round).toBe(2);
    expect(s.lastRound?.winnerSeat).toBe(0);
    // Draw: round advances, wins unchanged.
    s = applyRpsPick(s, 0, "paper", 4000);
    s = applyRpsPick(s, 1, "paper", 5000);
    expect(s.wins).toEqual([1, 0]);
    expect(s.lastRound?.winnerSeat).toBeNull();
    // Two more wins for seat 0 → match.
    s = applyRpsPick(s, 1, "rock", 6000);
    s = applyRpsPick(s, 0, "paper", 7000);
    s = applyRpsPick(s, 0, "scissors", 8000);
    s = applyRpsPick(s, 1, "paper", 9000);
    expect(s.wins).toEqual([3, 0]);
    expect(s.matchWinnerSeat).toBe(0);
    expect(() => applyRpsPick(s, 1, "rock", 10000)).toThrow("finished");
  });

  it("timeout: the only player who picked wins the round", () => {
    let s = createRpsState();
    s = applyRpsPick(s, 1, "paper", 0);
    const early = advanceRps(s, RPS_PICK_TIMEOUT_MS);
    expect(early.changed).toBe(false);
    const late = advanceRps(s, RPS_PICK_TIMEOUT_MS + 1);
    expect(late.changed).toBe(true);
    expect(late.state.wins).toEqual([0, 1]);
    expect(late.state.lastRound?.timedOut).toBe(true);
    expect(late.state.lastRound?.picks).toEqual([null, "paper"]);
    s = late.state;
    expect(s.round).toBe(2);
  });
});

describe("quiz banks", () => {
  it("has at least 40 questions per language, 4 choices each", () => {
    for (const lang of ["ar", "fr", "en"] as const) {
      const bank = QUIZ_QUESTIONS[lang];
      expect(bank.length).toBeGreaterThanOrEqual(40);
      for (const q of bank) {
        expect(q.text.length).toBeGreaterThan(3);
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThanOrEqual(3);
        expect(q.category.length).toBeGreaterThan(0);
      }
    }
  });

  it("Arabic bank is actually Arabic, French/English are not", () => {
    const arabic = /[\u0600-\u06FF]/;
    for (const q of QUIZ_QUESTIONS.ar) expect(arabic.test(q.text)).toBe(true);
    for (const q of QUIZ_QUESTIONS.fr) expect(arabic.test(q.text)).toBe(false);
    for (const q of QUIZ_QUESTIONS.en) expect(arabic.test(q.text)).toBe(false);
  });
});

describe("quiz logic", () => {
  const seededRng = () => {
    let seed = 42;
    return () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
  };

  it("creates a 10-question game in the chosen language", () => {
    for (const lang of ["ar", "fr", "en"] as const) {
      const state = createQuizState(lang, 1000, seededRng());
      expect(state.language).toBe(lang);
      expect(state.questions).toHaveLength(10);
      const bankTexts = new Set(QUIZ_QUESTIONS[lang].map((q) => q.text));
      for (const q of state.questions) {
        expect(bankTexts.has(q.text)).toBe(true);
        expect(q.choices).toHaveLength(4);
      }
      expect(state.deadlineAt).toBe(1000 + QUIZ_QUESTION_MS);
    }
  });

  it("scores correct answers 100 + speed bonus, wrong answers 0", () => {
    expect(quizAnswerPoints(false, 0, 0, QUIZ_QUESTION_MS)).toBe(0);
    expect(quizAnswerPoints(true, 0, 0, QUIZ_QUESTION_MS)).toBe(150);
    expect(quizAnswerPoints(true, QUIZ_QUESTION_MS, 0, QUIZ_QUESTION_MS)).toBe(100);
    expect(quizAnswerPoints(true, QUIZ_QUESTION_MS / 2, 0, QUIZ_QUESTION_MS)).toBe(125);
  });

  it("rejects late, duplicate and invalid answers", () => {
    const state = createQuizState("fr", 0, seededRng());
    expect(() =>
      applyQuizAnswer(state, "a", 0, QUIZ_QUESTION_MS + 1, 2)
    ).toThrow("Too late");
    expect(() => applyQuizAnswer(state, "a", 4, 1000, 2)).toThrow("Invalid");
    const answered = applyQuizAnswer(state, "a", 0, 1000, 2);
    expect(() => applyQuizAnswer(answered, "a", 1, 2000, 2)).toThrow(
      "already answered"
    );
  });

  it("reveals early when everyone answered, then advances by time", () => {
    let state = createQuizState("en", 0, seededRng());
    const correct = state.questions[0].correctIndex;
    state = applyQuizAnswer(state, "a", correct, 1000, 2);
    expect(state.phase).toBe("question");
    state = applyQuizAnswer(state, "b", (correct + 1) % 4, 2000, 2);
    expect(state.phase).toBe("reveal");
    expect(state.revealEndsAt).toBe(2000 + QUIZ_REVEAL_MS);
    expect(quizScores(state)["a"]).toBeGreaterThan(100);
    expect(quizScores(state)["b"] ?? 0).toBe(0);

    const early = advanceQuiz(state, 2000 + QUIZ_REVEAL_MS - 1);
    expect(early.changed).toBe(false);
    const next = advanceQuiz(state, 2000 + QUIZ_REVEAL_MS);
    expect(next.changed).toBe(true);
    expect(next.state.phase).toBe("question");
    expect(next.state.questionIndex).toBe(1);
    expect(next.state.answers).toEqual({});
  });

  it("deadline forces reveal; last reveal finishes the quiz", () => {
    let state = createQuizState("ar", 0, seededRng());
    // Nobody answers question 1; deadline passes.
    const revealed = advanceQuiz(state, QUIZ_QUESTION_MS + 1);
    expect(revealed.state.phase).toBe("reveal");
    state = revealed.state;
    // Fast-forward through the remaining questions unanswered.
    let now = QUIZ_QUESTION_MS + 1;
    for (let i = 0; i < 30 && state.phase !== "finished"; i++) {
      now += QUIZ_QUESTION_MS + QUIZ_REVEAL_MS;
      state = advanceQuiz(state, now).state;
    }
    expect(state.phase).toBe("finished");
    expect(state.history).toHaveLength(10);
  });
});
