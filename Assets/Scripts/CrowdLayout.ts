// CrowdLayout.ts
// Pure maths for Breathing Room. No Lens Studio imports, so it runs in Lens Studio and in Node tests.
// Units: centimetres. Floor plane is x (right) and z (forward). Lens Studio world units are centimetres.
//
// The floor is split into 1 m x 1 m cells. Every cell holds exactly `density` people, laid out by a
// fixed pattern, so any cell-aligned square metre contains exactly that many people. Each person is a
// body footprint ellipse (shoulder breadth x chest depth). No two footprints overlap. When a user point
// is given, the whole lattice is shifted so one slot lands exactly on the user, and that slot is left
// empty: the user is one of the people in their own square metre.

export const CELL_CM = 100;
export const SHOULDER_CM = 45; // mesh footprint width: a modelling choice so figures never intersect, not a claim
export const CHEST_DEPTH_CM = 28; // mesh footprint depth: a modelling choice, not a claim
export const MIN_DENSITY = 1;
export const MAX_DENSITY = 6;

export interface Body {
  x: number;
  z: number;
  yawDeg: number;
  heightCm: number;
  cellI: number; // cell column index in the lattice
  cellK: number; // cell row index in the lattice
}

export interface LayoutOptions {
  density: number; // people per square metre, integer MIN_DENSITY..MAX_DENSITY
  widthCm: number; // patch size along x, rounded up to whole cells
  depthCm: number; // patch size along z, rounded up to whole cells
  centerX?: number; // patch centre (before any user shift)
  centerZ?: number;
  seed?: number; // same seed, same crowd
  userX?: number | null; // if set, one slot is moved onto this point and left empty
  userZ?: number | null;
  jitterCm?: number; // maximum random offset per axis, default 4
  maxYawDeg?: number; // maximum random turn either way, default 8
}

export interface Layout {
  density: number;
  bodies: Body[];
  // Lattice frame: cell (i, k) covers x in [originX + i*CELL_CM, +CELL_CM), z likewise.
  originX: number;
  originZ: number;
  cols: number;
  rows: number;
  userX: number | null;
  userZ: number | null;
}

// Cell-local slot offsets from the cell centre, per density. Checked so that footprints never overlap,
// inside a cell or across cell borders (see tests).
const PATTERNS: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [[-25, 0], [25, 0]],
  3: [[-25, -25], [25, -25], [0, 25]],
  4: [[-25, -25], [25, -25], [-25, 25], [25, 25]],
  5: [[-25, -25], [25, -25], [0, 0], [-25, 25], [25, 25]],
  6: [[-25, -100 / 3], [25, -100 / 3], [-25, 0], [25, 0], [-25, 100 / 3], [25, 100 / 3]],
};

export function patternFor(density: number): Array<[number, number]> {
  const p = PATTERNS[density];
  if (!p) throw new Error(`density must be an integer ${MIN_DENSITY}..${MAX_DENSITY}, got ${density}`);
  return p;
}

// Scaled distance between two axis-aligned footprint ellipses of the same size.
// >= 1 means they do not overlap; < 1 means they do.
export function footprintSeparation(ax: number, az: number, bx: number, bz: number): number {
  const dx = (bx - ax) / SHOULDER_CM;
  const dz = (bz - az) / CHEST_DEPTH_CM;
  return Math.sqrt(dx * dx + dz * dz);
}

// Small seeded PRNG (mulberry32), so a seed always gives the same crowd.
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Height of a figure: mean 160 cm, sd 9 cm, clamped to 140..190 (default values, not a claim).
function sampleHeight(rng: () => number): number {
  return Math.min(190, Math.max(140, 160 + 9 * gaussian(rng)));
}

