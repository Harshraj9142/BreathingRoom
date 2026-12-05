// Node tests for BreathingRoomFigureMesh.buildFigureGeometry: triangle budget, counter-clockwise
// outward winding (Lens culls back faces), the 45 x 28 cm footprint, the head/torso split the figure
// shader relies on, and that the mesh stays inside the eye-clearance model. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFigureGeometry } from "../Assets/Scripts/BreathingRoomFigureMesh.ts";
import { FIGURE } from "../Assets/Scripts/BreathingRoomGeometry.ts";
import { FIGURE_HEAD_START_Y } from "../Assets/Scripts/BreathingRoomSceneContracts.ts";

const MAX_TRIANGLES = 200; // plan budget for one figure (about 215 figures at 6 per m²)
const EPS = 1e-6;

const g = buildFigureGeometry();
const vertexCount = g.positions.length / 3;
const isHead = (i: number): boolean => i >= g.torsoVertexCount;
const pos = (i: number): number[] => g.positions.slice(i * 3, i * 3 + 3);
const nrm = (i: number): number[] => g.normals.slice(i * 3, i * 3 + 3);
const rgba = (i: number): number[] => g.colors.slice(i * 4, i * 4 + 4);

test("fits the low-poly budget with valid UInt16 indices", () => {
  assert.equal(g.positions.length % 3, 0);
  assert.equal(g.normals.length, g.positions.length);
  assert.equal(g.colors.length, vertexCount * 4);
  assert.equal(g.indices.length % 3, 0);
  const triangles = g.indices.length / 3;
  assert.ok(triangles <= MAX_TRIANGLES, `${triangles} triangles`);
  assert.ok(vertexCount < 65536);
  assert.ok(g.torsoVertexCount > 0 && g.torsoVertexCount < vertexCount);
  for (const i of g.indices) assert.ok(Number.isInteger(i) && i >= 0 && i < vertexCount);
  for (const x of [...g.positions, ...g.normals, ...g.colors]) assert.ok(Number.isFinite(x));
});

test("every triangle winds counter-clockwise seen from outside", () => {
  let torsoVolume = 0;
  let headVolume = 0;
  for (let t = 0; t < g.indices.length; t += 3) {
    const [ia, ib, ic] = [g.indices[t], g.indices[t + 1], g.indices[t + 2]];
    // A triangle never mixes torso and head vertices (two separate closed parts).
    assert.ok(isHead(ia) === isHead(ib) && isHead(ib) === isHead(ic), `triangle ${t / 3} spans both parts`);
    const a = pos(ia);
    const b = pos(ib);
    const c = pos(ic);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // Outward = away from the vertical axis at the triangle's height (the profiles have no overhangs).
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cz = (a[2] + b[2] + c[2]) / 3;
    assert.ok(n[0] * cx + n[2] * cz > 0, `triangle ${t / 3} faces inward`);
    // Signed volume (divergence theorem): positive for each closed, outward-wound part.
    const vol = (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    if (isHead(ia)) headVolume += vol;
    else torsoVolume += vol;
  }
  assert.ok(torsoVolume > 0, `torso volume ${torsoVolume.toFixed(0)}`);
  // Head: a low-poly sphere of r = 11 holds most of (4/3) pi r^3 = 5575 cm^3.
  assert.ok(headVolume > 0.7 * 5575 && headVolume < 5575, `head volume ${headVolume.toFixed(0)}`);
});

test("origin at the feet, 170 cm tall, inside the 45 x 28 cm footprint", () => {
  let minY = Infinity;
  let maxY = -Infinity;
  let maxX = 0;
  for (let i = 0; i < vertexCount; i++) {
    const [x, y, z] = pos(i);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    maxX = Math.max(maxX, Math.abs(x));
    const e = (x / (FIGURE.widthCm / 2)) ** 2 + (z / (FIGURE.depthCm / 2)) ** 2;
    assert.ok(e <= 1 + EPS, `vertex ${i} outside the footprint ellipse`);
  }
  assert.ok(Math.abs(minY) < EPS, `feet at y = ${minY}`);
  assert.ok(Math.abs(maxY - FIGURE.baseHeightCm) < EPS, `top at y = ${maxY}`);
  // Shoulders reach the full footprint width, so CrowdLayout's non-overlap spacing is what you see.
  assert.ok(Math.abs(maxX - FIGURE.widthCm / 2) < EPS, `max half-width ${maxX}`);
});

test("head and torso split at FIGURE_HEAD_START_Y and stay inside the clearance model", () => {
  const r = FIGURE.headDiameterCm / 2;
  const headCenterY = FIGURE.baseHeightCm - r;
  const torsoTop = FIGURE.baseHeightCm - FIGURE.headDiameterCm - FIGURE.neckGapCm;
  for (let i = 0; i < vertexCount; i++) {
    const p = pos(i);
    const c = rgba(i);
    // The figure shader picks the head by object-space Y; the vertex split must agree with it.
    assert.equal(isHead(i), p[1] >= FIGURE_HEAD_START_Y, `vertex ${i} at y = ${p[1]}`);
    assert.equal(c[3], 1);
    if (isHead(i)) {
      const d = Math.hypot(p[0], p[1] - headCenterY, p[2]);
      assert.ok(d <= r + EPS, `head vertex ${i} outside the r = ${r} sphere`);
      assert.ok(Math.abs(c[0] - 230 / 255) < EPS && Math.abs(c[1] - 248 / 255) < EPS, "head colour #E6F8FF");
    } else {
      assert.ok(p[1] <= torsoTop + EPS, `torso vertex ${i} above ${torsoTop}`);
      assert.ok(Math.hypot(p[0], p[2]) <= FIGURE.widthCm / 2 + EPS, "torso inside the 22.5 cm cylinder");
      assert.ok(Math.abs(c[0] - 191 / 255) < EPS && Math.abs(c[1] - 239 / 255) < EPS, "torso colour #BFEFFF");
    }
  }
});

test("normals are unit length and point outward", () => {
  for (let i = 0; i < vertexCount; i++) {
    const p = pos(i);
    const n = nrm(i);
    assert.ok(Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) < 1e-9, `normal ${i} not unit`);
    assert.ok(n[0] * p[0] + n[2] * p[2] >= -EPS, `normal ${i} points inward`);
  }
});
