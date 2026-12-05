// BreathingRoomGeometry.ts
// Owns: the layout <-> stage mapping, the buildLayout OPTIONS for feel mode (which slot the user takes)
//   and the eye test, the count cell, the count-square tiles and footprint-oval spot, figure dimensions,
//   the conservative eye-clearance model, per-figure height capping, and the touch test (does a point,
//   such as the user's fingertip, reach inside a standing figure).
// Pure: no Lens Studio globals, no decorators, erasable TypeScript only, so it runs in Lens Studio and
//   under `node --test`. Units are centimetres. Layout frame: x = right, z = forward (ahead of the user).
//   Stage-local frame (BreathingRoomStage on the floor, local -Z = the user's look): (x, y, -z).
// Must not: write placement code (CrowdLayout.buildLayout places every body; this module only chooses
//   its options and measures the result), touch the scene, or show any number on screen.

import type { Body, Layout, LayoutOptions } from "./CrowdLayout";
import { CELL_CM, CHEST_DEPTH_CM, SHOULDER_CM, nearestCell, patternFor } from "./CrowdLayout";

// Figure mesh dimensions at scale 1. Footprint matches CrowdLayout's non-overlap ellipse.
export const FIGURE = { baseHeightCm: 170, headDiameterCm: 22, neckGapCm: 2, widthCm: SHOULDER_CM, depthCm: CHEST_DEPTH_CM };

const HEAD_RADIUS_CM = FIGURE.headDiameterCm / 2; // 11
const TORSO_TOP_CM = FIGURE.baseHeightCm - FIGURE.headDiameterCm - FIGURE.neckGapCm; // 146
const TORSO_RADIUS_CM = FIGURE.widthCm / 2; // 22.5, circumscribes the 45 x 28 footprint ellipse

export const CLEARANCE_MIN_CM = 25; // nearest figure surface to the eye (near-clip comfort)
// Covers the sway (at most 1 cm) plus the figure mesh's tolerance outside the clearance model
// (MODEL_TOLERANCE_CM, 2.5 cm), so the real mesh never comes nearer than CLEARANCE_MIN_CM.
export const CLEARANCE_MARGIN_CM = 4;
export const COUNT_PROBE_AHEAD_CM = 100; // the count square is the cell about 1 m ahead of the user
export const MIN_FIGURE_HEIGHT_CM = 110;
export const HEIGHT_STEP_CM = 2;

export interface Pt { x: number; z: number } // layout frame
export interface Eye { x: number; y: number; z: number } // layout frame; y = eye height above the floor
export interface TileRect { x: number; z: number; w: number; d: number } // centre + size (w along x, d along z)
export interface CountCell { i: number; k: number; centerX: number; centerZ: number }

// `0 - v` rather than `-v` so a zero never becomes -0 (keeps deepStrictEqual comparisons clean).
export function toStageLocal(p: Pt): { x: number; z: number } {
  return { x: p.x, z: 0 - p.z };
}

export function fromStageLocal(lx: number, lz: number): Pt {
  return { x: lx, z: 0 - lz };
}

// Cell-local offset of the slot the user takes, per density. Each is one of patternFor(density)'s slots:
// a slot whose neighbours sit beside / ahead rather than on top of the user's eye line where possible.
const USER_SLOT: Record<number, [number, number]> = {
  1: [0, 0],
  2: [-25, 0],
  3: [0, 25],
  4: [-25, 25],
  5: [0, 0],
  6: [-25, 0],
};

export function userSlotOffset(density: number): Pt {
  const pattern = patternFor(density); // throws for an invalid density
  const o = USER_SLOT[density];
  if (!o || !pattern.some(([px, pz]) => px === o[0] && pz === o[1])) {
    throw new Error(`no user slot for density ${density}`);
  }
  return { x: o[0], z: o[1] };
}

// Feel mode: a square patch around the user. The user's cell is (iu, ku), just left of and behind the
// patch centre (6 m patch -> cell (2, 2): 3 rows ahead, 2 behind). The centre is chosen so that cell's
// user slot lies exactly on the user, so buildLayout's nearest-slot shift is zero.
export function feelLayoutOptions(density: number, user: Pt, patchCm: number, seed: number): LayoutOptions {
  const o = userSlotOffset(density);
  const cols = Math.max(1, Math.ceil(patchCm / CELL_CM));
  const rows = cols;
  const iu = Math.ceil(cols / 2) - 1;
  const ku = Math.ceil(rows / 2) - 1;
  const centerX = user.x - o.x + (cols * CELL_CM) / 2 - (iu + 0.5) * CELL_CM;
  const centerZ = user.z - o.z + (rows * CELL_CM) / 2 - (ku + 0.5) * CELL_CM;
  return {
    density,
    widthCm: cols * CELL_CM,
    depthCm: rows * CELL_CM,
    centerX,
    centerZ,
    seed,
    userX: user.x,
    userZ: user.z,
  };
}

