// Node tests for the crowd wave maths in BreathingRoomCrowdMotion: the lean bump's shape, the
// front's travel, and the lean limit that keeps every figure clear of the eye. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  labelLiftCm,
  labelOffset,
  LABEL_SAME_DIR_DEG,
  LABEL_GAP_DEG,
  LABEL_MAX_LIFT_CM,
  GLANCE_SEC,
  glanceDegFor,
  IDLE_DRIFT_DEG,
  idleYawRad,
  STEP_BOB_CM,
  STEP_IN_CM,
  stepBackCm,
  stepBobCm,
  leanLimitRad,
  leanReachCm,
  swayCm,
  waveBump,
  waveFrontX,
  WAVE_HALF_WIDTH_CM,
  WAVE_MAX_LEAN_DEG,
  WAVE_SPEED_CM_PER_SEC,
} from "../Assets/Scripts/BreathingRoomCrowdMotion.ts";
import { capHeights, CLEARANCE_MARGIN_CM, CLEARANCE_MIN_CM, feelLayoutOptions, figureClearanceCm } from "../Assets/Scripts/BreathingRoomGeometry.ts";
import { buildLayout } from "../Assets/Scripts/CrowdLayout.ts";

const MAX_LEAN_RAD = (WAVE_MAX_LEAN_DEG * Math.PI) / 180;

test("the lean bump is 1 at the front, 0 from one half-width away, symmetric and smooth", () => {
  const w = WAVE_HALF_WIDTH_CM;
  assert.equal(waveBump(100, 100, w), 1);
  assert.equal(waveBump(100 - w, 100, w), 0);
  assert.equal(waveBump(100 + w, 100, w), 0);
  assert.equal(waveBump(0, 1000, w), 0);
  for (const d of [10, 30, 60, 89]) {
    const a = waveBump(100 - d, 100, w);
    const b = waveBump(100 + d, 100, w);
    assert.ok(Math.abs(a - b) < 1e-12, `asymmetric at ${d}`);
    assert.ok(a > 0 && a < 1, `out of range at ${d}: ${a}`);
  }
  // Falls off monotonically from the front.
  let last = 1;
  for (let d = 0; d < w; d += 5) {
    const v = waveBump(100 + d, 100, w);
    assert.ok(v <= last + 1e-12, `not monotonic at ${d}`);
    last = v;
  }
  assert.equal(waveBump(0, 0, 0), 0, "a zero width never leans anyone");
});

test("the wave front travels at the set speed and never runs backwards", () => {
  assert.equal(waveFrontX(-300, 0), -300);
  assert.equal(waveFrontX(-300, 2), -300 + 2 * WAVE_SPEED_CM_PER_SEC);
  assert.equal(waveFrontX(-300, -1), -300);
});

test("the lean limit holds the farthest point's travel to the clearance slack", () => {
  for (const heightCm of [110, 140, 170, 190]) {
    for (const clearance of [20, 29, 29.5, 31, 40, 80, 300]) {
      const lean = leanLimitRad(clearance, 29, heightCm);
      assert.ok(lean >= 0 && lean <= MAX_LEAN_RAD + 1e-12, `lean ${lean} out of range`);
      const reach = leanReachCm(lean, heightCm);
      assert.ok(reach <= Math.max(0, clearance - 29) + 1e-9, `h ${heightCm} c ${clearance}: reach ${reach.toFixed(3)} > slack`);
    }
  }
  assert.equal(leanLimitRad(29, 29, 170), 0, "no slack, no lean");
  assert.equal(leanLimitRad(10, 29, 170), 0, "already inside the limit, no lean");
  assert.ok(Math.abs(leanLimitRad(500, 29, 170) - MAX_LEAN_RAD) < 1e-12, "far figures lean the full amount");
});

