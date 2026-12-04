// Node maths tests for CrowdLayout. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildLayout,
  bodiesInCell,
  nearestCell,
  footprintSeparation,
  patternFor,
  fillOrder,
  correctAnswer,
  quizRounds,
  LEVELS,
  CELL_CM,
  MIN_DENSITY,
  MAX_DENSITY,
} from "../Assets/Scripts/CrowdLayout.ts";

const DENSITIES = [1, 2, 3, 4, 5, 6];
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

test("patterns: no footprint overlap inside a cell or across cell borders", () => {
  for (const d of DENSITIES) {
    const p = patternFor(d);
    assert.equal(p.length, d);
    const pts: Array<[number, number]> = [];
    for (let ci = -1; ci <= 1; ci++)
      for (let ck = -1; ck <= 1; ck++) for (const [x, z] of p) pts.push([x + ci * CELL_CM, z + ck * CELL_CM]);
    for (let a = 0; a < pts.length; a++)
      for (let b = a + 1; b < pts.length; b++)
        assert.ok(
          footprintSeparation(pts[a][0], pts[a][1], pts[b][0], pts[b][1]) >= 1,
          `density ${d}: slots ${pts[a]} and ${pts[b]} overlap`,
        );
  }
});

test("every square metre holds exactly `density` people (no user)", () => {
  for (const d of DENSITIES)
    for (const seed of SEEDS.slice(0, 50)) {
      const L = buildLayout({ density: d, widthCm: 600, depthCm: 600, seed });
      assert.equal(L.bodies.length, d * 36);
      for (let i = 0; i < L.cols; i++)
        for (let k = 0; k < L.rows; k++) {
          const inCell = bodiesInCell(L, i, k);
          assert.equal(inCell.length, d, `density ${d} seed ${seed} cell ${i},${k}`);
          const minX = L.originX + i * CELL_CM, minZ = L.originZ + k * CELL_CM;
          for (const b of inCell) {
            assert.ok(b.x > minX && b.x < minX + CELL_CM, "centre inside its cell (x)");
            assert.ok(b.z > minZ && b.z < minZ + CELL_CM, "centre inside its cell (z)");
          }
        }
    }
});

test("no two bodies overlap after jitter, over 200 seeds per density", () => {
  for (const d of DENSITIES)
    for (const seed of SEEDS) {
      const L = buildLayout({ density: d, widthCm: 600, depthCm: 600, seed, userX: 0, userZ: 0 });
      const B = L.bodies;
      for (let a = 0; a < B.length; a++)
        for (let b = a + 1; b < B.length; b++)
          assert.ok(footprintSeparation(B[a].x, B[a].z, B[b].x, B[b].z) >= 1, `density ${d} seed ${seed}`);
    }
});

test("the user takes one slot: their own square metre has density-1 others", () => {
  for (const d of DENSITIES)
    for (const seed of SEEDS.slice(0, 50)) {
      const L = buildLayout({ density: d, widthCm: 600, depthCm: 600, seed, userX: 0, userZ: 0 });
      assert.equal(L.bodies.length, d * 36 - 1);
      const userCell = nearestCell(L, 0, 0);
      assert.equal(bodiesInCell(L, userCell.i, userCell.k).length, d - 1);
    }
});

test("nobody overlaps the user, and no head is within 25 cm of the user's eyes", () => {
  for (const d of DENSITIES)
    for (const seed of SEEDS) {
      const L = buildLayout({ density: d, widthCm: 600, depthCm: 600, seed, userX: 0, userZ: 0 });
      for (const b of L.bodies) {
        assert.ok(footprintSeparation(0, 0, b.x, b.z) >= 1);
        assert.ok(Math.hypot(b.x, b.z) >= 25, `density ${d} seed ${seed}: head ${Math.hypot(b.x, b.z).toFixed(1)} cm away`);
      }
    }
});

test("the count square about 110 cm ahead holds exactly `density` people", () => {
  for (const d of DENSITIES)
    for (const seed of SEEDS.slice(0, 50)) {
      const L = buildLayout({ density: d, widthCm: 600, depthCm: 600, seed, userX: 0, userZ: 0 });
      const c = nearestCell(L, 0, 110);
      assert.ok(c.centerZ >= 50 && c.centerZ <= 160, `count square centre at ${c.centerZ.toFixed(0)} cm ahead`);
      assert.equal(bodiesInCell(L, c.i, c.k).length, d);
    }
});

test("same seed gives the same crowd; heights stay within 140..190 cm", () => {
  const a = buildLayout({ density: 6, widthCm: 600, depthCm: 600, seed: 42, userX: 0, userZ: 0 });
  const b = buildLayout({ density: 6, widthCm: 600, depthCm: 600, seed: 42, userX: 0, userZ: 0 });
  assert.deepEqual(a, b);
  for (const p of a.bodies) assert.ok(p.heightCm >= 140 && p.heightCm <= 190);
});

test("fill order runs far to near", () => {
  const L = buildLayout({ density: 4, widthCm: 600, depthCm: 600, seed: 7, userX: 0, userZ: 0 });
  const order = fillOrder(L, 0, 0);
  for (let i = 1; i < order.length; i++)
    assert.ok(Math.hypot(order[i - 1].x, order[i - 1].z) >= Math.hypot(order[i].x, order[i].z) - 1e-9);
});

test("answers follow the thresholds: up to 2 Safe, 3-4 Rising, 5+ Danger", () => {
  assert.deepEqual(DENSITIES.map(correctAnswer), ["Safe", "Safe", "Rising", "Rising", "Danger", "Danger"]);
  assert.deepEqual(LEVELS.map((l) => l.density), [1, 2, 4, 6]);
  for (const l of LEVELS) assert.ok(l.line.length <= 60, `card line too long: ${l.line}`);
});

test("eye-test rounds: 5 rounds, every answer type present, no density twice in a row", () => {
  for (const seed of SEEDS) {
    const r = quizRounds(seed);
    assert.equal(r.length, 5);
    for (const d of r) assert.ok(d >= MIN_DENSITY && d <= MAX_DENSITY);
    const answers = new Set(r.map(correctAnswer));
    assert.equal(answers.size, 3, `seed ${seed}: ${r}`);
    for (let i = 1; i < r.length; i++) assert.notEqual(r[i], r[i - 1], `seed ${seed}: ${r}`);
  }
});

test("an invalid density is refused", () => {
  assert.throws(() => buildLayout({ density: 7, widthCm: 100, depthCm: 100 }));
  assert.throws(() => buildLayout({ density: 0, widthCm: 100, depthCm: 100 }));
});
