// BreathingRoomState: the pure Breathing Room state machine (mode, Feel level, eye-test rounds,
// answers, score) plus all card text formatting and the sourced string constants.
// Pure module: runs in Lens Studio and under `node --test`. No Lens globals, no decorators, no
// imports except "./CrowdLayout". It must not touch the scene, play audio or read time; it must
// not invent figures: every number and source on a card comes from LEVELS or the constants below.
// The crowd is virtual; nothing here senses, counts or follows real people.

import { LEVELS, correctAnswer, quizRounds } from "./CrowdLayout";
import type { Level, Tone, Answer } from "./CrowdLayout";

export type Mode = "feel" | "eyeTest" | "summary";
export type Phase = "asking" | "revealing" | "revealed";

export const EYE_PROMPT = "How dense is the crowd ahead?";
export const EYE_BANDS_SOURCE = "Source: G. Keith Still";
export const SUMMARY_TIP = "Count the heads in one square metre.";
export const SUMMARY_RULE = "Above 4 per m²: stop people coming in.";
export const SUMMARY_SOURCE = "Source: G. Keith Still";
// 6 per m² crowd wave. Still: "Even a slight movement gets amplified throughout the crowd"
// (NPR, "After Astroworld, a crowd scientist explains the deadly dynamics of crowd surges",
// 10 Nov 2021). No number on this line.
export const WAVE_LINE = "Packed this tight, one slight push moves everyone.";
export const WAVE_SOURCE = "Source: G. Keith Still (NPR, 2021)";
// Intro card (first start only): what the lens is and the one safety rule. Its densities are the
// first and last of LEVELS, sourced like the level lines.
export const INTRO_TITLE = "Breathing Room";
export const INTRO_LINE = `Feel a crowd build from ${LEVELS[0].density} to ${LEVELS[LEVELS.length - 1].density} people per m², then test your eye.`;
export const INTRO_STAY = "Stay put: the crowd comes to you.";
export const INTRO_SOURCE = "Source: G. Keith Still";
// Intro tagline under the title: what you learn. No number on this line.
export const INTRO_TAGLINE = "Learn to judge crowd density by eye.";
// The level card shows the density as a big digit with this unit beside it.
export const DENSITY_UNIT = "people per m²";

// 5 per m² upper limit (docs/project-plan.md section 9).
const DANGER_SOURCE = "Source: G. Keith Still";

export function numberText(d: number): string {
  return `${d} / m²`;
}

/** The level card's big density digit: densityDigit(6) === "6" (DENSITY_UNIT goes beside it). */
export function densityDigit(d: number): string {
  return `${d}`;
}

/** The level card's status pill: the eye-test band of a density, in capitals ("SAFE", "RISING", "DANGER"). */
export function statusText(d: number): string {
  return correctAnswer(d).toUpperCase();
}

/** Floor space each person has at a density, m²: 1 / d to two decimals (6 -> 0.17). */
export function spacePerPersonM2(d: number): number {
  return d > 0 ? Math.round(100 / d) / 100 : 0;
}

/** The card's breathing-room line: spaceText(0.17) === "Breathing room: 0.17 m²". */
export function spaceText(m2: number): string {
  return `Breathing room: ${Math.round(m2 * 100) / 100} m²`;
}

/** i is 1-based: roundText(5, 5) === "Round 5 of 5". */
export function roundText(i: number, n: number): string {
  return `Round ${i} of ${n}`;
}

export function verdictHeadline(correct: boolean): string {
  return correct ? "Right" : "Not quite";
}

export function verdictDetail(d: number): string {
  return `That was ${d} per m²: ${correctAnswer(d)}.`;
}

export function scoreText(score: number, n: number): string {
  return `${score} of ${n} right`;
}

/** One answered round, for the summary's review row. */
export interface RoundResult {
  density: number;
  correct: boolean;
}

/** The summary's review chip for one round: "6 / m²" over "right" or "missed". */
export function reviewChip(r: RoundResult): { top: string; bottom: string; missed: boolean } {
  return { top: numberText(r.density), bottom: r.correct ? "right" : "missed", missed: !r.correct };
}