test("at 6 per m², leaning at the limit keeps every figure at least 25 cm plus the sway clear of the eye", () => {
  const limit = CLEARANCE_MIN_CM + CLEARANCE_MARGIN_CM;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const user = { x: 0, z: 0 };
    const eye = { x: 0, y: 160, z: 0 };
    const L = buildLayout(feelLayoutOptions(6, user, 600, seed));
    const heights = capHeights(L.bodies, eye);
    let leaning = 0;
    for (let i = 0; i < L.bodies.length; i++) {
      const rest = figureClearanceCm(eye, L.bodies[i], heights[i]);
      const lean = leanLimitRad(rest, limit, heights[i]);
      if (lean > 0) leaning++;
      // Worst case: the whole lean moves the nearest point straight at the eye.
      const worst = rest - leanReachCm(lean, heights[i]);
      assert.ok(worst >= Math.min(rest, limit) - 1e-9, `seed ${seed} body ${i}: ${worst.toFixed(2)} cm`);
      // The sway (1 cm at most) still fits in the margin above the 25 cm minimum.
      const sway = swayCm(0.25, 0, 1, 1);
      assert.ok(Math.hypot(sway.dx, sway.dz) <= 1 + 1e-12);
    }
    assert.ok(leaning > L.bodies.length / 2, `seed ${seed}: only ${leaning} of ${L.bodies.length} can lean`);
  }
});

test("stepping in: starts STEP_IN_CM back, ends on the spot, never walks past it", () => {
  assert.equal(stepBackCm(0, STEP_IN_CM), STEP_IN_CM);
  assert.equal(stepBackCm(1, STEP_IN_CM), 0);
  let prev = Infinity;
  for (let i = 0; i <= 100; i++) {
    const d = stepBackCm(i / 100, STEP_IN_CM);
    assert.ok(d >= 0 && d <= prev + 1e-12, `t ${i / 100}: ${d}`);
    prev = d;
  }
  for (const t of [0, 0.5, 1]) assert.ok(Math.abs(stepBobCm(t, STEP_BOB_CM)) < 1e-9, `bob at ${t}`);
  for (let i = 0; i <= 100; i++) {
    const b = stepBobCm(i / 100, STEP_BOB_CM);
    assert.ok(b >= 0 && b <= STEP_BOB_CM + 1e-12);
  }
  assert.ok(Math.abs(stepBobCm(0.25, STEP_BOB_CM) - STEP_BOB_CM) < 1e-9);
});

test("idle turning: bounded, smooth, and less room to turn the denser the crowd", () => {
  const dens = [1, 2, 4, 6];
  const room = dens.map(glanceDegFor);
  for (let i = 1; i < room.length; i++) assert.ok(room[i] < room[i - 1], `glance ${room.join(" > ")}`);
  assert.ok(glanceDegFor(6) + IDLE_DRIFT_DEG <= 6, "at 6 per m² people barely turn");
  for (const d of dens) {
    const maxRad = ((IDLE_DRIFT_DEG + glanceDegFor(d)) * Math.PI) / 180;
    let sawGlance = false;
    for (let p = 0; p < 20; p++) {
      const phase = p / 20;
      let prev = idleYawRad(0, phase, 9, glanceDegFor(d));
      for (let k = 1; k <= 4000; k++) {
        const t = k * 0.02; // 80 s at 50 Hz: at least two glance cycles
        const y = idleYawRad(t, phase, 9, glanceDegFor(d));
        assert.ok(Math.abs(y) <= maxRad + 1e-9, `density ${d} phase ${phase} t ${t}: ${y}`);
        // smooth: no jump bigger than the fastest glance moves in one step
        const maxStep = ((Math.PI * glanceDegFor(d)) / GLANCE_SEC + (2 * Math.PI * IDLE_DRIFT_DEG) / 9) * 0.02 * (Math.PI / 180) + 1e-9;
        assert.ok(Math.abs(y - prev) <= maxStep, `density ${d} phase ${phase} t ${t}: step ${Math.abs(y - prev)}`);
        if (Math.abs(y) > ((IDLE_DRIFT_DEG + 0.5 * glanceDegFor(d)) * Math.PI) / 180) sawGlance = true;
        prev = y;
      }
    }
    assert.ok(sawGlance, `density ${d}: someone looks aside`);
  }
  assert.equal(idleYawRad(5, 0.3, 0, 0), 0);
});

