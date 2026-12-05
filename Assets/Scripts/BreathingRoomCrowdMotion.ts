/**
 * BreathingRoomCrowdMotion: timing and easing maths for the crowd's motion.
 *
 * Owns: fill/leave stagger delays (far-to-near over ~0.9 s; leaving uses the
 *   same delays over the reversed order), fade quantisation, easing, the 10 cm
 *   rise offset, the step in (people walk the last 40 cm towards you, with two
 *   footfalls), the gentle per-figure sway (+/-1 cm, 3-5 s period), idle turning
 *   (a slow drift and now and then a look to one side, less room to turn the denser
 *   the crowd), and the 6 per m² crowd wave (a sideways lean bump, held inside each
 *   figure's clearance slack), and where the count-along labels go (a number that would sit
 *   on one already shown in the same line of sight steps aside, or failing that goes higher).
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

// ─── Stepping in and idle turning ───────────────────────────────────────────

/** People walk the last this-many cm to their spot (away from the viewer at first): never closer. */
export const STEP_IN_CM = 40;
/** Lift of each of the two footfalls while stepping in, cm. */
export const STEP_BOB_CM = 1.2;

/** Distance still to walk, cm, along the line away from the viewer: t=0 -> stepCm, t=1 -> 0. */
export function stepBackCm(t01: number, stepCm: number): number {
  if (!(stepCm > 0)) return 0;
  return stepCm * (1 - easeOutCubic(t01));
}

/** Footfall lift while stepping in: two bumps over t in 0..1, 0 at both ends. */
export function stepBobCm(t01: number, bobCm: number): number {
  if (!(bobCm > 0)) return 0;
  return bobCm * Math.abs(Math.sin(2 * Math.PI * clamp01(t01)));
}

/** Slow idle drift either way, degrees. */
export const IDLE_DRIFT_DEG = 3;
/** One look to the side and back takes this long, seconds. */
export const GLANCE_SEC = 2.8;

/**
 * How far someone can turn to look aside, degrees, at a density (people per m²). In a sparse crowd
 * people look around freely; at 6 per m² there is no room to turn (and the layout's footprints are
 * checked unturned, so a big turn there could push into a neighbour).
 */
export function glanceDegFor(density: number): number {
  if (!(density > 0)) return 0;
  if (density <= 1) return 35;
  if (density <= 2) return 25;
  if (density <= 4) return 10;
  return 3;
}

/**
 * Idle yaw offset, radians: drift = IDLE_DRIFT_DEG sin(2pi (t / driftSec + phase)), plus one glance
 * per cycle (18 to 36 s, from the phase): a smooth sin² turn to +/-glanceDeg and back over
 * GLANCE_SEC. |result| <= IDLE_DRIFT_DEG + glanceDeg. Deterministic in (t, phase).
 */
