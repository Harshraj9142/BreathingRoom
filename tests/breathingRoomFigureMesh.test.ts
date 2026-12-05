// Node tests for BreathingRoomFigureMesh: every look at every level of detail is valid mesh data,
// winds counter-clockwise outward (Lens culls back faces), stays inside the 45 x 28 cm footprint,
// stays within MODEL_TOLERANCE_CM of the eye-clearance model, marks only head and hair as head,
// and fits the triangle budget per LOD. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildFigureGeometry,
  FIGURE_LOOKS,
  LOD_COUNT,
  LOD_NEAREST,
  lodForRank,
  makeFigureLooks,
  MODEL_TOLERANCE_CM,
  type FigureGeometry,
} from "../Assets/Scripts/BreathingRoomFigureMesh.ts";
import { CLEARANCE_MARGIN_CM, FIGURE } from "../Assets/Scripts/BreathingRoomGeometry.ts";

// Per-figure triangle budget by LOD. At 6 per m² (about 215 figures): 40 x LOD 0 + 100 x LOD 1 +
// 75 x LOD 2 stays near 140k triangles.
const MAX_TRIANGLES = [1500, 760, 320];
const EPS = 1e-6;

const all: Array<{ look: number; lod: number; g: FigureGeometry }> = [];
for (let look = 0; look < FIGURE_LOOKS.length; look++) {
  for (let lod = 0; lod < LOD_COUNT; lod++) all.push({ look, lod, g: buildFigureGeometry(FIGURE_LOOKS[look], lod) });
}
const label = (c: { look: number; lod: number }): string => `look ${c.look} LOD ${c.lod}`;

test("16 fixed looks with both builds, every kind of clothes and every hair length", () => {
  assert.equal(FIGURE_LOOKS.length, 16);
  assert.deepEqual(makeFigureLooks(16, 20261205), FIGURE_LOOKS); // deterministic
  const has = (f: (l: (typeof FIGURE_LOOKS)[number]) => boolean): boolean => FIGURE_LOOKS.some(f);
  for (const build of ["broad", "slim"]) assert.ok(has((l) => l.build === build), build);
  for (const lower of ["trousers", "skirt", "kurta"]) assert.ok(has((l) => l.lower === lower), lower);
  for (const hair of ["short", "medium", "long"]) assert.ok(has((l) => l.hair === hair), hair);
  for (const sleeves of ["short", "long"]) assert.ok(has((l) => l.sleeves === sleeves), sleeves);
  assert.ok(new Set(FIGURE_LOOKS.map((l) => l.skin.join())).size >= 4, "at least 4 skin tones");
});

test("valid UInt16 mesh data within the triangle budget per LOD", () => {
  for (const c of all) {
    const g = c.g;
    const n = g.positions.length / 3;
    assert.equal(g.positions.length % 3, 0);
    assert.equal(g.normals.length, g.positions.length);
    assert.equal(g.colors.length, n * 4);
    assert.equal(g.head.length, n);
    assert.equal(g.indices.length % 3, 0);
    assert.ok(n < 65536);
    const tris = g.indices.length / 3;
    assert.ok(tris <= MAX_TRIANGLES[c.lod], `${label(c)}: ${tris} triangles`);
    for (const i of g.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n);
    for (const x of [...g.positions, ...g.normals]) assert.ok(Number.isFinite(x));
    for (let v = 0; v < n; v++) {
      for (let k = 0; k < 3; k++) {
        const col = g.colors[v * 4 + k];
        assert.ok(col >= 0 && col <= 1, `${label(c)}: colour out of range`);
      }
      assert.equal(g.colors[v * 4 + 3], 1);
    }
  }
  // Fewer triangles at every step down.
  for (let look = 0; look < FIGURE_LOOKS.length; look++) {
    const t = [0, 1, 2].map((lod) => all[look * LOD_COUNT + lod].g.indices.length / 3);
    assert.ok(t[0] > t[1] && t[1] > t[2], `look ${look}: ${t.join(" > ")}`);
  }
});

test("every triangle winds counter-clockwise, outward from its part's axis", () => {
  for (const c of all) {
    const g = c.g;
    const pos = (i: number): number[] => g.positions.slice(i * 3, i * 3 + 3);
    for (const part of g.parts) {
      const end = part.firstVertex + part.vertexCount;
      const axisAt = (y: number): { cx: number; cz: number } => {
        const a = part.axis;
        if (y <= a[0].y) return a[0];
        for (let k = 1; k < a.length; k++) {
          if (y <= a[k].y) {
            const u = (y - a[k - 1].y) / (a[k].y - a[k - 1].y || 1);
            return { cx: a[k - 1].cx + u * (a[k].cx - a[k - 1].cx), cz: a[k - 1].cz + u * (a[k].cz - a[k - 1].cz) };
          }
        }
        return a[a.length - 1];
      };
      let volume = 0;
      for (let t = 0; t < g.indices.length; t += 3) {
        const [ia, ib, ic] = [g.indices[t], g.indices[t + 1], g.indices[t + 2]];
        const inPart = (i: number): boolean => i >= part.firstVertex && i < end;
        if (!inPart(ia)) continue;
        assert.ok(inPart(ib) && inPart(ic), `${label(c)}: triangle spans two parts`);
        const a = pos(ia);
        const b = pos(ib);
        const cc = pos(ic);
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
        const nx = u[1] * v[2] - u[2] * v[1];
        const nz = u[0] * v[1] - u[1] * v[0];
        const my = (a[1] + b[1] + cc[1]) / 3;
        const ax = axisAt(my);
        const ox = (a[0] + b[0] + cc[0]) / 3 - ax.cx;
        const oz = (a[2] + b[2] + cc[2]) / 3 - ax.cz;
        assert.ok(nx * ox + nz * oz > 0, `${label(c)} ${part.name}: triangle ${t / 3} faces inward`);
        volume += (a[0] * (b[1] * cc[2] - b[2] * cc[1]) - a[1] * (b[0] * cc[2] - b[2] * cc[0]) + a[2] * (b[0] * cc[1] - b[1] * cc[0])) / 6;
      }
      assert.ok(volume > 0, `${label(c)} ${part.name}: volume ${volume.toFixed(1)}`);
    }
  }
});