// The cell-aligned square metre about 1 m ahead of the user: the glowing count square.
export function countCell(layout: Layout, user: Pt): CountCell {
  return nearestCell(layout, user.x, user.z + COUNT_PROBE_AHEAD_CM);
}

// One floor tile per pattern slot, exactly partitioning the 100 cm cell (1: 100x100, 2: 50x100,
// 4: 50x50, 6: 50x33.33). Densities 3 and 5 do not tile, so they return [].
export function tileRects(density: number, centerX: number, centerZ: number): TileRect[] {
  const pattern = patternFor(density);
  if (density === 3 || density === 5) return [];
  const xs = new Set<number>();
  const zs = new Set<number>();
  for (const [ox, oz] of pattern) {
    xs.add(ox);
    zs.add(oz);
  }
  const w = CELL_CM / xs.size;
  const d = CELL_CM / zs.size;
  return pattern.map(([ox, oz]) => ({ x: centerX + ox, z: centerZ + oz, w, d }));
}

// Centre of the tile nearest the user (the footprint-oval spot); no tiles -> the user's own point.
export function nearestTile(tiles: TileRect[], user: Pt): Pt {
  if (tiles.length === 0) return { x: user.x, z: user.z };
  let best = tiles[0];
  let bestD = Infinity;
  for (const t of tiles) {
    const d = (t.x - user.x) ** 2 + (t.z - user.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return { x: best.x, z: best.z };
}

// Eye test: a sizeCm square crowd whose near edge is aheadCm in front of the user; nobody is removed.
export function eyeTestLayoutOptions(density: number, aheadCm: number, sizeCm: number, seed: number): LayoutOptions {
  return {
    density,
    widthCm: sizeCm,
    depthCm: sizeCm,
    centerX: 0,
    centerZ: aheadCm + sizeCm / 2,
    seed,
    userX: null,
    userZ: null,
  };
}

// Conservative distance from the eye to a figure's surface. The figure is scaled only in Y by
// s = heightCm / baseHeightCm; its x/z footprint stays unscaled. Head = sphere (never shrunk below its
// base radius), torso = vertical cylinder circumscribing the footprint. Negative inside the head.
export function figureClearanceCm(eye: Eye, feet: Pt, heightCm: number): number {
  const s = heightCm / FIGURE.baseHeightCm;

  const headY = heightCm - HEAD_RADIUS_CM * s;
  const rH = HEAD_RADIUS_CM * Math.max(1, s);
  const hx = eye.x - feet.x;
  const hy = eye.y - headY;
  const hz = eye.z - feet.z;
  const dHead = Math.sqrt(hx * hx + hy * hy + hz * hz) - rH;

  const yTop = TORSO_TOP_CM * s;
  const hd = Math.sqrt(hx * hx + hz * hz);
  const radial = Math.max(0, hd - TORSO_RADIUS_CM);
  const vertical = eye.y > yTop ? eye.y - yTop : eye.y < 0 ? -eye.y : 0;
  const dTorso = Math.sqrt(radial * radial + vertical * vertical);

  return Math.min(dHead, dTorso);
}

// Per-body display height, same order as bodies. Figures too close to the eye are shortened in
// HEIGHT_STEP_CM steps (never below MIN_FIGURE_HEIGHT_CM); bodies already clear keep their exact height.
export function capHeights(bodies: Body[], eye: Eye): number[] {
  const limit = CLEARANCE_MIN_CM + CLEARANCE_MARGIN_CM;
  return bodies.map((body) => {
    let h = body.heightCm;
    while (figureClearanceCm(eye, body, h) < limit && h - HEIGHT_STEP_CM >= MIN_FIGURE_HEIGHT_CM) {
      h -= HEIGHT_STEP_CM;
    }
    return h;
  });
}

// Smallest eye-to-figure clearance across a set of figures; 9999 when there are none.
export function minClearanceCm(eye: Eye, figs: Array<{ x: number; z: number; heightCm: number }>): number {
  let min = 9999;
  for (const f of figs) min = Math.min(min, figureClearanceCm(eye, f, f.heightCm));
  return min;
}

// ---- Touch (the user's hands against the virtual people) ----

/** A hand point counts as touching someone within this distance of their vertical axis. */
export const TOUCH_RADIUS_CM = 20;
/** ... and between this fraction of their height (about the hips) and the top of the head. */
export const TOUCH_MIN_HEIGHT_FRAC = 0.5;

/**
 * Does a point touch a standing figure? dx, dz: the point minus the figure's feet, horizontally;
 * y: the point's height above the floor. Inside its body from the hips up: within TOUCH_RADIUS_CM of
 * its axis (a little inside its 45 x 28 cm footprint) and between TOUCH_MIN_HEIGHT_FRAC of its
 * height and the top of its head.
 */
export function touchesFigure(dx: number, dz: number, y: number, heightCm: number): boolean {
  if (!(heightCm > 0)) return false;
  if (dx * dx + dz * dz >= TOUCH_RADIUS_CM * TOUCH_RADIUS_CM) return false;
  return y >= TOUCH_MIN_HEIGHT_FRAC * heightCm && y <= heightCm;
}
