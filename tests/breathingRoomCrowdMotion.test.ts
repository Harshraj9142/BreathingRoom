// Node tests for the crowd wave maths in BreathingRoomCrowdMotion: the lean bump's shape, the
// front's travel, and the lean limit that keeps every figure clear of the eye. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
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