test("count-along labels in one line of sight are lifted apart, others stay put", () => {
  const eye = { x: 0, y: 160, z: 0 };
  const el = (p: { x: number; y: number; z: number }) => (Math.atan2(p.y - eye.y, Math.hypot(p.x, p.z)) * 180) / Math.PI;
  // Nothing shown: no lift.
  assert.equal(labelLiftCm(eye.x, eye.y, eye.z, { x: 0, z: 300, y: 180 }, []), 0);
  // Three rows straight ahead (the 6 per m² square, 33 cm deep tiles), labels at the same height.
  const shown: { x: number; y: number; z: number }[] = [];
  for (const z of [317, 350, 383]) {
    const at = { x: 5, z, y: 182 };
    const lift = labelLiftCm(eye.x, eye.y, eye.z, at, shown);
    assert.ok(lift >= 0 && lift <= LABEL_MAX_LIFT_CM);
    shown.push({ x: at.x, z: at.z, y: at.y + lift });
  }
  const els = shown.map(el).sort((a, b) => a - b);
  for (let i = 1; i < els.length; i++) assert.ok(els[i] - els[i - 1] >= LABEL_GAP_DEG - 1e-6, `gap ${els[i] - els[i - 1]}`);
  // A label 50 cm to the side (about 9 degrees) is its own line of sight: no lift.
  assert.equal(labelLiftCm(eye.x, eye.y, eye.z, { x: 55, z: 330, y: 182 }, shown), 0);
  // Never more than the cap, even behind a tall stack.
  const tower = Array.from({ length: 30 }, (_, i) => ({ x: 0, z: 300, y: 182 + i * 14 }));
  assert.ok(labelLiftCm(eye.x, eye.y, eye.z, { x: 0, z: 320, y: 182 }, tower) <= LABEL_MAX_LIFT_CM);
});

test("count-along labels step aside first, so the numbers stay at head height", () => {
  const ex = 0, ey = 160, ez = 0;
  const az = (p: { x: number; z: number }) => (Math.atan2(p.x - ex, p.z - ez) * 180) / Math.PI;
  // Two columns 50 cm apart, three rows 33 cm deep: the 6 per m² lit square, 3 m ahead.
  const spots = [
    { x: -25, z: 317, y: 182 }, { x: 25, z: 317, y: 176 },
    { x: -22, z: 350, y: 185 }, { x: 27, z: 350, y: 180 },
    { x: -26, z: 383, y: 179 }, { x: 24, z: 383, y: 183 },
  ];
  const shown: { x: number; y: number; z: number }[] = [];
  for (const at of spots) {
    const o = labelOffset(ex, ey, ez, at, shown);
    assert.equal(o.liftCm, 0, "no lift needed when there is room to the side");
    shown.push({ x: at.x + o.dx, z: at.z + o.dz, y: at.y + o.liftCm });
  }
  // Every pair is apart sideways or in height, as seen from the eye.
  for (let i = 0; i < shown.length; i++) {
    for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i], b = shown[j];
      const dAz = Math.abs(az(a) - az(b));
      const elA = (Math.atan2(a.y - ey, Math.hypot(a.x, a.z)) * 180) / Math.PI;
      const elB = (Math.atan2(b.y - ey, Math.hypot(b.x, b.z)) * 180) / Math.PI;
      assert.ok(dAz >= LABEL_SAME_DIR_DEG - 1e-6 || Math.abs(elA - elB) >= LABEL_GAP_DEG - 1e-6, `labels ${i} and ${j} overlap`);
    }
  }
  // A clear spot is kept as is.
  assert.deepEqual(labelOffset(ex, ey, ez, { x: 120, z: 330, y: 180 }, shown), { dx: 0, dz: 0, liftCm: 0 });
});
