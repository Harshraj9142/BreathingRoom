// Node maths tests for BreathingRoomGeometry. Run: npm test
// Tests the module against its contract only: stage-local flips, feel and eye-test layout options,
// the count square, floor tiles, and the head/torso clearance that keeps figures out of the user's eyes.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toStageLocal,
  fromStageLocal,
  feelLayoutOptions,
  countCell,
  tileRects,
  nearestTile,
  eyeTestLayoutOptions,
  figureClearanceCm,
  capHeights,
  minClearanceCm,
  CLEARANCE_MIN_CM,
  CLEARANCE_MARGIN_CM,
  MIN_FIGURE_HEIGHT_CM,
  touchesFigure,
  TOUCH_RADIUS_CM,
} from "../Assets/Scripts/BreathingRoomGeometry.ts";
import { buildLayout, bodiesInCell, nearestCell, footprintSeparation, patternFor } from "../Assets/Scripts/CrowdLayout.ts";
import type { Body } from "../Assets/Scripts/CrowdLayout.ts";

const FEEL_DENSITIES = [1, 2, 4, 6];
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const TARGET_CM = 29; // CLEARANCE_MIN_CM + CLEARANCE_MARGIN_CM
// Count-square centre minus the user, per density.
const COUNT_OFFSET: Record<number, [number, number]> = { 1: [0, 100], 2: [25, 100], 4: [25, 75], 6: [25, 100] };
// Tile width (x) by depth (z), per density.
const TILE_SIZE: Record<number, [number, number]> = { 1: [100, 100], 2: [50, 100], 4: [50, 50], 6: [50, 100 / 3] };

test("toStageLocal flips z, and fromStageLocal undoes it", () => {
  const l = toStageLocal({ x: 3, z: 5 });
  assert.ok(near(l.x, 3, 1e-12) && near(l.z, -5, 1e-12), `toStageLocal(3,5) gave (${l.x}, ${l.z}), expected (3, -5)`);
  for (const p of [{ x: 3, z: 5 }, { x: -12.5, z: 260 }, { x: 37, z: -12 }]) {
    const s = toStageLocal(p);
    const back = fromStageLocal(s.x, s.z);
    assert.ok(near(back.x, p.x, 1e-12) && near(back.z, p.z, 1e-12), `round trip of (${p.x}, ${p.z}) gave (${back.x}, ${back.z})`);
  }
});

test("feel layouts: user takes one slot, nobody overlaps them, count square ahead holds exactly d", () => {
  assert.equal(TARGET_CM, CLEARANCE_MIN_CM + CLEARANCE_MARGIN_CM, "clearance target is 25 + 4 cm");
  const users = [{ x: 0, z: 0 }, { x: 37, z: -12 }, { x: -140, z: 260 }];
  for (const d of FEEL_DENSITIES)
    for (const user of users)
      for (const seed of seeds(20)) {
        const tag = `d ${d} user (${user.x}, ${user.z}) seed ${seed}`;
        const L = buildLayout(feelLayoutOptions(d, user, 600, seed));
        assert.equal(L.bodies.length, 36 * d - 1, `${tag}: body count`);
        for (const b of L.bodies) {
          const sep = footprintSeparation(b.x, b.z, user.x, user.z);
          assert.ok(sep >= 1 - 1e-9, `${tag}: body at (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) overlaps the user (separation ${sep.toFixed(3)})`);
        }
        const own = nearestCell(L, user.x, user.z);
        assert.deepEqual([own.i, own.k], [2, 2], `${tag}: the user should stand in cell (2, 2)`);
        assert.equal(bodiesInCell(L, own.i, own.k).length, d - 1, `${tag}: the user's own square metre holds d-1 others`);
        const c = countCell(L, user);
        const [ex, ez] = COUNT_OFFSET[d];
        const dx = c.centerX - user.x;
        const dz = c.centerZ - user.z;
        assert.ok(near(dx, ex, 1e-6) && near(dz, ez, 1e-6), `${tag}: count centre offset (${dx.toFixed(3)}, ${dz.toFixed(3)}), expected (${ex}, ${ez})`);
        assert.equal(bodiesInCell(L, c.i, c.k).length, d, `${tag}: count square should hold ${d}`);
        assert.ok(dz >= 70 && dz <= 100, `${tag}: count square centre ${dz.toFixed(1)} cm ahead, expected 70..100`);
      }
});

test("feel layouts on 4 m and 5 m patches keep the counts", () => {
  const user = { x: 0, z: 0 };
  for (const patch of [400, 500])
    for (const d of FEEL_DENSITIES)
      for (const seed of seeds(5)) {
        const tag = `patch ${patch} d ${d} seed ${seed}`;
        const n = Math.ceil(patch / 100);
        const L = buildLayout(feelLayoutOptions(d, user, patch, seed));
        assert.equal(L.cols, n, `${tag}: cols`);
        assert.equal(L.rows, n, `${tag}: rows`);
        assert.equal(L.bodies.length, n * n * d - 1, `${tag}: body count`);
        const c = countCell(L, user);
        assert.equal(bodiesInCell(L, c.i, c.k).length, d, `${tag}: count square should hold ${d}`);
      }
});

