// BreathingRoomFigureMesh.ts
// Owns: the crowd-figure meshes. Each figure is a faceless person built from smooth closed lathes:
//   shoes, two legs, hips (or a skirt), a shirt or kurta, two arms with hands, a neck, a head and hair.
//   Clothes, skin and hair are vertex colours, so one material set draws every look. FIGURE_LOOKS
//   holds 16 looks; each comes in 3 levels of detail (LOD 0 for the nearest people, LOD 2 for the
//   farthest). Origin at the feet, +Y up, front = -Z (towards the stage). Unscaled 170 cm tall
//   (FIGURE.baseHeightCm); CrowdController scales Y per figure.
// Fits the layout and the clearance model (checked by tests/breathingRoomFigureMesh.test.ts):
//   - every vertex is inside the 45 x 28 cm footprint ellipse that CrowdLayout keeps apart;
//   - every vertex is at most MODEL_TOLERANCE_CM (2.5) outside figureClearanceCm's model (head
//     sphere r = 11 at y = 159, torso cylinder r = 22.5 up to y = 146). Only the neck, the nape and
//     long hair use that tolerance; capHeights keeps 4 cm of margin (CLEARANCE_MARGIN_CM) for it and
//     the 1 cm sway, so the real distance from the eye stays at or above the 25 cm minimum.
// Head region (texture0.x = 1): head and hair. The figure shader lights it in the eye-test reveal.
// No faces: the crowd is virtual and nobody in it is meant to be anyone.
// @inputs: none (plain module). buildFigureGeometry() is pure (no Lens globals) so it runs under
//   `node --test`; only getFigureMesh() touches MeshBuilder.

import { FIGURE } from "./BreathingRoomGeometry";

export type Rgb = [number, number, number];

export interface FigureLook {
  build: "broad" | "slim";
  lower: "trousers" | "skirt" | "kurta";
  sleeves: "short" | "long";
  hair: "short" | "medium" | "long";
  skin: Rgb;
  hairColor: Rgb;
  top: Rgb; // shirt or kurta
  bottom: Rgb; // trousers, skirt or leggings
  shoes: Rgb;
}

export interface FigurePart {
  name: string;
  firstVertex: number;
  vertexCount: number;
  head: boolean;
  axis: Array<{ y: number; cx: number; cz: number }>; // ring centres, bottom to top (for winding tests)
}

export interface FigureGeometry {
  positions: number[]; // xyz per vertex, cm
  normals: number[]; // xyz per vertex, unit length
  colors: number[]; // rgba per vertex
  head: number[]; // 1 for head and hair vertices, else 0
  indices: number[]; // triangle list, CCW seen from outside
  parts: FigurePart[];
}

export const LOD_COUNT = 3;
/** Nearest figures get LOD 0, the next LOD 1, the rest LOD 2 (CrowdController). */
export const LOD_NEAREST = [40, 140];
/** How far outside the clearance model a vertex may sit (see the header). */
export const MODEL_TOLERANCE_CM = 2.5;

// ─── Palette (light and mid tones: the display is additive, so very dark clothes vanish) ─────

const SKINS: Rgb[] = [
  [0.94, 0.8, 0.68],
  [0.87, 0.68, 0.53],
  [0.78, 0.57, 0.42],
  [0.66, 0.46, 0.33],
  [0.53, 0.36, 0.25],
  [0.43, 0.29, 0.2],
];
const HAIRS: Rgb[] = [
  [0.09, 0.07, 0.06],
  [0.16, 0.11, 0.08],
  [0.27, 0.18, 0.11],
  [0.44, 0.32, 0.2],
  [0.62, 0.6, 0.58],
];
const TOPS: Rgb[] = [
  [0.93, 0.93, 0.91], // white
  [0.55, 0.72, 0.92], // sky
  [0.96, 0.6, 0.22], // saffron
  [0.2, 0.58, 0.6], // teal
  [0.86, 0.7, 0.26], // mustard
  [0.93, 0.56, 0.66], // pink
  [0.5, 0.56, 0.3], // olive
  [0.8, 0.25, 0.22], // red
  [0.66, 0.6, 0.86], // lavender
  [0.6, 0.86, 0.72], // mint
  [0.62, 0.64, 0.67], // grey
  [0.94, 0.89, 0.76], // cream
  [0.24, 0.3, 0.5], // navy
  [0.3, 0.6, 0.38], // green
];
const BOTTOMS: Rgb[] = [
  [0.3, 0.4, 0.58], // denim
  [0.2, 0.25, 0.38], // dark denim
  [0.74, 0.67, 0.5], // khaki
  [0.22, 0.22, 0.24], // charcoal
  [0.46, 0.47, 0.51], // grey
  [0.9, 0.9, 0.88], // white
  [0.38, 0.42, 0.28], // olive
  [0.44, 0.32, 0.23], // brown
];
const SHOES: Rgb[] = [
  [0.92, 0.92, 0.92],
  [0.22, 0.22, 0.24],
  [0.42, 0.3, 0.2],
  [0.56, 0.56, 0.6],
];