/**
 * The best-score line under the summary's score. previousBest < 0: no earlier run on this device.
 * A run that beats an earlier best says so; otherwise it shows the best so far (this run included).
 */
export function bestText(score: number, previousBest: number, n: number): string {
  if (previousBest >= 0 && score > previousBest) return `New best: ${score} of ${n}`;
  return `Best so far: ${Math.max(score, previousBest)} of ${n}`;
}

export function sourceForTone(t: Tone): string {
  if (t === "calm") return LEVELS[1].source;
  if (t === "rising") return LEVELS[2].source;
  return DANGER_SOURCE;
}

/** Math.round(n) clamped to 3..6, the same clamp quizRounds applies; non-finite -> 5. */
export function clampRoundCount(n: number): number {
  if (!Number.isFinite(n)) return 5;
  return Math.min(6, Math.max(3, Math.round(n)));
}

export class BreathingRoomState {
  private _roundCount: number = 5;
  private _mode: Mode = "feel";
  private _levelIndex: number = 0;
  private _rounds: number[] = [];
  private _round: number = 0;
  private _score: number = 0;
  private _phase: Phase = "asking";
  private _lastCorrect: boolean | null = null;
  private _results: RoundResult[] = [];

  constructor(roundCount: number) {
    this._roundCount = clampRoundCount(roundCount);
    this.reset();
  }

  reset(): void {
    this._mode = "feel";
    this._levelIndex = 0;
    this._rounds = [];
    this._round = 0;
    this._score = 0;
    this._phase = "asking";
    this._lastCorrect = null;
    this._results = [];
  }

  get mode(): Mode { return this._mode; }
  get levelIndex(): number { return this._levelIndex; }
  get round(): number { return this._round; }
  get roundCount(): number { return this._roundCount; }
  get rounds(): number[] { return this._rounds.slice(); }
  get phase(): Phase { return this._phase; }
  get score(): number { return this._score; }
  get lastCorrect(): boolean | null { return this._lastCorrect; }
  /** Answered rounds in order (a copy). */
  get results(): RoundResult[] { return this._results.map((r) => ({ density: r.density, correct: r.correct })); }

  level(): Level {
    return LEVELS[this._levelIndex];
  }

  canMore(): boolean {
    return this._mode === "feel" && this._levelIndex < LEVELS.length - 1;
  }

  canFewer(): boolean {
    return this._mode === "feel" && this._levelIndex > 0;
  }

  canTestEye(): boolean {
    return this._mode === "feel" && this._levelIndex === LEVELS.length - 1;
  }

  more(): boolean {
    if (!this.canMore()) return false;
    this._levelIndex++;
    return true;
  }

  fewer(): boolean {
    if (!this.canFewer()) return false;
    this._levelIndex--;
    return true;
  }

  startEyeTest(seed: number): void {
    this._mode = "eyeTest";
    this._rounds = quizRounds(seed, this._roundCount);
    this._round = 0;
    this._score = 0;
    this._phase = "asking";
    this._lastCorrect = null;
    this._results = [];
  }

  roundDensity(): number {
    if (this._mode === "feel" || this._rounds.length === 0) return 0;
    if (this._mode === "summary") return this._rounds[this._rounds.length - 1];
    return this._rounds[this._round];
  }

  answer(a: Answer): { correct: boolean; density: number } | null {
    if (this._mode !== "eyeTest" || this._phase !== "asking") return null;
    const density = this.roundDensity();
    const correct = correctAnswer(density) === a;
    this._score += correct ? 1 : 0;
    this._lastCorrect = correct;
    this._results.push({ density, correct });
    this._phase = "revealing";
    return { correct, density };
  }

  finishReveal(): void {
    if (this._phase === "revealing") this._phase = "revealed";
  }

  next(): Mode {
    if (this._mode !== "eyeTest" || this._phase !== "revealed") return this._mode;
    if (this._round + 1 < this._rounds.length) {
      this._round++;
      this._phase = "asking";
    } else {
      this._mode = "summary";
    }
    return this._mode;
  }
}