test("feet on the floor, 170 cm tall, inside the 45 x 28 cm footprint", () => {
  const hw = FIGURE.widthCm / 2;
  const hd = FIGURE.depthCm / 2;
  for (const c of all) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < c.g.positions.length; i += 3) {
      const [x, y, z] = [c.g.positions[i], c.g.positions[i + 1], c.g.positions[i + 2]];
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const e = (x / hw) ** 2 + (z / hd) ** 2;
      assert.ok(e <= 1 + EPS, `${label(c)}: vertex at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}) outside the footprint (${e.toFixed(3)})`);
    }
    assert.ok(Math.abs(minY) < EPS, `${label(c)}: feet at y = ${minY}`);
    assert.ok(Math.abs(maxY - FIGURE.baseHeightCm) < EPS, `${label(c)}: top at y = ${maxY}`);
  }
});

// Distance outside figureClearanceCm's model (head sphere and torso cylinder), for a figure scaled
// in Y by s. 0 inside.
function outsideModel(x: number, y: number, z: number, s: number): number {
  const r = FIGURE.headDiameterCm / 2;
  const headY = FIGURE.baseHeightCm * s - r * s;
  const rH = r * Math.max(1, s);
  const dHead = Math.max(0, Math.hypot(x, y - headY, z) - rH);
  const yTop = (FIGURE.baseHeightCm - FIGURE.headDiameterCm - FIGURE.neckGapCm) * s;
  const radial = Math.max(0, Math.hypot(x, z) - FIGURE.widthCm / 2);
  const vertical = y > yTop ? y - yTop : y < 0 ? -y : 0;
  return Math.min(dHead, Math.hypot(radial, vertical));
}

test("within the clearance model's tolerance at the shortest, base and tallest heights", () => {
  const maxSwayCm = 1; // BreathingRoomCrowdController swayAmpCm; swayCm never exceeds its amplitude
  assert.ok(MODEL_TOLERANCE_CM + maxSwayCm <= CLEARANCE_MARGIN_CM, "the tolerance and the sway must fit inside capHeights' margin");
  for (const s of [140 / 170, 1, 190 / 170]) {
    for (const c of all) {
      let worst = 0;
      for (let i = 0; i < c.g.positions.length; i += 3) {
        const d = outsideModel(c.g.positions[i], c.g.positions[i + 1] * s, c.g.positions[i + 2], s);
        worst = Math.max(worst, d);
      }
      assert.ok(worst <= MODEL_TOLERANCE_CM + EPS, `${label(c)} at scale ${s.toFixed(2)}: ${worst.toFixed(2)} cm outside`);
    }
  }
});

test("only head and hair are marked as head; the head sits at the top", () => {
  for (const c of all) {
    for (const part of c.g.parts) {
      const expectHead = part.name === "head" || part.name === "hair" || part.name === "longHair";
      assert.equal(part.head, expectHead, `${label(c)} ${part.name}`);
      for (let v = part.firstVertex; v < part.firstVertex + part.vertexCount; v++) {
        assert.equal(c.g.head[v], expectHead ? 1 : 0);
        if (part.name === "head" || part.name === "hair") assert.ok(c.g.positions[v * 3 + 1] >= 148, `${label(c)} ${part.name} vertex below the chin`);
      }
    }
  }
});

test("normals are unit length", () => {
  for (const c of all) {
    for (let i = 0; i < c.g.normals.length; i += 3) {
      const len = Math.hypot(c.g.normals[i], c.g.normals[i + 1], c.g.normals[i + 2]);
      assert.ok(Math.abs(len - 1) < 1e-9, `${label(c)}: normal ${i / 3} not unit`);
    }
  }
});

test("LOD by nearness rank", () => {
  assert.equal(lodForRank(0), 0);
  assert.equal(lodForRank(LOD_NEAREST[0] - 1), 0);
  assert.equal(lodForRank(LOD_NEAREST[0]), 1);
  assert.equal(lodForRank(LOD_NEAREST[1] - 1), 1);
  assert.equal(lodForRank(LOD_NEAREST[1]), 2);
  assert.equal(lodForRank(400), 2);
});