test("feelLayoutOptions: 6 m patch at 6 per m² with the user at the origin is centred at (75, 50)", () => {
  const o = feelLayoutOptions(6, { x: 0, z: 0 }, 600, 1);
  assert.ok(near(o.centerX ?? NaN, 75, 1e-9), `centerX ${o.centerX}, expected 75`);
  assert.ok(near(o.centerZ ?? NaN, 50, 1e-9), `centerZ ${o.centerZ}, expected 50`);
  assert.equal(o.density, 6);
  assert.equal(o.userX, 0);
  assert.equal(o.userZ, 0);
});

test("tileRects: one tile per slot, right sizes, exactly partitioning the cell", () => {
  for (const d of FEEL_DENSITIES)
    for (const [cx, cz] of [[0, 0], [25, 100], [-137.5, 42.25]]) {
      const tag = `d ${d} cell (${cx}, ${cz})`;
      const tiles = tileRects(d, cx, cz);
      assert.equal(tiles.length, d, `${tag}: tile count`);
      const [w, dep] = TILE_SIZE[d];
      const slots = patternFor(d).map(([ox, oz]) => ({ x: cx + ox, z: cz + oz, used: false }));
      let area = 0;
      for (const t of tiles) {
        assert.ok(near(t.w, w, 1e-6) && near(t.d, dep, 1e-6), `${tag}: tile ${t.w}x${t.d}, expected ${w}x${dep.toFixed(2)}`);
        area += t.w * t.d;
        assert.ok(t.x - t.w / 2 >= cx - 50 - 1e-6 && t.x + t.w / 2 <= cx + 50 + 1e-6, `${tag}: tile at x ${t.x} leaves the cell`);
        assert.ok(t.z - t.d / 2 >= cz - 50 - 1e-6 && t.z + t.d / 2 <= cz + 50 + 1e-6, `${tag}: tile at z ${t.z} leaves the cell`);
        const slot = slots.find((s) => !s.used && near(s.x, t.x, 1e-6) && near(s.z, t.z, 1e-6));
        assert.ok(slot, `${tag}: tile centre (${t.x}, ${t.z}) is not an unused pattern slot`);
        slot.used = true;
      }
      assert.ok(near(area, 10000, 1e-6), `${tag}: total tile area ${area}, expected 10000`);
      for (let a = 0; a < tiles.length; a++)
        for (let b = a + 1; b < tiles.length; b++) {
          const A = tiles[a];
          const B = tiles[b];
          const ox = Math.max(0, Math.min(A.x + A.w / 2, B.x + B.w / 2) - Math.max(A.x - A.w / 2, B.x - B.w / 2));
          const oz = Math.max(0, Math.min(A.z + A.d / 2, B.z + B.d / 2) - Math.max(A.z - A.d / 2, B.z - B.d / 2));
          assert.ok(ox * oz < 1e-6, `${tag}: tiles ${a} and ${b} overlap by ${(ox * oz).toFixed(3)} cm²`);
        }
    }
  assert.deepEqual(tileRects(3, 0, 0), [], "density 3 has no tiles");
  assert.deepEqual(tileRects(5, 0, 0), [], "density 5 has no tiles");
});

test("nearestTile picks the tile closest to the user", () => {
  const p = nearestTile(tileRects(6, 25, 100), { x: 0, z: 0 });
  assert.ok(near(p.x, 0, 1e-6) && near(p.z, 200 / 3, 1e-3), `nearest tile centre (${p.x}, ${p.z}), expected (0, 66.667)`);
  const none = nearestTile([], { x: 12, z: -7 });
  assert.ok(none.x === 12 && none.z === -7, `with no tiles, expected the user point, got (${none.x}, ${none.z})`);
});

test("eye-test layouts: a 3 m square 3 m ahead, no user slot, every square metre holds d", () => {
  for (let d = 1; d <= 6; d++)
    for (const seed of seeds(20)) {
      const tag = `d ${d} seed ${seed}`;
      const L = buildLayout(eyeTestLayoutOptions(d, 300, 300, seed));
      assert.equal(L.bodies.length, 9 * d, `${tag}: body count`);
      for (const b of L.bodies) {
        assert.ok(b.z >= 300 && b.z <= 600, `${tag}: body z ${b.z.toFixed(1)} outside 300..600`);
        assert.ok(Math.abs(b.x) <= 150, `${tag}: body x ${b.x.toFixed(1)} outside -150..150`);
      }
      const c = nearestCell(L, 0, 450);
      assert.equal(bodiesInCell(L, c.i, c.k).length, d, `${tag}: centre square should hold ${d}`);
      assert.equal(L.userX, null, `${tag}: eye test has no user slot (x)`);
      assert.equal(L.userZ, null, `${tag}: eye test has no user slot (z)`);
    }
});

