import { GameError } from "./errors";
import { QUIZ_QUESTIONS, type QuizQuestion } from "./quiz-questions";
import type { QuizLanguage } from "./types";

/**
 * Quiz Battle, 2–8 players. 10 questions in the host's chosen language
 * (Arabic / French / English), 15 seconds per question, then a 5-second
 * reveal, advancing automatically by server time. Clients poll the room
 * state; every read/move lazily advances the phase when a deadline has
 * passed, so no sockets or timers are needed.
 *
 * Scoring: a correct answer is worth 100 points + a speed bonus of up
 * to 50 (proportional to the time left). Wrong or missing answers: 0.
 * Answers after the deadline are rejected.
 *
 * The internal state holds the correct indexes; the public state built
 * in service.ts strips them until the reveal.
 */

export const QUIZ_QUESTIONS_PER_GAME = 10;
export const QUIZ_QUESTION_MS = 15_000;
export const QUIZ_REVEAL_MS = 5_000;
export const QUIZ_CORRECT_POINTS = 100;
export const QUIZ_MAX_SPEED_BONUS = 50;

export interface QuizAnswer {
  choice: number;
  /** Epoch ms when the server received the answer. */
  at: number;
  points: number;
}

export interface QuizState {
  language: QuizLanguage;
  phase: "question" | "reveal" | "finished";
  /** Shuffled questions with shuffled choices (server-only answers). */
  questions: QuizQuestion[];
  questionIndex: number;
  questionStartedAt: number;
  deadlineAt: number;
  revealEndsAt: number | null;
  /** Answers for the current question, keyed by userId. */
  answers: Record<string, QuizAnswer>;
  /** Revealed questions, for scoring + the reveal screen. */
  history: { correctIndex: number; answers: Record<string, QuizAnswer> }[];
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Points for one answer: 0 when wrong, else 100 + speed bonus (≤50). */
export function quizAnswerPoints(
  correct: boolean,
  answeredAt: number,
  questionStartedAt: number,
  deadlineAt: number
): number {
  if (!correct) return 0;
  const total = Math.max(1, deadlineAt - questionStartedAt);
  const remaining = Math.min(total, Math.max(0, deadlineAt - answeredAt));
  return (
    QUIZ_CORRECT_POINTS +
    Math.round((QUIZ_MAX_SPEED_BONUS * remaining) / total)
  );
}

export function createQuizState(
  language: QuizLanguage,
  now: number,
  rng: () => number = Math.random,
  bank: QuizQuestion[] = QUIZ_QUESTIONS[language]
): QuizState {
  const picked = shuffled(bank, rng).slice(0, QUIZ_QUESTIONS_PER_GAME);
  const questions = picked.map((q) => {
    const order = shuffled([0, 1, 2, 3], rng);
    return {
      category: q.category,
      text: q.text,
      choices: order.map((i) => q.choices[i]) as QuizQuestion["choices"],
      correctIndex: order.indexOf(q.correctIndex),
    };
  });
  return {
    language,
    phase: "question",
    questions,
    questionIndex: 0,
    questionStartedAt: now,
    deadlineAt: now + QUIZ_QUESTION_MS,
    revealEndsAt: null,
    answers: {},
    history: [],
  };
}

function clone(state: QuizState): QuizState {
  return {
    ...state,
    answers: { ...state.answers },
    history: [...state.history],
  };
}

/** Move question → reveal, recording the answers in history. */
function toReveal(state: QuizState, now: number): QuizState {
  const next = clone(state);
  const question = state.questions[state.questionIndex];
  next.history = [
    ...state.history,
    { correctIndex: question.correctIndex, answers: { ...state.answers } },
  ];
  next.phase = "reveal";
  next.revealEndsAt = now + QUIZ_REVEAL_MS;
  return next;
}

/**
 * Record a player's answer. When everyone has answered, the reveal
 * starts immediately instead of waiting for the deadline.
 */
export function applyQuizAnswer(
  state: QuizState,
  userId: string,
  choice: number,
  now: number,
  playerCount: number
): QuizState {
  if (state.phase === "finished") {
    throw new GameError("This quiz is already finished.");
  }
  if (state.phase !== "question") {
    throw new GameError("Answers are closed for this question.");
  }
  if (now > state.deadlineAt) {
    throw new GameError("Too late — time is up for this question.");
  }
  if (!Number.isInteger(choice) || choice < 0 || choice > 3) {
    throw new GameError("Invalid answer.");
  }
  if (state.answers[userId]) {
    throw new GameError("You already answered this question.");
  }
  const question = state.questions[state.questionIndex];
  const next = clone(state);
  next.answers[userId] = {
    choice,
    at: now,
    points: quizAnswerPoints(
      choice === question.correctIndex,
      now,
      state.questionStartedAt,
      state.deadlineAt
    ),
  };
  if (Object.keys(next.answers).length >= playerCount) {
    return toReveal(next, now);
  }
  return next;
}

/**
 * Advance time-based phases. One step per call is enough: a reveal that
 * starts late still gets its full 5 seconds from when it is observed,
 * and the next question's clock starts when it is observed, so a slow
 * poller never skips a question.
 */
export function advanceQuiz(
  state: QuizState,
  now: number
): { state: QuizState; changed: boolean } {
  if (state.phase === "question" && now > state.deadlineAt) {
    return { state: toReveal(state, now), changed: true };
  }
  if (
    state.phase === "reveal" &&
    state.revealEndsAt !== null &&
    now >= state.revealEndsAt
  ) {
    if (state.questionIndex >= state.questions.length - 1) {
      const next = clone(state);
      next.phase = "finished";
      next.revealEndsAt = null;
      return { state: next, changed: true };
    }
    const next = clone(state);
    next.questionIndex = state.questionIndex + 1;
    next.phase = "question";
    next.answers = {};
    next.questionStartedAt = now;
    next.deadlineAt = now + QUIZ_QUESTION_MS;
    next.revealEndsAt = null;
    return { state: next, changed: true };
  }
  return { state, changed: false };
}

/** Total quiz score per user from revealed questions. */
export function quizScores(state: QuizState): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const entry of state.history) {
    for (const [userId, answer] of Object.entries(entry.answers)) {
      scores[userId] = (scores[userId] ?? 0) + answer.points;
    }
  }
  return scores;
}
