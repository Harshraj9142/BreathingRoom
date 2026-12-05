/**
 * BreathingRoomCrowdMotion: timing and easing maths for the crowd's motion.
 *
 * Owns: fill/leave stagger delays (far-to-near over ~0.9 s; leaving uses the
 *   same delays over the reversed order), fade quantisation, easing, the 10 cm
 *   rise offset, and the gentle per-figure sway (+/-1 cm, 3-5 s period).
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
