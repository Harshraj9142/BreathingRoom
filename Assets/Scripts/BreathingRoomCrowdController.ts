// BreathingRoomCrowdController.ts
// Owns: the virtual-figure pool under "CrowdFigures" (created lazily, cap MAX_FIGURES), applying a
// Layout (new set fills far->near, each person stepping in towards the viewer, while the old set
// steps back and leaves near->far), idle sway and turning (a look aside now and then, less room the
// denser the crowd), depth-cue bands,
// each figure's look (one of FIGURE_LOOKS, fixed by where it stands) and level of detail (by
// nearness rank), the 48 shared material variants (3 distance bands x 8 fade steps x head
// lit/unlit), the level card's window through the crowd (a shader cut-out, see CardVeil), head
// highlight and the eye test's count-along numbers over lit heads, touch (the user's own hands
// reaching into someone light that person's head; the hands are only compared with the virtual
// people, never recorded), and live-transform measurements (countInside, measureMinClearanceCm) for LEAF.
// Fully shown figures write depth, so people hide the people behind them as in a real crowd;
// fading figures don't.
// @inputs: figureMaterial, rimColor, rimStrength, fillInMs, riseCm, swayAmpCm.
// Must not: choose positions (they come only from the Layout it is given), clone a material per
// figure, add colliders, touch sibling components in onAwake, or count / recognise / track real
// people. The crowd is virtual and faceless.
// size reason: one pool shared by eight public methods, the per-frame fill/leave/sway animation
// and the 48-variant material cache; splitting it would spread the pool state across files.

import { Layout, Body, fillOrder } from "./CrowdLayout";
import { FIGURE, Pt, Eye, fromStageLocal, figureClearanceCm, CLEARANCE_MIN_CM, CLEARANCE_MARGIN_CM, touchesFigure } from "./BreathingRoomGeometry";
import { HandInputData } from "InteractionKit.lspkg/Providers/HandInputData/HandInputData";
import type TrackedHand from "InteractionKit.lspkg/Providers/HandInputData/TrackedHand";
import {
  clamp01,
  fillDelaysMs,
  fadeLevel,
  riseOffsetCm,
  swayCm,
  hash01,
  leanLimitRad,
  leanReachCm,
  waveBump,
  waveFrontX,
  WAVE_HALF_WIDTH_CM,
  glanceDegFor,
  idleYawRad,
  stepBackCm,
  stepBobCm,
  STEP_BOB_CM,
  STEP_IN_CM,
  labelOffset,
} from "./BreathingRoomCrowdMotion";
import type { LabelOffset, LabelSpot } from "./BreathingRoomCrowdMotion";
import { FIGURE_LOOKS, getFigureMesh, lodForRank } from "./BreathingRoomFigureMesh";
import { figureName, MAX_FIGURES, FIGURE_HEAD_START_Y, headCountName, MAX_HEAD_COUNTS } from "./BreathingRoomSceneContracts";
import { textSizeForEm, TYPE } from "./UIKitHelpers";

const TAG = "[BreathingRoomCrowdController]";
const STEPS = 8; // fade steps 1..8 (0 = hidden)
const BANDS = 3; // near, middle, far: farther people a little dimmer (depth cue)
const BAND_BRIGHTNESS = [1.0, 0.85, 0.7];
const FIGURE_HALF_WIDTH_CM = FIGURE.widthCm / 2;
/**
 * Opacity of a person at the outer edge of the level card's window. Inside the card's rectangle
 * the shader draws nobody (no colour, no depth); across the 3 cm margin it fades people back in.
 */
const VEIL_OPACITY = 0.1;
/**
 * People draw before every UI panel (render order 0), so a panel is never painted over by someone
 * standing behind it; anyone in front of the level card is cut away by the card window.
 */
const FIGURE_RENDER_ORDER = -10;

/**
 * The level card's window through the crowd. The shader draws nobody seen through the card's
 * rectangle (world: centre plus half-size vectors), so the card reads while everyone stays solid
 * elsewhere. The layout-frame fields only count who the window passes through
 * (veiledCount, for LEAF): x right, z ahead, y up from the floor; the rectangle at its distance.
 */
export interface CardVeil {
  eye: Eye;
  aheadCm: number; // card distance ahead of the eye
  centerRightCm: number; // card centre to the right of the eye
  centerUpCm: number; // card centre height relative to the eye (negative = below)
  halfWidthCm: number; // including any margin
  halfHeightCm: number;
  maxAheadCm: number; // figures farther ahead than this are not counted
  worldCenter: vec3;
  worldRight: vec3; // half-width vector
  worldUp: vec3; // half-height vector
}
// The look and width of whoever stands at a body's spot: fixed by the spot, so a level change
// that keeps a body in place keeps the same person there.
function lookFor(body: Body): number {
  return Math.floor(hash01(Math.round(body.x) * 0.37 + Math.round(body.z) * 1.91 + 11) * FIGURE_LOOKS.length) % FIGURE_LOOKS.length;
}
function widthFor(body: Body): number {
  return 0.94 + 0.06 * hash01(Math.round(body.x) * 1.13 + Math.round(body.z) * 0.71 + 29);
}