export function idleYawRad(timeSec: number, phase01: number, driftSec: number, glanceDeg: number): number {
  const toRad = Math.PI / 180;
  let deg = 0;
  if (driftSec > 0) deg += IDLE_DRIFT_DEG * Math.sin(2 * Math.PI * (timeSec / driftSec + phase01));
  if (glanceDeg > 0) {
    const frac = (v: number): number => v - Math.floor(v);
    const cycle = 18 + 18 * frac(phase01 * 7.31 + 0.17);
    const sign = frac(phase01 * 13.7) < 0.5 ? -1 : 1;
    const local = frac(timeSec / cycle + phase01) * cycle;
    if (local < GLANCE_SEC) {
      const s = Math.sin((Math.PI * local) / GLANCE_SEC);
      deg += sign * glanceDeg * s * s;
    }
  }
  return deg * toRad;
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

// ---- Count-along labels ----

/** Labels closer than this sideways (degrees, seen from the eye) share a line of sight. */
export const LABEL_SAME_DIR_DEG = 3;
/** Smallest vertical gap (degrees) between two labels in one line of sight. */
export const LABEL_GAP_DEG = 2.6;
/** Never lift a label more than this (cm). */
export const LABEL_MAX_LIFT_CM = 80;

/** Where a label sits: x, z on the floor (cm, layout frame) and its height above the floor (cm). */
export interface LabelSpot {
  x: number;
  z: number;
  y: number;
}

/**
 * Extra height (cm, 0 or more) for a new count-along label at `at`, seen from an eye at (ex, ey, ez),
 * so that it sits at least LABEL_GAP_DEG above or below every label in `shown` that lies within
 * LABEL_SAME_DIR_DEG sideways. Labels only ever go up, so the ones already shown never move.
 */
export function labelLiftCm(ex: number, ey: number, ez: number, at: LabelSpot, shown: LabelSpot[]): number {
  const toRad = Math.PI / 180;
  const d = Math.hypot(at.x - ex, at.z - ez);
  if (!(d > 1)) return 0;
  const az = Math.atan2(at.x - ex, at.z - ez);
  const els: number[] = [];
  for (const o of shown) {
    const od = Math.hypot(o.x - ex, o.z - ez);
    if (!(od > 1)) continue;
    let daz = Math.atan2(o.x - ex, o.z - ez) - az;
    while (daz > Math.PI) daz -= 2 * Math.PI;
    while (daz < -Math.PI) daz += 2 * Math.PI;
    if (Math.abs(daz) >= LABEL_SAME_DIR_DEG * toRad) continue;
    els.push(Math.atan2(o.y - ey, od));
  }
  els.sort((a, b) => a - b);
  const gap = LABEL_GAP_DEG * toRad;
  let el = Math.atan2(at.y - ey, d);
  for (const e of els) if (el > e - gap && el < e + gap) el = e + gap;
  const lift = ey + d * Math.tan(el) - at.y;
  return lift < 0.01 ? 0 : Math.min(LABEL_MAX_LIFT_CM, lift);
}

/** A count-along label's offset from its spot: sideways on the floor plane (dx, dz) and up (liftCm). */
export interface LabelOffset {
  dx: number;
  dz: number;
  liftCm: number;
}

function labelsClash(ex: number, ey: number, ez: number, a: LabelSpot, b: LabelSpot): boolean {
  const toRad = Math.PI / 180;
  const da = Math.hypot(a.x - ex, a.z - ez);
  const db = Math.hypot(b.x - ex, b.z - ez);
  if (!(da > 1) || !(db > 1)) return false;
  let daz = Math.atan2(b.x - ex, b.z - ez) - Math.atan2(a.x - ex, a.z - ez);
  while (daz > Math.PI) daz -= 2 * Math.PI;
  while (daz < -Math.PI) daz += 2 * Math.PI;
  if (Math.abs(daz) >= LABEL_SAME_DIR_DEG * toRad) return false;
  return Math.abs(Math.atan2(b.y - ey, db) - Math.atan2(a.y - ey, da)) < LABEL_GAP_DEG * toRad;
}

/**
 * Where a new count-along label goes so it does not sit on any label in `shown` (their final
 * spots) as seen from the eye: its own spot if clear, else one to three steps to the right or left
 * (a step is LABEL_SAME_DIR_DEG, square to the line of sight), else lifted (labelLiftCm). Stepping
 * aside keeps every number at head height, in view.
 */
export function labelOffset(ex: number, ey: number, ez: number, at: LabelSpot, shown: LabelSpot[]): LabelOffset {
  const d = Math.hypot(at.x - ex, at.z - ez);
  if (!(d > 1)) return { dx: 0, dz: 0, liftCm: 0 };
  const az = Math.atan2(at.x - ex, at.z - ez);
  const step = 1.05 * d * Math.tan((LABEL_SAME_DIR_DEG * Math.PI) / 180);
  const px = Math.cos(az);
  const pz = -Math.sin(az);
  for (const k of [0, 1, -1, 2, -2, 3, -3]) {
    const c: LabelSpot = { x: at.x + px * k * step, z: at.z + pz * k * step, y: at.y };
    let clear = true;
    for (const o of shown) {
      if (labelsClash(ex, ey, ez, c, o)) {
        clear = false;
        break;
      }
    }
    if (clear) return { dx: c.x - at.x, dz: c.z - at.z, liftCm: 0 };
  }
  return { dx: 0, dz: 0, liftCm: labelLiftCm(ex, ey, ez, at, shown) };
}
