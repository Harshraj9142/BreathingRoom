/**
 * BreathingRoomCrowdMotion: timing and easing maths for the crowd's motion.
 *
 * Owns: fill/leave stagger delays (far-to-near over ~0.9 s; leaving uses the
 *   same delays over the reversed order), fade quantisation, easing, the 10 cm
 *   rise offset, the gentle per-figure sway (+/-1 cm, 3-5 s period), and the
 *   6 per m² crowd wave (a sideways lean bump, held inside each figure's clearance slack).
 * Pure: no imports, no Lens globals, no decorators, erasable TypeScript only.
 *   Runs in Lens Studio and under `node --test` (Node 22 type stripping).
 * Must not: touch scene objects, read the clock, or use Math.random. Callers
 *   pass time in and apply the returned offsets/levels themselves. Units: cm, ms, s.
 */

/** Clamp to 0..1. NaN -> 0. */
export function clamp01(t: number): number {
  if (!(t > 0)) return 0;
  return t > 1 ? 1 : t;
}

/** a + (b - a) * t. t is not clamped. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 1 - (1 - t)^3, t clamped to 0..1. */
export function easeOutCubic(t01: number): number {
  const u = 1 - clamp01(t01);
  return 1 - u * u * u;
}

/** Standard in-out cubic, t clamped to 0..1. */
export function easeInOutCubic(t01: number): number {
  const t = clamp01(t01);
  if (t < 0.5) return 4 * t * t * t;
  const u = -2 * t + 2;
  return 1 - (u * u * u) / 2;
}

/**
 * Delay before item i (in fill order) starts its itemMs animation, spread
 * evenly so the last item ends at totalMs. First is 0; non-decreasing.
 */
export function fillDelaysMs(count: number, totalMs: number, itemMs: number): number[] {
  const n = count > 0 ? Math.floor(count) : 0;
  const out: number[] = new Array(n);
  const spread = totalMs - itemMs > 0 ? totalMs - itemMs : 0;
  for (let i = 0; i < n; i++) {
    out[i] = n <= 1 ? 0 : (i * spread) / (n - 1);
  }
  return out;
}

/** Integer 0..steps. 0 = invisible (caller disables the visual), steps = opaque. */
export function fadeLevel(t01: number, steps: number): number {
  const s = steps >= 1 ? Math.floor(steps) : 1;
  return Math.round(clamp01(t01) * s);
}

/**
 * Offset to ADD to the resting y. t=0 -> -riseCm (below), t=1 -> 0 (at rest).
 * Leaving runs t from 1 to 0, so the figure sinks while it fades.
 */
export function riseOffsetCm(t01: number, riseCm: number): number {
  return -riseCm * (1 - easeOutCubic(t01)) + 0; // "+ 0" turns -0 into 0
}

/**
 * Figure-eight sway whose magnitude never exceeds ampCm.
 * theta = 2pi (timeSec / periodSec + phase01); dx = amp sin theta; dz = 0.5 amp sin 2theta.
 */
export function swayCm(timeSec: number, phase01: number, periodSec: number, ampCm: number): { dx: number; dz: number } {
  if (!(periodSec > 0) || !(ampCm > 0)) return { dx: 0, dz: 0 };
  const theta = 2 * Math.PI * (timeSec / periodSec + phase01);
  return { dx: ampCm * Math.sin(theta), dz: 0.5 * ampCm * Math.sin(2 * theta) };
}

// ─── Crowd wave (6 per m²) ──────────────────────────────────────────────────
// A sideways push that travels across the packed crowd, left to right, as a smooth bump of lean.
// It shows Keith Still's point that in a dense crowd a slight movement spreads through everyone.

export const WAVE_SPEED_CM_PER_SEC = 140;
/** Half-width of the lean bump along the travel direction. */
export const WAVE_HALF_WIDTH_CM = 90;
export const WAVE_MAX_LEAN_DEG = 5;
/** Extra radius over the figure's height for the lean limit (hair and head offsets). */
const LEAN_REACH_PAD_CM = 2;

/** 0..1 lean for someone at lateral position x while the wave front is at frontX (cos² bump). */
export function waveBump(x: number, frontX: number, halfWidthCm: number): number {
  if (!(halfWidthCm > 0)) return 0;
  const u = (frontX - x) / halfWidthCm;
  if (!(Math.abs(u) < 1)) return 0;
  const c = Math.cos((u * Math.PI) / 2);
  return c * c;
}

/** Where the wave front is (lateral cm), tSec after it started at startX. */
export function waveFrontX(startX: number, tSec: number): number {
  return startX + WAVE_SPEED_CM_PER_SEC * Math.max(0, tSec);
}

/**
 * The largest lean (radians, about the feet) that keeps a figure at least minCm from the eye,
 * given its clearance standing straight. Leaning by θ moves no point of a figure of heightCm by
 * more than the chord 2 r sin(θ / 2), r = heightCm + pad, so that chord is held to the slack.
 * Capped at WAVE_MAX_LEAN_DEG. 0 when there is no slack.
 */
export function leanLimitRad(restClearanceCm: number, minCm: number, heightCm: number): number {
  const slack = restClearanceCm - minCm;
  if (!(slack > 0) || !(heightCm > 0)) return 0;
  const r = heightCm + LEAN_REACH_PAD_CM;
  const byClearance = 2 * Math.asin(Math.min(1, slack / (2 * r)));
  return Math.min((WAVE_MAX_LEAN_DEG * Math.PI) / 180, byClearance);
}

/** How far a lean of leanRad moves the farthest point of a figure of heightCm (the chord). */
export function leanReachCm(leanRad: number, heightCm: number): number {
  if (!(leanRad > 0) || !(heightCm > 0)) return 0;
  return 2 * (heightCm + LEAN_REACH_PAD_CM) * Math.sin(leanRad / 2);
}

/** Deterministic pseudo-random in [0, 1) from an integer (e.g. a pool index). */
export function hash01(n: number): number {
  let x = ((n | 0) ^ 0x9e3779b9) | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