// Small deterministic PRNG, so the 16 looks are the same on every run.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, list: T[]): T {
  return list[Math.min(list.length - 1, Math.floor(r() * list.length))];
}

/** The crowd's looks: half broad and half slim builds, mixed clothes, skin tones and hair. */
export function makeFigureLooks(count: number, seed: number): FigureLook[] {
  const r = mulberry32(seed);
  const looks: FigureLook[] = [];
  for (let i = 0; i < count; i++) {
    const build: FigureLook["build"] = i % 2 === 0 ? "broad" : "slim";
    const u = r();
    const lower: FigureLook["lower"] =
      build === "slim" ? (u < 0.4 ? "trousers" : u < 0.7 ? "kurta" : "skirt") : u < 0.7 ? "trousers" : "kurta";
    const h = r();
    const hair: FigureLook["hair"] =
      build === "slim" ? (h < 0.2 ? "short" : h < 0.45 ? "medium" : "long") : h < 0.65 ? "short" : "medium";
    const top = pick(r, TOPS);
    let bottom = pick(r, BOTTOMS);
    if (lower === "skirt") bottom = pick(r, TOPS);
    looks.push({
      build,
      lower,
      sleeves: r() < 0.5 ? "short" : "long",
      hair,
      skin: pick(r, SKINS),
      hairColor: pick(r, HAIRS),
      top,
      bottom,
      shoes: pick(r, SHOES),
    });
  }
  return looks;
}

export const FIGURE_LOOKS: FigureLook[] = makeFigureLooks(16, 20261205);

// ─── Lathe builder ──────────────────────────────────────────────────────────

interface Ring {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  col?: Rgb; // defaults to the part colour
  maxLod?: number; // ring kept only for lod <= maxLod (default: every LOD)
}

interface Pole {
  y: number;
  cx?: number;
  cz?: number;
  col?: Rgb;
}