// Caps heights for one layout, checks the shared invariants, and returns the capped minimum clearance.
function checkCapped(bodies: Body[], eye: { x: number; y: number; z: number }, tag: string): { heights: number[]; minClear: number } {
  const heights = capHeights(bodies, eye);
  assert.equal(heights.length, bodies.length, `${tag}: one height per body`);
  let ownMin = 9999;
  bodies.forEach((b, i) => {
    const h = heights[i];
    assert.ok(h <= b.heightCm, `${tag}: body ${i} grew from ${b.heightCm.toFixed(1)} to ${h.toFixed(1)}`);
    assert.ok(h >= MIN_FIGURE_HEIGHT_CM, `${tag}: body ${i} capped to ${h.toFixed(1)}, below ${MIN_FIGURE_HEIGHT_CM}`);
    if (figureClearanceCm(eye, { x: b.x, z: b.z }, b.heightCm) >= TARGET_CM)
      assert.equal(h, b.heightCm, `${tag}: body ${i} was already clear but changed height`);
    ownMin = Math.min(ownMin, figureClearanceCm(eye, { x: b.x, z: b.z }, h));
  });
  const minClear = minClearanceCm(eye, bodies.map((b, i) => ({ ...b, heightCm: heights[i] })));
  assert.ok(near(minClear, ownMin, 1e-9), `${tag}: minClearanceCm ${minClear} differs from the per-figure minimum ${ownMin}`);
  assert.ok(minClear >= TARGET_CM - 1e-9, `${tag}: closest figure ${minClear.toFixed(2)} cm from the eyes, need ${TARGET_CM}`);
  return { heights, minClear };
}

test("capHeights at eye height 160: everyone clears 28 cm and nobody drops below 140 cm", () => {
  for (const d of FEEL_DENSITIES)
    for (const seed of seeds(200)) {
      const L = buildLayout(feelLayoutOptions(d, { x: 0, z: 0 }, 600, seed));
      const { heights } = checkCapped(L.bodies, { x: 0, y: 160, z: 0 }, `eye 160 d ${d} seed ${seed}`);
      for (const h of heights) assert.ok(h >= 140, `eye 160 d ${d} seed ${seed}: a figure was capped to ${h.toFixed(1)} cm, below 140`);
    }
});

test("capHeights at eye height 140 (slider minimum): everyone still clears 28 cm", () => {
  for (const d of FEEL_DENSITIES)
    for (const seed of seeds(50)) {
      const L = buildLayout(feelLayoutOptions(d, { x: 0, z: 0 }, 600, seed));
      checkCapped(L.bodies, { x: 0, y: 140, z: 0 }, `eye 140 d ${d} seed ${seed}`);
    }
});

test("figureClearanceCm and minClearanceCm sanity", () => {
  const eye = { x: 0, y: 160, z: 0 };
  const far = figureClearanceCm(eye, { x: 0, z: 300 }, 170);
  assert.ok(far > 250, `a 170 cm figure 300 cm away has clearance ${far.toFixed(1)}, expected > 250`);
  const tall = figureClearanceCm(eye, { x: 0, z: 33 }, 180);
  const short = figureClearanceCm(eye, { x: 0, z: 33 }, 145);
  assert.ok(tall < short, `at 33 cm a 180 cm figure (${tall.toFixed(1)}) should be closer than a 145 cm one (${short.toFixed(1)})`);
  assert.equal(minClearanceCm(eye, []), 9999);
});

test("touch: a fingertip inside someone from the hips up touches them; beside or below does not", () => {
  const h = 170;
  assert.equal(touchesFigure(0, 0, 120, h), true); // chest
  assert.equal(touchesFigure(10, -8, 150, h), true);
  assert.equal(touchesFigure(TOUCH_RADIUS_CM, 0, 120, h), false); // at the edge: not inside
  assert.equal(touchesFigure(0, 30, 120, h), false); // in front of them
  assert.equal(touchesFigure(0, 0, 60, h), false); // below the hips
  assert.equal(touchesFigure(0, 0, 175, h), false); // above the head
  assert.equal(touchesFigure(0, 0, 120, 0), false);
  // At 6 per m² the nearest neighbours stand about 41 cm away: hands hanging at your sides (about
  // 20 cm from your own axis) stay clear of them; a hand reaching 30 cm forward does not.
  assert.equal(touchesFigure(41 - 20, 0, 85, h), false);
  assert.equal(touchesFigure(0, 41 - 30, 130, h), true);
});
