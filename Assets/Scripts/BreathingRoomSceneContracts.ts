// BreathingRoomSceneContracts.ts
// Owns: the stable names every other file and the LEAF tests agree on (authored roots, runtime
// child names), the SFX asset paths, small shared constants, and the BreathingRoomSnapshot type
// that BreathingRoomMain.getTestSnapshot() returns.
// @inputs: none (plain module, not a component).
// Must not: import Lens components, hold state, or place anything. Pure data, so it also loads
// under `node --test`.

// Authored SceneObjects created by the bootstrap step (hierarchy order matters: UI roots last so
// the cards draw over the translucent crowd).
export const ROOT_NAMES = {
  main: "BreathingRoom",
  stage: "BreathingRoomStage",
  crowd: "CrowdFigures",
  floor: "FloorGuides",
  audio: "BreathingRoomAudio",
  eyeTest: "BreathingRoomEyeTest",
  levelCard: "LevelCard",
  summaryCard: "SummaryCard",
  eyeTestAnswers: "EyeTestAnswers",
};

// ---- Runtime children (created in code, found by name in LEAF) ----

export const FIGURE_NAME_PREFIX = "Figure_";
export const MAX_FIGURES = 500; // pool cap; the feel cross-fade peaks at about 358

// "Figure_000" .. "Figure_499"
export function figureName(index: number): string {
  const s = String(index);
  return FIGURE_NAME_PREFIX + (s.length >= 3 ? s : ("000" + s).slice(-3));
}

// Eye-test count-along numbers over lit heads: "HeadCount_1" .. "HeadCount_8" (pool order).
export const HEAD_COUNT_PREFIX = "HeadCount_";
export const MAX_HEAD_COUNTS = 8; // the most people one square metre ever holds is 6
export function headCountName(n: number): string {
  return HEAD_COUNT_PREFIX + n;
}

export const COUNT_SQUARE_NAME = "CountSquare";
export const COUNT_TILE_PREFIX = "CountTile_";
export const MAX_COUNT_TILES = 6;

// "CountTile_0" .. "CountTile_5"
export function countTileName(index: number): string {
  return COUNT_TILE_PREFIX + index;
}

export const FOOTPRINT_OVAL_NAME = "FootprintOval";
export const BARRIER_LINE_NAME = "BarrierLine";
export const HIGHLIGHT_SQUARE_NAME = "EyeTestHighlightSquare";
export const MURMUR_EMITTER_PREFIX = "MurmurEmitter_"; // MurmurEmitter_0..2
export const SFX_EMITTER_NAME = "SfxEmitter";

// ---- Floor guide heights above the floor (stage-local y, cm) ----
export const FLOOR_HEIGHTS_CM = { tile: 0.15, oval: 0.25, line: 0.3 };

// ---- Count-square geometry ----
export const COUNT_SQUARE_SIZE_CM = 100;
export const FOOTPRINT_OVAL_CM = { w: 60, d: 30 }; // drawing aid: a rough outline of one standing person, not a sourced figure (docs/project-plan.md section 9)
export const BARRIER_LINE_CM = { w: 300, d: 1.2, aheadCm: 20 }; // layout frame: centred at (0, aheadCm)

// ---- Audio ----
// requireAsset needs a string literal in the file that calls it, so these are the canonical
// paths for documentation and the wiring manifest; consumers repeat the literal.
export const SFX_PATHS = {
  murmur: "Assets/GeneratedSFX/CrowdMurmurLoop.wav",
  tick: "Assets/GeneratedSFX/HeadTick.wav",
  right: "Assets/GeneratedSFX/RightChime.wav",
  wrong: "Assets/GeneratedSFX/WrongTone.wav",
};

// Murmur emitters, stage-local cm (x, y above floor, z). Two behind the user, one ahead.
export const MURMUR_EMITTERS_STAGE_LOCAL: Array<[number, number, number]> = [
  [-150, 120, 150],
  [150, 120, 150],
  [0, 120, -200],
];

// ---- Figure shader ----
// Object-space Y (cm, unscaled 170 cm figure) where the head region starts: torso top 146, head 148..170.
export const FIGURE_HEAD_START_Y = 147;

// ---- LEAF observable surface ----

export type SnapshotMode = "feel" | "eyeTest" | "summary";
export type SnapshotTone = "calm" | "rising" | "danger";
export type SnapshotPhase = "asking" | "revealing" | "revealed" | "";

export interface BreathingRoomSnapshot {
  mode: SnapshotMode;
  intro: boolean; // the first-start intro card is up (mode reads "feel", no crowd yet)
  started: boolean; // stage anchored and the first level applied
  density: number; // feel: level density; eyeTest/summary: current or last round density
  tone: SnapshotTone; // toneFor(density)
  numberText: string; // feel: "6 / m²"; "" outside feel
  settled: boolean; // crowd + floor animations done, no reveal running, not waiting for the anchor
  activeFigures: number; // figures assigned to the shown layout (enabled)
  leavingFigures: number; // figures still animating out
  expectedFigures: number; // bodies in the shown layout (0 in summary)
  countSquareExpected: number; // feel: bodiesInCell(layout, countCell).length; else 0
  countSquareMeasured: number; // feel: live figure transforms inside the count square; else 0
  tilesShown: number;
  minEyeClearanceCm: number; // live, conservative model; 9999 when no figure is shown
  veiledFigures: number; // active figures the level card's window passes through (drawn cut away)
  wavesStarted: number; // 6 per m² crowd-wave pushes since the level was shown
  waving: boolean; // a push is crossing the crowd now
  heartbeat: number; // heartbeat loop volume now (0 at 1-2 per m², in the eye test and summary)
  touched: number; // feel: people the user's hands are touching now (their heads lit)
  touches: number; // feel: touches since this crowd was shown
  eyeRound: number; // 1-based round number in eyeTest/summary; 0 in feel
  eyeRoundCount: number;
  eyeDensity: number; // current round density; 0 in feel
  eyePhase: SnapshotPhase; // "" outside eyeTest
  headsLit: number;
  headsTotal: number;
  lastCorrect: boolean | null;
  score: number;
  cardVisible: boolean;
  answersVisible: boolean;
  summaryVisible: boolean;
}
