// BreathingRoomEyeTestController.ts
// Owns: each eye-test round's crowd layout (built through CrowdLayout, never hand-placed), the
// head-count reveal timeline (highlight the middle 1 m square, light its heads one by one with a
// tick and a count-along number over each: 1, 2, 3 ...), and the barrier line's visibility during
// the eye test.
// @inputs: crowd (BreathingRoomCrowdController), floor (BreathingRoomFloorGuides),
//   audio (BreathingRoomAudioController), headIntervalMs, crowdAheadCm, crowdSizeCm.
// Must not: read crowd/floor/audio state (it only commands them), clear the crowd (Main does
// that), touch any sibling in onAwake, or sense real people. The crowd is virtual.
// Layout frame (cm): x = right, z = forward from the stage origin; the user stands at (0, 0).

import { BreathingRoomCrowdController } from "./BreathingRoomCrowdController";
import { BreathingRoomFloorGuides } from "./BreathingRoomFloorGuides";
import { BreathingRoomAudioController } from "./BreathingRoomAudioController";
import { buildLayout, nearestCell, bodiesInCell, Layout, Body } from "./CrowdLayout";
import { eyeTestLayoutOptions, Pt } from "./BreathingRoomGeometry";

// Bodies whose z differs by less than this share a row for the reveal's reading order.
// Pattern rows are >= 25 cm apart and jitter is <= 4 cm per axis, so 12 cm separates them cleanly.
const ROW_TOLERANCE_CM = 12;

@component
export class BreathingRoomEyeTestController extends BaseScriptComponent {
  @input
  @hint("Crowd controller on CrowdFigures: shows the round's crowd and lights heads")
  crowd: BreathingRoomCrowdController;

  @input
  @hint("Floor guides on FloorGuides: barrier line, highlight square, count square")
  floor: BreathingRoomFloorGuides;

  @input
  @hint("Audio controller on BreathingRoomAudio: plays the head tick")
  audio: BreathingRoomAudioController;

  @input
  @hint("Milliseconds between heads lighting during the reveal")
  @widget(new SliderWidget(150, 800, 10))
  headIntervalMs: number = 350;

  @input
  @hint("Distance from the user to the near edge of the eye-test crowd (cm)")
  @widget(new SliderWidget(200, 500, 10))
  crowdAheadCm: number = 300;

  @input
  @hint("Width and depth of the square eye-test crowd (cm)")
  @widget(new SliderWidget(200, 400, 100))
  crowdSizeCm: number = 300;

  private started = false;
  private warned: { [name: string]: boolean } = {};

  // Current round
  private layout: Layout | null = null;
  private cellCenterX = 0;
  private cellCenterZ = 0;
  private cellBodies: Body[] = [];
  private total = 0;
  private lit = 0;
  private litIndices: number[] = [];
  private revealed = false;

  // Reveal timeline
  private revealing = false;
  private revealStart = 0; // seconds, getTime()
  private revealOrder: number[] = []; // indices into layout.bodies
  private revealColor: vec4 | null = null;
  private onRevealDone: (() => void) | null = null;

  onAwake(): void {
    if (!this.crowd) print("BreathingRoomEyeTest: @input crowd is not wired (BreathingRoomCrowdController).");
    if (!this.floor) print("BreathingRoomEyeTest: @input floor is not wired (BreathingRoomFloorGuides).");
    if (!this.audio) print("BreathingRoomEyeTest: @input audio is not wired (BreathingRoomAudioController).");
    this.createEvent("OnStartEvent").bind(() => {
      this.started = true;
    });
    this.createEvent("UpdateEvent").bind(() => this.tick());
  }

  // ---- Public API (called by BreathingRoomMain) ----