// A closed solid of horizontal elliptic rings between two poles, smooth normals, CCW outward.
// Vertex order: bottom pole, ring 0 (segments verts), ..., ring n-1, top pole.
function addLathe(
  g: FigureGeometry,
  name: string,
  bottom: Pole,
  allRings: Ring[],
  top: Pole,
  segments: number,
  color: Rgb,
  lod: number,
  head: boolean,
): void {
  const rings = allRings.filter((rg) => rg.maxLod === undefined || lod <= rg.maxLod);
  const base = g.positions.length / 3;
  const pos: number[] = [];
  const col: Rgb[] = [];

  pos.push(bottom.cx ?? 0, bottom.y, bottom.cz ?? 0);
  col.push(bottom.col ?? rings[0].col ?? color);
  for (const rg of rings) {
    const cx = rg.cx ?? 0;
    const cz = rg.cz ?? 0;
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      pos.push(cx + rg.rx * Math.cos(th), rg.y, cz + rg.rz * Math.sin(th));
      col.push(rg.col ?? color);
    }
  }
  pos.push(top.cx ?? 0, top.y, top.cz ?? 0);
  col.push(top.col ?? rings[rings.length - 1].col ?? color);

  const vertexCount = pos.length / 3;
  const bottomIdx = 0;
  const topIdx = vertexCount - 1;
  const ring = (j: number, i: number): number => 1 + j * segments + (i % segments);

  const tris: number[] = [];
  for (let i = 0; i < segments; i++) tris.push(bottomIdx, ring(0, i), ring(0, i + 1));
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const bl = ring(j, i);
      const br = ring(j + 1, i);
      const tl = ring(j, i + 1);
      const tr = ring(j + 1, i + 1);
      tris.push(bl, br, tr, bl, tr, tl);
    }
  }
  const last = rings.length - 1;
  for (let i = 0; i < segments; i++) tris.push(ring(last, i), topIdx, ring(last, i + 1));

  // Smooth normals: area-weighted sum of the face normals around each vertex.
  const nrm = new Array<number>(vertexCount * 3).fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3;
    const b = tris[t + 1] * 3;
    const c = tris[t + 2] * 3;
    const e1x = pos[b] - pos[a];
    const e1y = pos[b + 1] - pos[a + 1];
    const e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a];
    const e2y = pos[c + 1] - pos[a + 1];
    const e2z = pos[c + 2] - pos[a + 2];
    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) {
      nrm[v] += fx;
      nrm[v + 1] += fy;
      nrm[v + 2] += fz;
    }
  }
  for (let v = 0; v < vertexCount * 3; v += 3) {
    const len = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
    nrm[v] /= len;
    nrm[v + 1] /= len;
    nrm[v + 2] /= len;
  }

  for (let k = 0; k < pos.length; k++) g.positions.push(pos[k]);
  for (let k = 0; k < nrm.length; k++) g.normals.push(nrm[k]);
  for (const c of col) g.colors.push(c[0], c[1], c[2], 1);
  for (let v = 0; v < vertexCount; v++) g.head.push(head ? 1 : 0);
  for (const t of tris) g.indices.push(base + t);
  g.parts.push({
    name,
    firstVertex: base,
    vertexCount,
    head,
    axis: [
      { y: bottom.y, cx: bottom.cx ?? 0, cz: bottom.cz ?? 0 },
      ...rings.map((rg) => ({ y: rg.y, cx: rg.cx ?? 0, cz: rg.cz ?? 0 })),
      { y: top.y, cx: top.cx ?? 0, cz: top.cz ?? 0 },
    ],
  });
}

// Segments per ring, by LOD: [torso, limbs, head].
const SEGMENTS: Array<[number, number, number]> = [
  [12, 8, 18],
  [8, 6, 10],
  [6, 4, 6],
];

// ─── The person ─────────────────────────────────────────────────────────────

interface Build {
  shoulderRx: number;
  chestRx: number;
  chestRz: number;
  waistRx: number;
  hipsRx: number;
  armX: number;
}

const BUILDS: Record<FigureLook["build"], Build> = {
  broad: { shoulderRx: 17.6, chestRx: 15.4, chestRz: 11.4, waistRx: 14.0, hipsRx: 15.4, armX: 18.2 },
  slim: { shoulderRx: 16.0, chestRx: 14.2, chestRz: 11.6, waistRx: 12.4, hipsRx: 16.2, armX: 17.0 },
};