const SWAY_PER_FRAME = 80;
/** The 6 per m² wave: first push this long after the crowd settles, then again after each pause. */
const WAVE_FIRST_DELAY_SEC = 7; // after the level's own line has had its 6 s
const WAVE_PAUSE_SEC = 12;
const LEAN_AXIS = new vec3(0, 0, 1); // leaning about stage +z by -θ tips the head towards +x (right)
const ITEM_MS_CAP = 450;
/** Count-along numbers over lit heads: em size (readable 3 to 6 m away), gap above the head, pop. */
const HEAD_COUNT_EM_CM = 13;
const HEAD_COUNT_ABOVE_CM = 16;
const HEAD_COUNT_POP_SEC = 0.25;
const HEAD_COUNT_RISE_CM = 8;
const HEAD_COUNT_RENDER_ORDER = 20; // over the people and the UI panels
/** Touch: a touched head stays lit this long after the hand leaves; only people this near are checked. */
const TOUCH_HOLD_SEC = 0.6;
const TOUCH_NEAR_CM = 130; // one person's step in (fade, rise and walk), at most
/** Idle drift period relative to the sway period (slower: a turn, not a wobble). */
const DRIFT_PERIOD_SCALE = 2.7;

const FREE = 0;
const FILLING = 1; // includes waiting for its delay (invisible until then)
const SETTLED = 2;
const LEAVING = 3; // includes waiting for its delay (held at fromT until then)

interface Fig {
  so: SceneObject;
  tr: Transform;
  rmv: RenderMeshVisual;
  poolIndex: number;
  state: number;
  startSec: number; // when its fill / leave animation starts (getTime seconds)
  fromT: number; // leaving: visibility (0..1) the leave starts from
  x: number; // rest position, layout frame
  z: number;
  band: number;
  heightCm: number;
  look: number; // index into FIGURE_LOOKS
  lod: number; // level of detail of the mesh it shows
  veiled: boolean; // the card window passes through this figure (counted, not drawn differently)
  lit: boolean;
  level: number; // fade level currently shown, 0..STEPS
  matIdx: number; // variant currently assigned, -1 none
  phase: number;
  period: number;
  yawRad: number; // facing at rest, about +y
  yawNow: number; // facing shown now (rest plus idle turn)
  leanMaxRad: number; // the wave's lean limit for this figure (0: stands straight)
  leanRad: number; // lean shown now
  touchUntil: number; // touched: head lit until then (getTime seconds); 0 = not touched
}

interface HeadCount {
  so: SceneObject;
  tr: Transform;
  text: Text;
  fig: Fig | null; // whose head it counts (null: free)
  startSec: number; // when it popped in
  popping: boolean;
  dx: number; // stepped aside (local x, z) or raised (liftCm) clear of the labels already shown
  dz: number;
  liftCm: number;
}

interface Wave {
  eye: Eye;
  onStart: (() => void) | null;
  nextSec: number; // when the next push starts (Infinity until the crowd has settled)
  startSec: number; // when the running push started (-1: none running)
  startX: number; // the front's start and end, lateral cm in the layout frame
  endX: number;
}