export function buildLayout(opts: LayoutOptions): Layout {
  const density = opts.density;
  const pattern = patternFor(density);
  const cols = Math.max(1, Math.ceil(opts.widthCm / CELL_CM));
  const rows = Math.max(1, Math.ceil(opts.depthCm / CELL_CM));
  const cx = opts.centerX ?? 0;
  const cz = opts.centerZ ?? 0;
  const jitter = opts.jitterCm ?? 4;
  const maxYaw = opts.maxYawDeg ?? 8;
  const rng = makeRng(opts.seed ?? 1);
  const hasUser = opts.userX != null && opts.userZ != null;

  let originX = cx - (cols * CELL_CM) / 2;
  let originZ = cz - (rows * CELL_CM) / 2;

  // Un-jittered slots.
  type Slot = { x: number; z: number; i: number; k: number };
  const slots: Slot[] = [];
  const buildSlots = () => {
    slots.length = 0;
    for (let k = 0; k < rows; k++) {
      for (let i = 0; i < cols; i++) {
        const ccx = originX + (i + 0.5) * CELL_CM;
        const ccz = originZ + (k + 0.5) * CELL_CM;
        for (const [ox, oz] of pattern) slots.push({ x: ccx + ox, z: ccz + oz, i, k });
      }
    }
  };
  buildSlots();

  let userSlotIndex = -1;
  if (hasUser) {
    const ux = opts.userX as number;
    const uz = opts.userZ as number;
    // Find the slot nearest the user, then shift the whole lattice so that slot sits on the user.
    let best = 0;
    let bestD = Infinity;
    for (let s = 0; s < slots.length; s++) {
      const d = (slots[s].x - ux) ** 2 + (slots[s].z - uz) ** 2;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    originX += ux - slots[best].x;
    originZ += uz - slots[best].z;
    buildSlots();
    userSlotIndex = best;
  }

  // Jitter each slot inside its own small box. The box keeps the centre inside its cell, and every
  // move is checked against already-placed bodies (and the user) so footprints never overlap.
  const placed: Body[] = [];
  const userX = hasUser ? (opts.userX as number) : null;
  const userZ = hasUser ? (opts.userZ as number) : null;
  const margin = 1; // cm from the cell border

  for (let s = 0; s < slots.length; s++) {
    if (s === userSlotIndex) continue;
    const slot = slots[s];
    const cellMinX = originX + slot.i * CELL_CM + margin;
    const cellMaxX = originX + (slot.i + 1) * CELL_CM - margin;
    const cellMinZ = originZ + slot.k * CELL_CM + margin;
    const cellMaxZ = originZ + (slot.k + 1) * CELL_CM - margin;

    let x = slot.x;
    let z = slot.z;
    for (let attempt = 0; attempt < 8; attempt++) {
      const tx = Math.min(cellMaxX, Math.max(cellMinX, slot.x + (rng() * 2 - 1) * jitter));
      const tz = Math.min(cellMaxZ, Math.max(cellMinZ, slot.z + (rng() * 2 - 1) * jitter));
      if (isClear(tx, tz, placed, slots, s, userX, userZ, userSlotIndex)) {
        x = tx;
        z = tz;
        break;
      }
    }
    placed.push({
      x,
      z,
      yawDeg: (rng() * 2 - 1) * maxYaw,
      heightCm: sampleHeight(rng),
      cellI: slot.i,
      cellK: slot.k,
    });
  }

  return { density, bodies: placed, originX, originZ, cols, rows, userX, userZ };
}

// A candidate is clear if it keeps a full footprint gap from every placed body, from every slot
// that has not been placed yet (those still sit at their un-jittered spot), and from the user.
function isClear(
  x: number,
  z: number,
  placed: Body[],
  slots: Array<{ x: number; z: number }>,
  current: number,
  userX: number | null,
  userZ: number | null,
  userSlotIndex: number,
): boolean {
  for (const b of placed) if (footprintSeparation(x, z, b.x, b.z) < 1) return false;
  for (let s = current + 1; s < slots.length; s++) {
    if (s === userSlotIndex) continue;
    if (footprintSeparation(x, z, slots[s].x, slots[s].z) < 1) return false;
  }
  if (userX != null && userZ != null && footprintSeparation(x, z, userX, userZ) < 1) return false;
  return true;
}

// Bodies whose centre lies inside the cell-aligned square metre (i, k).
export function bodiesInCell(layout: Layout, i: number, k: number): Body[] {
  return layout.bodies.filter((b) => b.cellI === i && b.cellK === k);
}

// The cell whose centre is nearest to a point, e.g. "about 110 cm in front of the user".
export function nearestCell(layout: Layout, x: number, z: number): { i: number; k: number; centerX: number; centerZ: number } {
  const i = Math.min(layout.cols - 1, Math.max(0, Math.floor((x - layout.originX) / CELL_CM)));
  const k = Math.min(layout.rows - 1, Math.max(0, Math.floor((z - layout.originZ) / CELL_CM)));
  return {
    i,
    k,
    centerX: layout.originX + (i + 0.5) * CELL_CM,
    centerZ: layout.originZ + (k + 0.5) * CELL_CM,
  };
}

// Order bodies for the fill-in animation: far to near, so the crowd closes in on the user.
export function fillOrder(layout: Layout, fromX: number, fromZ: number): Body[] {
  return [...layout.bodies].sort(
    (a, b) => (b.x - fromX) ** 2 + (b.z - fromZ) ** 2 - ((a.x - fromX) ** 2 + (a.z - fromZ) ** 2),
  );
}

// ---- Levels and the eye test ----

export type Tone = "calm" | "rising" | "danger";
export type Answer = "Safe" | "Rising" | "Danger";

export interface Level {
  density: number;
  tone: Tone;
  line: string; // meaning line on the card
  source: string; // short source credit on the card
}

// Feel-mode levels. Wording is checked against the sources in docs/project-plan.md before submission.
export const LEVELS: Level[] = [
  { density: 1, tone: "calm", line: "Room to move.", source: "" },
  { density: 2, tone: "calm", line: "Busy. Events are typically assessed at 2 per m².", source: "Source: G. Keith Still (UK event guidance)" },
  { density: 4, tone: "rising", line: "Above 4 per m²: significant risk of crushes and falls.", source: "Source: G. Keith Still" },
  { density: 6, tone: "danger", line: "Jammed so tight you can no longer choose where you go.", source: "Source: Keith Still / Univ. of Greenwich (Guardian)" },
];

export function toneFor(density: number): Tone {
  if (density <= 2) return "calm";
  if (density <= 4) return "rising";
  return "danger";
}

export function correctAnswer(density: number): Answer {
  const t = toneFor(density);
  return t === "calm" ? "Safe" : t === "rising" ? "Rising" : "Danger";
}

// Eye-test densities from a seed: all different (so never the same twice in a row), and always at
// least one Safe, one Rising and one Danger crowd. count is 3..6.
export function quizRounds(seed: number, count = 5): number[] {
  const n = Math.min(MAX_DENSITY - MIN_DENSITY + 1, Math.max(3, count));
  const rng = makeRng(seed);
  const take = (from: number[]) => from.splice(Math.floor(rng() * from.length), 1)[0];
  const calm = [1, 2];
  const rising = [3, 4];
  const danger = [5, 6];
  const rounds = [take(calm), take(rising), take(danger)];
  const rest = [...calm, ...rising, ...danger];
  while (rounds.length < n) rounds.push(take(rest));
  for (let i = rounds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rounds[i], rounds[j]] = [rounds[j], rounds[i]];
  }
  return rounds;
}