  beginRound(density: number, seed: number): void {
    this.cancelReveal();
    this.unlightAll(); // indices refer to the previous showCrowd, so clear before replacing it
    const floor = this.floorOrNull();
    if (floor) {
      floor.hideCountSquare();
      floor.hideHighlight();
      floor.setBarrier(true);
    }
    const layout = buildLayout(eyeTestLayoutOptions(density, this.crowdAheadCm, this.crowdSizeCm, seed));
    const heights = layout.bodies.map((b) => b.heightCm); // uncapped: the crowd is >= 2 m away
    const user: Pt = { x: 0, z: 0 };
    const crowd = this.crowdOrNull();
    if (crowd) crowd.showCrowd(layout, heights, user);

    const cell = nearestCell(layout, 0, this.crowdAheadCm + this.crowdSizeCm / 2);
    this.layout = layout;
    this.cellCenterX = cell.centerX;
    this.cellCenterZ = cell.centerZ;
    this.cellBodies = bodiesInCell(layout, cell.i, cell.k);
    this.total = this.cellBodies.length;
    this.lit = 0;
    this.litIndices = [];
    this.revealed = false;
  }

  reveal(color: vec4, onDone: () => void): void {
    if (!this.layout || this.revealing || this.revealed) return;
    const layout = this.layout;
    const floor = this.floorOrNull();
    if (floor) floor.showHighlight(this.cellCenterX, this.cellCenterZ, color);

    // Reading order: near->far rows, then left->right within a row.
    const ordered = this.cellBodies.slice().sort((a, b) => {
      if (Math.abs(a.z - b.z) > ROW_TOLERANCE_CM) return a.z - b.z;
      return a.x - b.x;
    });
    this.revealOrder = ordered.map((b) => layout.bodies.indexOf(b)).filter((i) => i >= 0);
    this.revealColor = color;
    this.onRevealDone = onDone;
    this.revealStart = getTime();
    this.lit = 0;
    this.revealing = true;
    this.revealed = true;
  }

  end(): void {
    this.cancelReveal();
    this.unlightAll();
    const floor = this.floorOrNull();
    if (floor) {
      floor.hideHighlight();
      floor.setBarrier(false);
    }
    this.layout = null;
    this.cellBodies = [];
    this.total = 0;
    this.lit = 0;
    this.revealed = false;
  }

  headsLit(): number {
    return this.lit;
  }

  headsTotal(): number {
    return this.total;
  }

  isRevealing(): boolean {
    return this.revealing;
  }

  expectedFigures(): number {
    return this.layout ? this.layout.bodies.length : 0;
  }

  // ---- Reveal timeline ----

  private tick(): void {
    if (!this.started || !this.revealing) return;
    const interval = Math.max(1, this.headIntervalMs);
    const elapsedMs = (getTime() - this.revealStart) * 1000;
    const n = this.revealOrder.length;

    while (this.revealing && this.lit < n && elapsedMs >= (this.lit + 1) * interval) {
      const index = this.revealOrder[this.lit];
      const crowd = this.crowdOrNull();
      if (crowd) {
        crowd.setHeadLit(index, this.revealColor);
        crowd.setHeadCount(index, String(this.lit + 1), this.revealColor);
      }
      this.litIndices.push(index);
      const audio = this.audioOrNull();
      if (audio) audio.playTick();
      this.lit += 1;
    }

    if (this.revealing && this.lit >= n && elapsedMs >= (n + 1) * interval) {
      const done = this.onRevealDone;
      this.revealing = false;
      this.onRevealDone = null;
      if (done) done(); // exactly once; state is final before the callback can re-enter
    }
  }

  // Stops the timeline; the pending onDone is dropped and never fires.
  private cancelReveal(): void {
    this.revealing = false;
    this.onRevealDone = null;
    this.revealOrder = [];
  }

  private unlightAll(): void {
    const crowd = this.crowdOrNull();
    if (crowd) {
      for (const index of this.litIndices) crowd.setHeadLit(index, null);
      crowd.clearHeadCounts();
    }
    this.litIndices = [];
    this.lit = 0;
  }

  // ---- Null-guarded handles (print once per missing input) ----

  private crowdOrNull(): BreathingRoomCrowdController | null {
    if (this.crowd) return this.crowd;
    this.warnOnce("crowd");
    return null;
  }

  private floorOrNull(): BreathingRoomFloorGuides | null {
    if (this.floor) return this.floor;
    this.warnOnce("floor");
    return null;
  }

  private audioOrNull(): BreathingRoomAudioController | null {
    if (this.audio) return this.audio;
    this.warnOnce("audio");
    return null;
  }

  private warnOnce(name: string): void {
    if (this.warned[name]) return;
    this.warned[name] = true;
    print("BreathingRoomEyeTest: skipped a call because @input " + name + " is not wired.");
  }
}