/** Pure: the vertex and index data of one look at one level of detail (cm, scale 1). */
export function buildFigureGeometry(look: FigureLook, lod: number): FigureGeometry {
  const g: FigureGeometry = { positions: [], normals: [], colors: [], head: [], indices: [], parts: [] };
  const [segBody, segLimb, segHead] = SEGMENTS[Math.max(0, Math.min(LOD_COUNT - 1, lod))];
  const b = BUILDS[look.build];
  const legColor = look.lower === "trousers" ? look.bottom : look.lower === "kurta" ? look.bottom : look.skin;
  const sleeve = look.top;
  const shortSleeves = look.sleeves === "short";

  // Shoes (LOD 0 and 1); LOD 2 paints the bottom of the leg instead.
  for (const side of [-1, 1]) {
    const cx = side * 8.6;
    if (lod <= 1) {
      addLathe(
        g,
        side < 0 ? "shoeL" : "shoeR",
        { y: 0, cx, cz: -2.2 },
        [
          { y: 0.6, rx: 4.3, rz: 10.0, cx, cz: -2.2 },
          { y: 4.0, rx: 4.7, rz: 10.4, cx, cz: -2.4, maxLod: 0 },
          { y: 7.5, rx: 3.9, rz: 6.4, cx, cz: 0 },
        ],
        { y: 9.5, cx, cz: 0.8 },
        segLimb,
        look.shoes,
        lod,
        false,
      );
    }
    // Leg: ankle to the top of the thigh, inside the hips.
    const legBottom: Pole = lod <= 1 ? { y: 6, cx: side * 9, cz: 0.6 } : { y: 0, cx: side * 9, cz: -0.5, col: look.shoes };
    const legRings: Ring[] = [];
    if (lod > 1) legRings.push({ y: 3, rx: 4.4, rz: 7.0, cx: side * 9, cz: -1.5, col: look.shoes });
    legRings.push(
      { y: 10, rx: 3.6, rz: 4.0, cx: side * 9, cz: 0.6 },
      { y: 32, rx: 5.2, rz: 5.8, cx: side * 8.9, cz: 1.2, maxLod: 1 },
      { y: 49, rx: 5.0, rz: 5.4, cx: side * 8.8, cz: -0.2 },
      { y: 68, rx: 7.0, rz: 7.6, cx: side * 8.5, cz: 0, maxLod: 1 },
      { y: 84, rx: 8.0, rz: 8.6, cx: side * 8.2, cz: 0.2 },
    );
    addLathe(g, side < 0 ? "legL" : "legR", legBottom, legRings, { y: 88, cx: side * 7.5, cz: 0.2 }, segLimb, legColor, lod, false);
  }

  // Hips (trousers or skirt). A kurta covers them, so it has none.
  if (look.lower === "trousers") {
    addLathe(
      g,
      "hips",
      { y: 74, cz: 0.4 },
      [
        { y: 80, rx: 14.6, rz: 9.8, cz: 0.4 },
        { y: 90, rx: b.hipsRx, rz: 11.2, cz: 0.8, maxLod: 1 },
        { y: 100, rx: b.waistRx + 0.4, rz: 10.4, cz: 0.2 },
      ],
      { y: 103, cz: 0.2 },
      segBody,
      look.bottom,
      lod,
      false,
    );
  } else if (look.lower === "skirt") {
    addLathe(
      g,
      "skirt",
      { y: 44, cz: 0.4 },
      [
        { y: 46, rx: 18.6, rz: 13.2, cz: 0.4 },
        { y: 70, rx: 17.2, rz: 12.4, cz: 0.6, maxLod: 1 },
        { y: 90, rx: b.hipsRx, rz: 11.2, cz: 0.8 },
        { y: 100, rx: b.waistRx + 0.4, rz: 10.4, cz: 0.2 },
      ],
      { y: 103, cz: 0.2 },
      segBody,
      look.bottom,
      lod,
      false,
    );
  }

  // Shirt, or a kurta down to the knees.
  const topRings: Ring[] = [];
  let topBottom: Pole = { y: 95, cz: 0.2 };
  if (look.lower === "kurta") {
    topBottom = { y: 56, cz: 0.4 };
    topRings.push({ y: 58, rx: 17.6, rz: 12.8, cz: 0.4 }, { y: 80, rx: b.hipsRx + 0.6, rz: 11.8, cz: 0.6, maxLod: 1 });
  } else {
    topRings.push({ y: 97, rx: b.waistRx + 0.6, rz: 10.6, cz: 0.2 });
  }
  topRings.push(
    { y: 110, rx: b.waistRx, rz: 10.2, cz: -0.2, maxLod: 1 },
    { y: 124, rx: b.chestRx, rz: b.chestRz, cz: -0.6 },
    { y: 135.5, rx: b.shoulderRx, rz: 9.6, cz: 0.4 },
    { y: 141, rx: 10.5, rz: 7.6, cz: 0.6, maxLod: 1 },
  );
  addLathe(g, "top", topBottom, topRings, { y: 144.5, cz: 0.6 }, segBody, look.top, lod, false);

  // Arms: sleeve, then skin below the sleeve; LOD 0 adds hands.
  for (const side of [-1, 1]) {
    const x = (dx: number): number => side * (b.armX + dx);
    const skinBelow = (y: number): Rgb => (y < (shortSleeves ? 121 : 84) ? look.skin : sleeve);
    const armRings: Ring[] = [
      { y: 81, rx: 1.9, rz: 2.7, cx: x(0.2), cz: -2.4 },
      { y: 95, rx: 2.9, rz: 3.6, cx: x(0.4), cz: -2.0, maxLod: 1 },
      { y: 108, rx: 3.4, rz: 3.7, cx: x(0.4), cz: -0.8 },
    ];
    if (shortSleeves && lod === 0) {
      // Two close rings make a crisp sleeve edge.
      armRings.push({ y: 120.6, rx: 4.0, rz: 4.3, cx: x(-0.2), cz: -0.2 }, { y: 121.2, rx: 4.4, rz: 4.7, cx: x(-0.2), cz: -0.2, col: sleeve });
    }
    armRings.push(
      { y: 124, rx: 4.2, rz: 4.5, cx: x(0), cz: 0, maxLod: 1 },
      { y: 135, rx: 4.7, rz: 5.4, cx: x(-0.6), cz: 0.2 },
    );
    for (const rg of armRings) if (!rg.col) rg.col = skinBelow(rg.y);
    const handTip: Pole = lod === 0 ? { y: 79.5, cx: x(0.2), cz: -2.4 } : { y: 73, cx: x(0.2), cz: -2.6, col: look.skin };
    addLathe(g, side < 0 ? "armL" : "armR", handTip, armRings, { y: 139.5, cx: x(-1.6), cz: 0.2 }, segLimb, sleeve, lod, false);
    if (lod === 0) {
      addLathe(
        g,
        side < 0 ? "handL" : "handR",
        { y: 68.6, cx: x(0.2), cz: -2.6 },
        [
          { y: 71, rx: 1.7, rz: 3.0, cx: x(0.2), cz: -2.6 },
          { y: 76, rx: 2.0, rz: 3.6, cx: x(0.2), cz: -2.5 },
        ],
        { y: 81.5, cx: x(0.2), cz: -2.4 },
        6,
        look.skin,
        lod,
        false,
      );
    }
  }

  // Neck.
  addLathe(
    g,
    "neck",
    { y: 136, cz: 0.6 },
    [
      { y: 139, rx: 5.6, rz: 5.8, cz: 0.8 },
      { y: 145, rx: 5.0, rz: 5.4, cz: 0.8, maxLod: 1 },
      { y: 148, rx: 4.6, rz: 4.9, cz: 0.6 },
    ],
    { y: 150, cz: 0.6 },
    segLimb,
    look.skin,
    lod,
    false,
  );

  // Head: chin to crown, 21 cm tall, 15.8 x 19.2 cm.
  addLathe(
    g,
    "head",
    { y: 148.6, cz: -1.2 },
    [
      { y: 150.5, rx: 4.8, rz: 5.2, cz: -1.4 },
      { y: 152.2, rx: 6.2, rz: 7.0, cz: -0.9, maxLod: 0 },
      { y: 154, rx: 7.2, rz: 8.4, cz: -0.3, maxLod: 1 },
      { y: 156.5, rx: 7.7, rz: 9.2, cz: 0.0, maxLod: 0 },
      { y: 159, rx: 7.9, rz: 9.6, cz: 0.2 },
      { y: 161.6, rx: 7.7, rz: 9.35, cz: 0.3, maxLod: 0 },
      { y: 164, rx: 7.4, rz: 9.0, cz: 0.4 },
      { y: 166, rx: 6.5, rz: 7.9, cz: 0.35, maxLod: 0 },
      { y: 167.5, rx: 5.0, rz: 6.2, cz: 0.3, maxLod: 1 },
      { y: 168.7, rx: 3.4, rz: 4.2, cz: 0.3, maxLod: 0 },
    ],
    { y: 169.6, cz: 0.3 },
    segHead,
    look.skin,
    lod,
    true,
  );

  // Hair: a cap just outside the head at the head's own ring heights (so the two never cross and
  // flicker). It is shifted back, so the face stays clear below a hairline at about 161 cm.
  const hairRings: Ring[] = [];
  let hairBottom: Pole = { y: 156.6, cz: 2.5 };
  if (look.hair !== "short") {
    hairBottom = { y: 152.6, cz: 3.5 };
    hairRings.push(
      { y: 154, rx: 7.8, rz: 8.45, cz: 0.25, maxLod: 1 },
      { y: 156.5, rx: 8.3, rz: 9.3, cz: 0.5, maxLod: 0 },
    );
  }
  hairRings.push(
    { y: 159, rx: 8.5, rz: 9.65, cz: 0.75 },
    { y: 161.6, rx: 8.3, rz: 9.65, cz: 0.58, maxLod: 0 },
    { y: 164, rx: 8.0, rz: 9.6, cz: 0.4 },
    { y: 166, rx: 7.1, rz: 8.45, cz: 0.35, maxLod: 0 },
    { y: 167.5, rx: 5.6, rz: 6.8, cz: 0.3, maxLod: 1 },
    { y: 168.7, rx: 4.0, rz: 4.8, cz: 0.3, maxLod: 0 },
  );
  addLathe(g, "hair", hairBottom, hairRings, { y: 170, cz: 0.3 }, segHead, look.hairColor, lod, true);

  if (look.hair === "long") {
    addLathe(
      g,
      "longHair",
      { y: 126, cz: 9.6 },
      [
        { y: 128, rx: 9.2, rz: 2.6, cz: 10.0 },
        { y: 140, rx: 8.8, rz: 2.6, cz: 9.8, maxLod: 1 },
        { y: 151, rx: 6.0, rz: 2.4, cz: 8.0 },
      ],
      { y: 155, cz: 6.0 },
      segLimb,
      look.hairColor,
      lod,
      true,
    );
  }

  return g;
}