@component
export class BreathingRoomCrowdController extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Assets/Materials/BreathingRoomFigure.mat: lit-person graph with params rimColor, rimStrength, headColor, opacity, brightness, headStartY")
  figureMaterial: Material;

  @input
  @widget(new ColorWidget())
  rimColor: vec3 = new vec3(0.749, 0.937, 1.0); // #BFEFFF

  @input
  @widget(new SliderWidget(0, 2, 0.05))
  rimStrength: number = 0.35;

  @input
  @widget(new SliderWidget(300, 2000, 50))
  fillInMs: number = 900;

  @input
  @widget(new SliderWidget(0, 20, 1))
  riseCm: number = 10;

  @input
  @widget(new SliderWidget(0, 3, 0.1))
  swayAmpCm: number = 1;

  private pool: Fig[] = [];
  private free: Fig[] = [];
  private active: Fig[] = [];
  private leaving: Fig[] = [];
  private byBody: Array<Fig | null> = [];
  private layout: Layout | null = null;
  private lastUser: Pt = { x: 0, z: 0 };
  private pendingIn = 0;
  private swayCursor = 0;
  private glanceDeg = 0; // how far people look aside in the crowd shown now
  private headCounts: HeadCount[] = [];
  private headCountsPopping = 0;
  private touchOn = false;
  private touchColor: vec4 = new vec4(1, 1, 1, 1);
  private onTouchStart: (() => void) | null = null;
  private touched: Fig[] = [];
  private touches = 0;
  private hands: TrackedHand[] | null = null;
  private viewer: SceneObject | null = null;

  private variants: Material[] = [];
  private variantsBuilt = false;
  private currentLit: vec4 | null = null;
  private litRgb: vec3 | null = null;
  private meshOk = true; // false once building a figure mesh has failed: logic-only from then on
  private paramWarned = false;
  private veil: CardVeil | null = null;
  private wave: Wave | null = null;
  private wavesStarted = 0;

  onAwake(): void {
    if (!this.figureMaterial) {
      print(
        TAG + " ERROR: figureMaterial is not wired (expected Assets/Materials/BreathingRoomFigure.mat). " +
          "Running logic-only: figures get transforms and measurements work, but nothing renders.",
      );
    }
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  // ---- Public API (Main and the eye-test controller) ----

  showCrowd(layout: Layout, heights: number[], user: Pt): void {
    if (!this.variantsBuilt) this.buildVariants();
    this.stopWave(); // a new crowd stands straight; Main starts a wave for it if it wants one
    this.clearHeadCounts();
    this.releaseTouches();
    this.touches = 0;
    const now = getTime();
    this.startLeaving(this.active, user, now);

    const n = layout.bodies.length;
    this.active = [];
    this.byBody = new Array<Fig | null>(n).fill(null);
    this.layout = layout;
    this.lastUser = { x: user.x, z: user.z };
    this.pendingIn = 0;
    this.swayCursor = 0;
    this.glanceDeg = glanceDegFor(layout.density);

    const index = new Map<Body, number>();
    for (let j = 0; j < n; j++) index.set(layout.bodies[j], j);
    const order = fillOrder(layout, user.x, user.z); // far -> near

    // Leaving figures still hold pool slots; if the cap bites, drop the farthest bodies.
    const room = Math.max(0, MAX_FIGURES - this.leaving.length);
    const skip = Math.max(0, order.length - room);
    if (skip > 0) {
      print(TAG + " WARNING: figure pool cap " + MAX_FIGURES + " reached; skipping the " + skip +
        " farthest of " + order.length + " bodies.");
    }
    const delays = fillDelaysMs(order.length - skip, this.fillInMs, this.itemMs());

    for (let r = skip; r < order.length; r++) {
      const body = order[r];
      const j = index.get(body);
      if (j === undefined) continue;
      const f = this.acquire();
      if (!f) break;
      const h = heights[j];
      const heightCm = typeof h === "number" && isFinite(h) && h > 0 ? h : body.heightCm;
      const dist = Math.hypot(body.x - user.x, body.z - user.z);
      f.x = body.x;
      f.z = body.z;
      f.band = dist < 150 ? 0 : dist < 300 ? 1 : 2;
      f.heightCm = heightCm;
      this.dress(f, lookFor(body), lodForRank(order.length - 1 - r));
      f.veiled = this.isVeiled(f);
      f.lit = false;
      f.state = FILLING;
      f.fromT = 0;
      f.startSec = now + (delays[r - skip] || 0) / 1000;
      f.matIdx = -1;
      f.yawRad = (body.yawDeg * Math.PI) / 180;
      f.yawNow = f.yawRad;
      f.leanMaxRad = 0;
      f.leanRad = 0;
      this.applyRotation(f);
      const w = widthFor(body); // a little narrower at most: the footprint never grows
      f.tr.setLocalScale(new vec3(w, heightCm / FIGURE.baseHeightCm, w));
      this.pose(f, 0, now); // sunk and invisible until its delay passes
      f.so.enabled = true;
      this.active.push(f);
      this.byBody[j] = f;
      this.pendingIn++;
    }
  }

  clearCrowd(animate: boolean): void {
    this.stopWave();
    this.clearHeadCounts();
    this.releaseTouches();
    if (animate) {
      this.startLeaving(this.active, this.lastUser, getTime());
    } else {
      for (const f of this.active) this.release(f);
      for (const f of this.leaving) this.release(f);
      this.leaving = [];
    }
    this.active = [];
    this.byBody = [];
    this.layout = null;
    this.pendingIn = 0;
    this.swayCursor = 0;
  }

  setHeadLit(bodyIndex: number, color: vec4 | null): void {
    if (!this.layout || bodyIndex < 0 || bodyIndex >= this.byBody.length) return;
    const f = this.byBody[bodyIndex];
    if (!f || f.state === FREE) return;
    if (color) {
      this.useLitColor(color);
      f.lit = true;
    } else {
      f.lit = false;
    }
    this.setLevel(f, f.level, true);
  }

  /**
   * Eye-test count-along: show `label` ("1", "2", ...) over this body's head in `color`, popping up
   * and facing the viewer; null takes it away. At most MAX_HEAD_COUNTS at once.
   */
  /** The camera, so count-along labels can keep clear of each other as seen from the eye. */
  setViewer(camera: SceneObject | null): void {
    this.viewer = camera;
  }

  setHeadCount(bodyIndex: number, label: string | null, color: vec4 | null): void {
    if (!this.layout || bodyIndex < 0 || bodyIndex >= this.byBody.length) return;
    const f = this.byBody[bodyIndex];
    if (!f || f.state === FREE) return;
    let hc: HeadCount | null = null;
    for (const h of this.headCounts) if (h.fig === f) hc = h;
    if (!label) {
      if (hc) this.hideHeadCount(hc);
      return;
    }
    if (!hc) hc = this.freeHeadCount();
    if (!hc) return;
    hc.fig = f;
    const off = this.headCountOffset(hc, f);
    hc.dx = off.dx;
    hc.dz = off.dz;
    hc.liftCm = off.liftCm;
    hc.text.text = label;
    if (color) hc.text.textFill.color = new vec4(color.x, color.y, color.z, 1);
    hc.startSec = getTime();
    if (!hc.popping) this.headCountsPopping++;
    hc.popping = true;
    this.poseHeadCount(hc, 0);
    hc.so.enabled = true;
  }

  /**
   * Touch (feel mode): when the user's fingertip or palm reaches inside someone, light that person's
   * head in `color` until a moment after the hand leaves; onStart runs as each touch begins.
   * Off: every touched head goes dark.
   */
  setTouch(enabled: boolean, color: vec4 | null, onStart: (() => void) | null): void {
    this.touchOn = enabled;
    if (color) this.touchColor = new vec4(color.x, color.y, color.z, 1);
    this.onTouchStart = onStart;
    if (!enabled) this.releaseTouches();
  }

  /** People touched now, and touches since the crowd was shown (for LEAF and logs). */
  touchedCount(): number {
    return this.touched.length;
  }

  touchCount(): number {
    return this.touches;
  }

  /** Take every count-along number away. */
  clearHeadCounts(): void {
    for (const h of this.headCounts) if (h.fig) this.hideHeadCount(h);
  }

  /** Count-along numbers shown now (for LEAF). */
  headCountsShown(): number {
    let n = 0;
    for (const h of this.headCounts) if (h.fig) n++;
    return n;
  }

  /**
   * Open the level card's window through the crowd (null: none). Figures keep their positions
   * and materials; the shared materials cut away whoever is seen through the card.
   */
  setCardVeil(veil: CardVeil | null): void {
    this.veil = veil;
    for (const f of this.active) f.veiled = this.isVeiled(f);
    this.applyWindow();
  }

  /**
   * The 6 per m² crowd wave (eye null: stop it and stand everyone straight). A sideways push runs
   * across the settled crowd every so often; each person leans only as far as keeps them
   * CLEARANCE_MIN_CM + margin from the eye. onStart runs as each push begins (the card's line).
   * Call after showCrowd: the limits are taken from the crowd shown then.
   */
  setWave(eye: Eye | null, onStart: (() => void) | null): void {
    this.stopWave();
    if (!eye) return;
    const limit = CLEARANCE_MIN_CM + CLEARANCE_MARGIN_CM;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const f of this.active) {
      const rest = figureClearanceCm(eye, { x: f.x, z: f.z }, f.heightCm);
      f.leanMaxRad = leanLimitRad(rest, limit, f.heightCm);
      minX = Math.min(minX, f.x);
      maxX = Math.max(maxX, f.x);
    }
    if (!isFinite(minX)) return;
    this.wave = {
      eye,
      onStart,
      nextSec: Infinity,
      startSec: -1,
      startX: minX - WAVE_HALF_WIDTH_CM,
      endX: maxX + WAVE_HALF_WIDTH_CM,
    };
  }

  /** Pushes started since the last setWave (for LEAF). */
  waveCount(): number {
    return this.wavesStarted;
  }

  /** True while a push is crossing the crowd. */
  isWaving(): boolean {
    return !!this.wave && this.wave.startSec >= 0;
  }

  /** Active figures the card window passes through, up to maxAheadCm (for LEAF and logs). */
  veiledCount(): number {
    let n = 0;
    for (const f of this.active) if (f.veiled) n++;
    return n;
  }

  isSettled(): boolean {
    return this.pendingIn === 0 && this.leaving.length === 0;
  }

  activeCount(): number {
    return this.active.length;
  }

  leavingCount(): number {
    return this.leaving.length;
  }

  // Active (not leaving) figures whose LIVE transform stands inside the square (layout frame).
  countInside(centerX: number, centerZ: number, sizeCm: number): number {
    const half = sizeCm / 2;
    let count = 0;
    for (const f of this.active) {
      const p = f.tr.getLocalPosition();
      const q = fromStageLocal(p.x, p.z);
      if (Math.abs(q.x - centerX) < half && Math.abs(q.z - centerZ) < half) count++;
    }
    return count;
  }

  // Minimum eye clearance over every enabled figure (active and leaving), from live transforms.
  measureMinClearanceCm(eye: Eye): number {
    let best = Infinity;
    const sets = [this.active, this.leaving];
    for (const set of sets) {
      for (const f of set) {
        if (!f.so.enabled) continue;
        const p = f.tr.getLocalPosition();
        const heightCm = f.tr.getLocalScale().y * FIGURE.baseHeightCm;
        // A leaning figure is measured at its worst: the lean's full reach towards the eye.
        const c = figureClearanceCm(eye, fromStageLocal(p.x, p.z), heightCm) - leanReachCm(f.leanRad, heightCm);
        if (c < best) best = c;
      }
    }
    return isFinite(best) ? best : 9999;
  }

  // ---- Animation ----

  private onUpdate(): void {
    if (this.pendingIn === 0 && this.leaving.length === 0 && this.active.length === 0) return;
    const now = getTime();
    const itemSec = this.itemMs() / 1000;

    if (this.pendingIn > 0) {
      for (const f of this.active) {
        if (f.state !== FILLING) continue;
        const u = this.progress(now, f.startSec, itemSec);
        this.pose(f, u, now);
        if (u >= 1) {
          f.state = SETTLED;
          this.pendingIn--;
        }
      }
    }

    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const f = this.leaving[i];
      const u = this.progress(now, f.startSec, itemSec);
      if (u >= 1) {
        this.release(f);
        this.leaving[i] = this.leaving[this.leaving.length - 1];
        this.leaving.pop();
        continue;
      }
      this.pose(f, f.fromT * (1 - u), now);
    }

    const n = this.active.length;
    if (n > 0) {
      const k = Math.min(n, SWAY_PER_FRAME);
      for (let c = 0; c < k; c++) {
        if (this.swayCursor >= n) this.swayCursor = 0;
        const f = this.active[this.swayCursor++];
        if (f.state !== SETTLED) continue;
        if (this.swayAmpCm > 0) this.place(f, 0, now, 0);
        this.turn(f, now);
      }
    }

    if (this.wave) this.stepWave(this.wave, now);
    if (this.headCountsPopping > 0) this.stepHeadCounts(now);
    if (this.touchOn || this.touched.length > 0) this.stepTouch(now);
  }

  // ---- Touch ----

  private stepTouch(now: number): void {
    if (this.touchOn) {
      const pts = this.handPoints();
      if (pts.length > 0) {
        const ux = this.lastUser.x;
        const uz = this.lastUser.z;
        for (const f of this.active) {
          if (f.state !== SETTLED) continue;
          if (Math.abs(f.x - ux) > TOUCH_NEAR_CM || Math.abs(f.z - uz) > TOUCH_NEAR_CM) continue;
          const p = f.tr.getLocalPosition();
          for (const q of pts) {
            if (touchesFigure(q.x - p.x, q.z - p.z, q.y - p.y, f.heightCm)) {
              this.touch(f, now);
              break;
            }
          }
        }
      }
    }
    for (let i = this.touched.length - 1; i >= 0; i--) {
      const f = this.touched[i];
      if (this.touchOn && now < f.touchUntil && f.state === SETTLED) continue;
      this.untouch(f);
      this.touched[i] = this.touched[this.touched.length - 1];
      this.touched.pop();
    }
  }

  private touch(f: Fig, now: number): void {
    const fresh = f.touchUntil <= 0;
    f.touchUntil = now + TOUCH_HOLD_SEC;
    if (!fresh) return;
    this.touched.push(f);
    this.touches++;
    this.useLitColor(this.touchColor);
    f.lit = true;
    this.setLevel(f, f.level, true);
    if (this.onTouchStart) this.onTouchStart();
  }

  private untouch(f: Fig): void {
    f.touchUntil = 0;
    if (!f.lit) return;
    f.lit = false;
    if (f.state !== FREE) this.setLevel(f, f.level, true);
  }

  private releaseTouches(): void {
    for (const f of this.touched) this.untouch(f);
    this.touched = [];
  }

  // Tracked fingertips and palms of both hands, in this object's local frame (the stage frame).
  // Only compared with the virtual figures; never stored.
  private handPoints(): vec3[] {
    if (!this.hands) {
      try {
        const data = HandInputData.getInstance();
        this.hands = [data.getHand("left"), data.getHand("right")];
      } catch (e) {
        print(TAG + " hand tracking unavailable, touch is off (" + e + ")");
        this.hands = [];
      }
    }
    const out: vec3[] = [];
    if (this.hands.length === 0) return out;
    const inv = this.getSceneObject().getTransform().getInvertedWorldTransform();
    for (const hand of this.hands) {
      // A pinching hand is pressing the UI, not reaching into the crowd.
      if (!hand || !hand.isTracked() || hand.isPinching()) continue;
      for (const k of [hand.indexTip, hand.middleTip, hand.middleKnuckle]) {
        if (k) out.push(inv.multiplyPoint(k.position));
      }
    }
    return out;
  }

  // ---- Count-along numbers ----

  private stepHeadCounts(now: number): void {
    for (const h of this.headCounts) {
      if (!h.popping || !h.fig) continue;
      const u = clamp01((now - h.startSec) / HEAD_COUNT_POP_SEC);
      this.poseHeadCount(h, u);
      if (u >= 1) {
        h.popping = false;
        this.headCountsPopping--;
      }
    }
  }

  // u: 0 = just appeared (small, a little low), 1 = full size over the head. Faces the viewer.
  private poseHeadCount(h: HeadCount, u: number): void {
    const f = h.fig;
    if (!f) return;
    const p = f.tr.getLocalPosition();
    const e = 1 - (1 - u) * (1 - u) * (1 - u); // ease out
    const y = f.heightCm + HEAD_COUNT_ABOVE_CM + h.liftCm - HEAD_COUNT_RISE_CM * (1 - e);
    h.tr.setLocalPosition(new vec3(p.x + h.dx, y, p.z + h.dz));
    const toUser = new vec3(this.lastUser.x - p.x, 0, -this.lastUser.z - p.z);
    if (toUser.length > 1) h.tr.setLocalRotation(quat.lookAt(toUser.normalize(), vec3.up()));
    const k = 0.5 + 0.5 * e;
    h.tr.setLocalScale(new vec3(k, k, k));
  }

  // Where a new label goes so it does not sit on one already shown in the same line of sight from
  // the eye (at 6 per m² the rows of the lit square are almost behind each other).
  private headCountOffset(h: HeadCount, f: Fig): LabelOffset {
    if (!this.viewer) return { dx: 0, dz: 0, liftCm: 0 };
    const inv = this.getSceneObject().getTransform().getInvertedWorldTransform();
    const eye = inv.multiplyPoint(this.viewer.getTransform().getWorldPosition());
    const p = f.tr.getLocalPosition();
    const shown: LabelSpot[] = [];
    for (const o of this.headCounts) {
      if (o === h || !o.fig) continue;
      const q = o.fig.tr.getLocalPosition();
      shown.push({ x: q.x + o.dx, z: q.z + o.dz, y: o.fig.heightCm + HEAD_COUNT_ABOVE_CM + o.liftCm });
    }
    return labelOffset(eye.x, eye.y, eye.z, { x: p.x, z: p.z, y: f.heightCm + HEAD_COUNT_ABOVE_CM }, shown);
  }

  private hideHeadCount(h: HeadCount): void {
    if (h.popping) this.headCountsPopping--;
    h.popping = false;
    h.fig = null;
    h.so.enabled = false;
  }

  private freeHeadCount(): HeadCount | null {
    for (const h of this.headCounts) if (!h.fig) return h;
    if (this.headCounts.length >= MAX_HEAD_COUNTS) return null;
    const so = global.scene.createSceneObject(headCountName(this.headCounts.length + 1));
    so.setParent(this.getSceneObject());
    so.enabled = false;
    const t = so.createComponent("Component.Text") as Text;
    t.size = textSizeForEm(HEAD_COUNT_EM_CM);
    t.weight = TYPE.boldWeight;
    t.horizontalAlignment = HorizontalAlignment.Center;
    t.verticalAlignment = VerticalAlignment.Center;
    t.horizontalOverflow = HorizontalOverflow.Overflow;
    t.verticalOverflow = VerticalOverflow.Overflow;
    t.depthTest = false;
    t.setRenderOrder(HEAD_COUNT_RENDER_ORDER);
    const half = HEAD_COUNT_EM_CM;
    t.layoutRect = Rect.create(-half, half, -half / 2, half / 2);
    const h: HeadCount = { so, tr: so.getTransform(), text: t, fig: null, startSec: 0, popping: false, dx: 0, dz: 0, liftCm: 0 };
    this.headCounts.push(h);
    return h;
  }

  // ---- Crowd wave ----

  private stepWave(w: Wave, now: number): void {
    if (w.startSec < 0) {
      if (!isFinite(w.nextSec)) {
        if (this.pendingIn === 0 && this.leaving.length === 0) w.nextSec = now + WAVE_FIRST_DELAY_SEC;
        return;
      }
      if (now < w.nextSec) return;
      w.startSec = now;
      this.wavesStarted++;
      if (w.onStart) w.onStart();
    }
    const front = waveFrontX(w.startX, now - w.startSec);
    if (front > w.endX) {
      this.endWave();
      w.nextSec = now + WAVE_PAUSE_SEC;
      return;
    }
    for (const f of this.active) {
      if (f.state !== SETTLED) continue;
      const lean = f.leanMaxRad * waveBump(f.x, front, WAVE_HALF_WIDTH_CM);
      if (lean === f.leanRad) continue;
      this.setLean(f, lean);
    }
  }

  private stopWave(): void {
    this.endWave();
    this.wave = null;
    this.wavesStarted = 0;
  }

  // Stand every leaning figure straight; the wave (if any) waits for its next push.
  private endWave(): void {
    if (this.wave) this.wave.startSec = -1;
    for (const set of [this.active, this.leaving]) {
      for (const f of set) if (f.leanRad !== 0) this.setLean(f, 0);
    }
  }

  private setLean(f: Fig, leanRad: number): void {
    f.leanRad = leanRad;
    this.applyRotation(f);
  }

  // Idle turn: rest facing plus a slow drift and the odd look aside. Turning about the figure's own
  // vertical axis never changes its eye clearance (the clearance model is round about that axis).
  private turn(f: Fig, now: number): void {
    const yaw = f.yawRad + idleYawRad(now, f.phase, f.period * DRIFT_PERIOD_SCALE, this.glanceDeg);
    if (Math.abs(yaw - f.yawNow) < 1e-4) return;
    f.yawNow = yaw;
    this.applyRotation(f);
  }

  private applyRotation(f: Fig): void {
    const yaw = quat.angleAxis(f.yawNow, vec3.up());
    f.tr.setLocalRotation(f.leanRad === 0 ? yaw : quat.angleAxis(-f.leanRad, LEAN_AXIS).multiply(yaw));
  }

  // Old set leaves near->far from `user`; figures that never became visible go straight back.
  private startLeaving(figs: Fig[], user: Pt, now: number): void {
    if (figs.length === 0) return;
    const itemSec = this.itemMs() / 1000;
    const keep: Fig[] = [];
    for (const f of figs) {
      f.lit = false;
      const t = f.state === FILLING ? this.progress(now, f.startSec, itemSec) : 1;
      if (t <= 0) {
        this.release(f);
        continue;
      }
      f.fromT = t;
      keep.push(f);
    }
    const d2 = (f: Fig) => (f.x - user.x) * (f.x - user.x) + (f.z - user.z) * (f.z - user.z);
    keep.sort((a, b) => d2(a) - d2(b));
    const delays = fillDelaysMs(keep.length, this.fillInMs, this.itemMs());
    for (let i = 0; i < keep.length; i++) {
      const f = keep[i];
      f.state = LEAVING;
      f.startSec = now + (delays[i] || 0) / 1000;
      this.setLevel(f, fadeLevel(f.fromT, STEPS), true); // drop any head highlight at once
      this.leaving.push(f);
    }
  }

  private progress(now: number, startSec: number, itemSec: number): number {
    if (now < startSec) return 0;
    return itemSec > 0 ? clamp01((now - startSec) / itemSec) : 1;
  }

  private itemMs(): number {
    return Math.min(ITEM_MS_CAP, this.fillInMs / 2);
  }

  // t01: 0 = hidden, sunk and STEP_IN_CM back from its spot (away from the viewer), 1 = fully
  // shown at rest. Filling runs t up (stepping in, two footfalls); leaving runs it down.
  private pose(f: Fig, t01: number, now: number): void {
    const back = stepBackCm(t01, STEP_IN_CM);
    const lift = back > 0 ? stepBobCm(t01, STEP_BOB_CM) : 0;
    this.place(f, riseOffsetCm(t01, this.riseCm) + lift, now, back);
    this.setLevel(f, fadeLevel(t01, STEPS), false);
  }

  // Rest spot plus sway, and backCm further from the viewer along the line from them (never nearer).
  private place(f: Fig, riseY: number, now: number, backCm: number): void {
    const s = swayCm(now, f.phase, f.period, this.swayAmpCm);
    let x = f.x + s.dx;
    let z = f.z + s.dz;
    if (backCm > 0) {
      const dx = f.x - this.lastUser.x;
      const dz = f.z - this.lastUser.z;
      const len = Math.hypot(dx, dz);
      if (len > 1) {
        x += (dx / len) * backCm;
        z += (dz / len) * backCm;
      }
    }
    f.tr.setLocalPosition(new vec3(x, riseY, -z));
  }

  // Does the figure's silhouette (rest pose: 45 cm wide, feet to head) overlap the card's
  // rectangle as seen from the eye? Compared as tangents: offset / distance ahead.
  private isVeiled(f: Fig): boolean {
    const v = this.veil;
    if (!v) return false;
    const dz = f.z - v.eye.z;
    if (dz <= 1 || dz > v.maxAheadCm) return false;
    const cardLeft = (v.centerRightCm - v.halfWidthCm) / v.aheadCm;
    const cardRight = (v.centerRightCm + v.halfWidthCm) / v.aheadCm;
    const figLeft = (f.x - FIGURE_HALF_WIDTH_CM - v.eye.x) / dz;
    const figRight = (f.x + FIGURE_HALF_WIDTH_CM - v.eye.x) / dz;
    if (figRight <= cardLeft || figLeft >= cardRight) return false;
    const cardBottom = (v.centerUpCm - v.halfHeightCm) / v.aheadCm;
    const cardTop = (v.centerUpCm + v.halfHeightCm) / v.aheadCm;
    const figBottom = (0 - v.eye.y) / dz;
    const figTop = (f.heightCm - v.eye.y) / dz;
    return figTop > cardBottom && figBottom < cardTop;
  }

  private setLevel(f: Fig, level: number, force: boolean): void {
    f.level = level;
    const canRender = this.variants.length > 0 && this.meshOk;
    if (level <= 0 || !canRender) {
      if (f.rmv.enabled) f.rmv.enabled = false;
      return;
    }
    const idx = ((f.band * STEPS) + (level - 1)) * 2 + (f.lit ? 1 : 0);
    if (force || idx !== f.matIdx) {
      f.rmv.mainMaterial = this.variants[idx];
      f.matIdx = idx;
    }
    if (!f.rmv.enabled) f.rmv.enabled = true;
  }

  // ---- Pool ----

  private acquire(): Fig | null {
    const f = this.free.pop();
    if (f) return f;
    return this.createFigure();
  }

  private release(f: Fig): void {
    f.state = FREE;
    f.lit = false;
    f.level = 0;
    f.matIdx = -1;
    f.rmv.enabled = false;
    f.so.enabled = false;
    this.free.push(f);
  }

  private createFigure(): Fig | null {
    if (this.pool.length >= MAX_FIGURES) return null;
    const i = this.pool.length;
    const so = global.scene.createSceneObject(figureName(i));
    so.setParent(this.getSceneObject());
    const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.setRenderOrder(FIGURE_RENDER_ORDER);
    rmv.enabled = false;
    const f: Fig = {
      so,
      tr: so.getTransform(),
      rmv,
      poolIndex: i,
      state: FREE,
      startSec: 0,
      fromT: 0,
      x: 0,
      z: 0,
      band: 2,
      heightCm: FIGURE.baseHeightCm,
      look: -1,
      lod: -1,
      veiled: false,
      lit: false,
      level: 0,
      matIdx: -1,
      phase: hash01(i),
      period: 3 + 2 * hash01(i + 7919),
      yawRad: 0,
      yawNow: 0,
      leanMaxRad: 0,
      leanRad: 0,
      touchUntil: 0,
    };
    this.pool.push(f);
    return f;
  }

  // Give the figure its look at this level of detail (meshes are shared and built on first use).
  private dress(f: Fig, look: number, lod: number): void {
    if (f.look === look && f.lod === lod) return;
    f.look = look;
    f.lod = lod;
    if (!this.meshOk) return;
    try {
      f.rmv.mesh = getFigureMesh(look, lod);
    } catch (e) {
      print(TAG + " ERROR: getFigureMesh(" + look + ", " + lod + ") failed (" + e + "). Running logic-only.");
      this.meshOk = false;
    }
  }

  // ---- Shared material variants ----

  private buildVariants(): void {
    this.variantsBuilt = true;
    if (!this.litRgb) this.litRgb = new vec3(1, 1, 1);
    if (!this.figureMaterial) return; // error already printed in onAwake
    const notLit = new vec3(0, 0, 0); // the shader lights the head only for a non-black headColor
    for (let band = 0; band < BANDS; band++) {
      for (let fade = 1; fade <= STEPS; fade++) {
        for (let lit = 0; lit < 2; lit++) {
          const m = this.figureMaterial.clone();
          const p = m.mainPass;
          this.setParam(p, "rimColor", this.rimColor);
          this.setParam(p, "rimStrength", this.rimStrength);
          this.setParam(p, "headColor", lit ? this.litRgb : notLit);
          this.setParam(p, "opacity", fade / STEPS);
          this.setParam(p, "brightness", BAND_BRIGHTNESS[band]);
          this.setParam(p, "headStartY", FIGURE_HEAD_START_Y);
          this.setParam(p, "veilOpacity", VEIL_OPACITY);
          // Solid people hide whoever stands behind them; half-faded people don't.
          this.setParam(p, "depthWrite", fade === STEPS);
          this.variants.push(m); // index = (band * 8 + (fade - 1)) * 2 + lit
        }
      }
    }
    this.applyWindow();
  }

  // Push the card window to every shared material (zero vectors switch it off).
  private applyWindow(): void {
    const v = this.veil;
    const zero = new vec3(0, 0, 0);
    const center = v ? v.worldCenter : zero;
    const right = v ? v.worldRight : zero;
    const up = v ? v.worldUp : zero;
    for (const m of this.variants) {
      const p = m.mainPass;
      this.setParam(p, "veilCenter", center);
      this.setParam(p, "veilRight", right);
      this.setParam(p, "veilUp", up);
    }
  }

  private useLitColor(color: vec4): void {
    const c = this.currentLit;
    const eps = 1e-4;
    if (c && Math.abs(c.x - color.x) < eps && Math.abs(c.y - color.y) < eps &&
      Math.abs(c.z - color.z) < eps && Math.abs(c.w - color.w) < eps) return;
    this.currentLit = new vec4(color.x, color.y, color.z, color.w);
    this.litRgb = new vec3(color.x, color.y, color.z);
    for (let i = 1; i < this.variants.length; i += 2) {
      this.setParam(this.variants[i].mainPass, "headColor", this.litRgb);
    }
  }

  private setParam(pass: Pass, name: string, value: any): void {
    try {
      (pass as any)[name] = value;
    } catch (e) {
      if (!this.paramWarned) {
        this.paramWarned = true;
        print(TAG + " WARNING: figure material has no param '" + name + "' (" + e + ").");
      }
    }
  }
}