// ─── Lens Studio runtime ────────────────────────────────────────────────────

// Cache: one RenderMesh per (look, LOD), shared by every figure. Builders stay referenced because
// each RenderMesh stays linked to its builder.
const builders: MeshBuilder[] = [];
const meshes: Array<Array<RenderMesh | null>> = [];
const triangles: number[][] = [];

// Vertex layout: position (3) + normal (3) + texture0 (2) + color (4).
// texture0 = (head mask 0/1, y / FIGURE.baseHeightCm).
export function getFigureMesh(lookIndex: number, lod: number): RenderMesh {
  const li = ((lookIndex % FIGURE_LOOKS.length) + FIGURE_LOOKS.length) % FIGURE_LOOKS.length;
  const l = Math.max(0, Math.min(LOD_COUNT - 1, lod));
  if (!meshes[li]) meshes[li] = new Array<RenderMesh | null>(LOD_COUNT).fill(null);
  if (!triangles[li]) triangles[li] = new Array<number>(LOD_COUNT).fill(0);
  const cached = meshes[li][l];
  if (cached) return cached;

  const g = buildFigureGeometry(FIGURE_LOOKS[li], l);
  const builder = new MeshBuilder([
    { name: "position", components: 3 },
    { name: "normal", components: 3, normalized: true },
    { name: "texture0", components: 2 },
    { name: "color", components: 4 },
  ]);
  builder.topology = MeshTopology.Triangles;
  builder.indexType = MeshIndexType.UInt16;

  const vertexCount = g.positions.length / 3;
  const interleaved: number[] = [];
  for (let v = 0; v < vertexCount; v++) {
    const y = g.positions[v * 3 + 1];
    interleaved.push(
      g.positions[v * 3], y, g.positions[v * 3 + 2],
      g.normals[v * 3], g.normals[v * 3 + 1], g.normals[v * 3 + 2],
      g.head[v], y / FIGURE.baseHeightCm,
      g.colors[v * 4], g.colors[v * 4 + 1], g.colors[v * 4 + 2], g.colors[v * 4 + 3],
    );
  }
  builder.appendVerticesInterleaved(interleaved);
  builder.appendIndices(g.indices);
  builder.updateMesh();
  if (!builder.isValid()) {
    print("BreathingRoomFigureMesh: MeshBuilder data is not valid (look " + li + ", LOD " + l + ")");
  }
  builders.push(builder);
  const mesh = builder.getMesh();
  meshes[li][l] = mesh;
  triangles[li][l] = g.indices.length / 3;
  return mesh;
}

/** Triangles in one look at one LOD (builds it on first call). */
export function getFigureTriangleCount(lookIndex: number, lod: number): number {
  getFigureMesh(lookIndex, lod);
  const li = ((lookIndex % FIGURE_LOOKS.length) + FIGURE_LOOKS.length) % FIGURE_LOOKS.length;
  return triangles[li][Math.max(0, Math.min(LOD_COUNT - 1, lod))];
}

/** Which LOD a figure gets from its nearness rank (0 = nearest to the user). */
export function lodForRank(rank: number): number {
  if (rank < LOD_NEAREST[0]) return 0;
  if (rank < LOD_NEAREST[1]) return 1;
  return 2;
}
