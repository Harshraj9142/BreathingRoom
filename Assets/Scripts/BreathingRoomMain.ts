// BreathingRoomMain.ts
// Owns: the stage anchor (the floor frame under the user), the current Feel layout and count cell,
// the mode transitions (intro on first start -> feel -> eyeTest -> summary, Start again from
// anywhere), the UI event wiring,
// pushing view state into the three passive UI modules, and the LEAF surface
// (static current + getTestSnapshot()).
// @inputs: settings (eyeHeightCm, patchSizeM, tone colours, roundCount, debugColliders) and
// references (cameraObject, stageRoot, crowd, floor, audio, eyeTest, levelCard, eyeTestAnswers,
// summaryCard), all wired by the bootstrap step.
// Must not: place figures itself (CrowdLayout through BreathingRoomGeometry only), create Text or
// UIKit elements (the *UI.ts modules do), call into sibling components from onAwake (OnStartEvent
// handler only), or show any number without its source (State / LEVELS strings only).
// The crowd is virtual: nothing here senses, counts, recognises or records real people.
// Size reason: about 440 lines because 9 wired references, the three-mode flow and the 24-field
// LEAF snapshot share one state object; the maths and all placement live in the pure modules.

import { Answer, CELL_CM, LEVELS, Layout, Tone, bodiesInCell, buildLayout, toneFor } from "./CrowdLayout";
import {
  BreathingRoomState,
  DENSITY_UNIT,
  EYE_BANDS_SOURCE,
  EYE_PROMPT,
  INTRO_LINE,
  INTRO_SOURCE,
  INTRO_STAY,
  INTRO_TAGLINE,
  INTRO_TITLE,
  SUMMARY_RULE,
  SUMMARY_SOURCE,
  SUMMARY_TIP,
  WAVE_LINE,
  WAVE_SOURCE,
  bestText,
  densityDigit,
  numberText,
  reviewChip,
  roundText,
  scoreText,
  sourceForTone,
  spacePerPersonM2,
  statusText,
  verdictDetail,
  verdictHeadline,
} from "./BreathingRoomState";
import {
  CountCell,
  Eye,
  Pt,
  capHeights,
  countCell,
  feelLayoutOptions,
  fromStageLocal,
  nearestTile,
  tileRects,
} from "./BreathingRoomGeometry";
import { BreathingRoomSnapshot } from "./BreathingRoomSceneContracts";
import { BreathingRoomCrowdController } from "./BreathingRoomCrowdController";
import type { CardVeil } from "./BreathingRoomCrowdController";
import { BreathingRoomFloorGuides } from "./BreathingRoomFloorGuides";
import { BreathingRoomAudioController } from "./BreathingRoomAudioController";
import { BreathingRoomEyeTestController } from "./BreathingRoomEyeTestController";
import { BreathingRoomLevelCardUI } from "./BreathingRoomLevelCardUI";
import { BreathingRoomEyeTestAnswersUI } from "./BreathingRoomEyeTestAnswersUI";
import { BreathingRoomSummaryCardUI } from "./BreathingRoomSummaryCardUI";

const NO_FIGURE_CLEARANCE_CM = 9999;
// Only people this close (cm ahead of the eye) are ghosted in front of the card: the near rows
// are what cover it; farther ones are small and already dimmed by their distance band.
const CARD_VEIL_MAX_AHEAD_CM = 200;
const VERDICT_COLOR = new vec4(1, 1, 1, 1); // text-primary #FFFFFF
// Verdict icon for a missed round: warm, never the danger tone (that colour means 5-6 per m²).
const MISSED_COLOR = new vec4(1.0, 0.706, 0.659, 1); // #FFB4A8
const ANCHOR_AFTER_FRAMES = 2; // the tracking pose is valid once the first frame has rendered
// Best eye-test score on this device (persistent storage; nothing about the user is stored).
const BEST_SCORE_KEY = "breathingRoom.bestScore";

@component
export class BreathingRoomMain extends BaseScriptComponent {
  // LEAF reads this: BreathingRoomMain.current.getTestSnapshot()
  static current: BreathingRoomMain | null = null;

  // ---- Settings ----
  @input
  @hint("Assumed eye height above the floor (cm). No floor sensing: the floor is camera Y minus this.")
  @widget(new SliderWidget(140, 185, 1))
  eyeHeightCm: number = 160;

  @input
  @hint("Feel-mode crowd patch (m). 6 m is about 215 figures at 6 per m²; use 5 if the preview drops frames.")
  @widget(new SliderWidget(4, 6, 1))
  patchSizeM: number = 6;

  @input
  @hint("Calm level colour, 1 to 2 per m² (#6CFFC4)")
  @widget(new ColorWidget())
  calmColor: vec4 = new vec4(0.424, 1.0, 0.769, 1.0);

  @input
  @hint("Rising level colour, 3 to 4 per m² (#FFC857)")
  @widget(new ColorWidget())
  risingColor: vec4 = new vec4(1.0, 0.784, 0.341, 1.0);

  @input
  @hint("Danger level colour, 5 to 6 per m² (#FF4D6D)")
  @widget(new ColorWidget())
  dangerColor: vec4 = new vec4(1.0, 0.302, 0.427, 1.0);

  @input
  @hint("Eye-test rounds")
  @widget(new SliderWidget(3, 6, 1))
  roundCount: number = 5;

  @input
  @hint("Wireframe every collider under the UI roots (takes effect on preview restart)")
  debugColliders: boolean = false;

  // ---- References (wired by the bootstrap) ----
  @input
  @hint("Camera Object (the user's head)")
  cameraObject!: SceneObject;

  @input
  @hint("BreathingRoomStage: floor frame, re-posed under the user at start and on Start again")
  stageRoot!: SceneObject;

  @input
  crowd!: BreathingRoomCrowdController;

  @input
  floor!: BreathingRoomFloorGuides;

  @input
  audio!: BreathingRoomAudioController;

  @input
  eyeTest!: BreathingRoomEyeTestController;

  @input
  levelCard!: BreathingRoomLevelCardUI;

  @input
  eyeTestAnswers!: BreathingRoomEyeTestAnswersUI;

  @input
  summaryCard!: BreathingRoomSummaryCardUI;

  // ---- Own state ----
  private state: BreathingRoomState = new BreathingRoomState(5);
  private wired = false;
  private started = false; // OnStartEvent ran: UI events subscribed
  private anchored = false; // stage anchored and the first level applied
  private introPending = true; // the intro shows once, on the first start; Start again skips it
  private intro = false; // the intro card is up: no crowd until Begin
  private framesSinceStart = 0;
  private generation = 0; // bumps on Start again so a stale reveal callback is dropped
  private sessionSeed = 1;
  private feelLayout: Layout | null = null;
  private feelCell: CountCell | null = null;
  private cardVisible = false;
  private answersVisible = false;
  private summaryVisible = false;

  onAwake(): void {
    BreathingRoomMain.current = this;
    this.state = new BreathingRoomState(this.roundCount);
    this.wired = this.validateInputs();
    if (!this.wired) return;
    this.ensureAudioListener();
    // Every call into a sibling component waits for OnStartEvent: they have not awoken yet.
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  // ---------------------------------------------------------------- lifecycle

  private validateInputs(): boolean {
    const missing: string[] = [];
    if (!this.cameraObject) missing.push("cameraObject");
    if (!this.stageRoot) missing.push("stageRoot");
    if (!this.crowd) missing.push("crowd");
    if (!this.floor) missing.push("floor");
    if (!this.audio) missing.push("audio");
    if (!this.eyeTest) missing.push("eyeTest");
    if (!this.levelCard) missing.push("levelCard");
    if (!this.eyeTestAnswers) missing.push("eyeTestAnswers");
    if (!this.summaryCard) missing.push("summaryCard");
    if (missing.length > 0) {
      print("BreathingRoomMain: required @input not wired: " + missing.join(", ") + ". Check the bootstrap wiring.");
      return false;
    }
    return true;
  }

  // Spatial murmur needs an Audio Listener on the camera. The camera is a SceneObject, not a
  // sibling script, so adding a component here is onAwake-safe.
  private ensureAudioListener(): void {
    if (!this.cameraObject.getComponent("Component.AudioListenerComponent")) {
      this.cameraObject.createComponent("Component.AudioListenerComponent");
    }
  }

  private onStart(): void {
    this.crowd.setViewer(this.cameraObject);
    this.levelCard.onMorePeople.add(() => this.onMorePeople());
    this.levelCard.onFewer.add(() => this.onFewer());
    this.levelCard.onTestMyEye.add(() => this.onTestMyEye());
    this.levelCard.onStartAgain.add(() => this.startAgain());
    this.levelCard.onBegin.add(() => this.onBegin());
    this.eyeTestAnswers.onAnswer.add((e) => this.onAnswer(e.answer));
    this.eyeTestAnswers.onNext.add(() => this.onNext());
    this.eyeTestAnswers.setToneColors(this.calmColor, this.risingColor, this.dangerColor);
    this.summaryCard.onStartAgain.add(() => this.startAgain());

    // Nothing shows until the stage is anchored under the user (next frames).
    this.levelCard.setVisible(false);
    this.eyeTestAnswers.setVisible(false);
    this.summaryCard.setVisible(false);
    this.cardVisible = false;
    this.answersVisible = false;
    this.summaryVisible = false;

    if (this.debugColliders) {
      this.setColliderDebugAll(this.levelCard.getSceneObject(), true);
      this.setColliderDebugAll(this.eyeTestAnswers.getSceneObject(), true);
      this.setColliderDebugAll(this.summaryCard.getSceneObject(), true);
    }
    this.started = true;
  }

  private onUpdate(): void {
    if (!this.started || this.anchored) return;
    this.framesSinceStart++;
    if (this.framesSinceStart >= ANCHOR_AFTER_FRAMES) this.startAgain();
  }

  // ---------------------------------------------------------------- flow

  // Start again from anywhere: no figures left over, back to 1 per m² under the user's current pose.
  startAgain(): void {
    if (!this.started) return;
    this.generation++;
    this.eyeTest.end();
    this.crowd.clearCrowd(false);
    this.eyeTestAnswers.setVisible(false);
    this.summaryCard.setVisible(false);
    this.answersVisible = false;
    this.summaryVisible = false;

    this.anchorStage();
    this.placeUi();
    this.levelCard.setVisible(true);
    this.cardVisible = true;

    this.state.reset();
    this.sessionSeed = this.makeSeed();
    this.anchored = true;
    if (this.introPending) {
      this.introPending = false;
      this.showIntro();
    } else {
      this.intro = false;
      this.applyFeel();
    }
  }

  // First start: an empty room and the intro card; Begin brings the 1 per m² crowd.
  private showIntro(): void {
    this.intro = true;
    this.feelLayout = null;
    this.feelCell = null;
    this.crowd.setCardVeil(null);
    this.crowd.setTouch(false, null, null);
    this.floor.hideCountSquare();
    this.audio.stopMurmur();
    // The intro shows the whole 1-2-4-6 gauge in its tone colours (activeIndex -1).
    this.levelCard.setDensityScale(this.scaleLabels(), -1, 0, this.scaleColors());
    this.levelCard.showIntro(INTRO_TITLE, INTRO_LINE, INTRO_STAY, INTRO_SOURCE, this.calmColor, INTRO_TAGLINE);
  }

  private onBegin(): void {
    if (!this.anchored || !this.intro) return;
    this.intro = false;
    this.applyFeel();
  }

  private onMorePeople(): void {
    if (!this.anchored || this.intro || this.state.mode !== "feel") return;
    if (this.state.more()) this.applyFeel();
  }

  private onFewer(): void {
    if (!this.anchored || this.intro || this.state.mode !== "feel") return;
    if (this.state.fewer()) this.applyFeel();
  }

  // Feel mode: re-lay the crowd around the user's current floor point at the current level.
  private applyFeel(): void {
    const level = this.state.level();
    const d = level.density;
    const eye = this.eyeInLayout();
    const user: Pt = { x: eye.x, z: eye.z };
    const patchCm = Math.min(6, Math.max(4, Math.round(this.patchSizeM))) * CELL_CM;

    const layout = buildLayout(feelLayoutOptions(d, user, patchCm, this.sessionSeed + d));
    const heights = capHeights(layout.bodies, eye); // keeps every figure >= 25 cm (+3 margin) from the eyes
    this.crowd.showCrowd(layout, heights, user);
    // 6 per m²: now and then a slight push runs through the crowd, and the card says why it matters.
    if (level.tone === "danger") this.crowd.setWave(eye, () => this.onCrowdWave(d));

    const cell = countCell(layout, user);
    const tiles = tileRects(d, cell.centerX, cell.centerZ);
    const color = this.toneColor(level.tone);
    this.floor.showCountSquare(cell.centerX, cell.centerZ, tiles, nearestTile(tiles, user), color);
    this.audio.setMurmurDensity(d);

    this.levelCard.showLevel(densityDigit(d), level.line, level.source, color, DENSITY_UNIT, statusText(d));
    this.levelCard.setFeelButtons(this.state.canFewer(), this.state.canMore(), this.state.canTestEye());
    this.levelCard.setDensityScale(this.scaleLabels(), this.state.levelIndex, spacePerPersonM2(d), this.scaleColors());
    if (level.tone === "danger") this.levelCard.pulseAccent();
    // Reach out: anyone your hand reaches into lights up in the level colour, with a soft tick.
    this.crowd.setTouch(true, color, () => this.audio.playTick());
    // After showLevel: coming back from the eye test, the card only returns to its feel pose there.
    this.crowd.setCardVeil(this.cardVeil(eye)); // ghost the people between the eyes and the card

    this.feelLayout = layout;
    this.feelCell = cell;
  }

  private onCrowdWave(density: number): void {
    if (this.state.mode !== "feel" || this.state.level().density !== density) return;
    this.levelCard.showNote(WAVE_LINE, WAVE_SOURCE);
    this.levelCard.pulseAccent();
  }

  private onTestMyEye(): void {
    if (!this.anchored || this.intro || !this.state.canTestEye()) return;
    this.state.startEyeTest(this.makeSeed());
    this.feelLayout = null;
    this.feelCell = null;
    this.crowd.setCardVeil(null); // the judged crowd is never veiled
    this.crowd.setTouch(false, null, null); // the judged crowd stands 3 m away; heads light only in the reveal
    this.audio.setMurmurEyeTest(); // fixed volume: the sound must not give the answer away
    this.eyeTestAnswers.setVisible(true);
    this.answersVisible = true;
    this.startRound();
  }

  private startRound(): void {
    const round = this.state.round;
    this.eyeTest.beginRound(this.state.roundDensity(), this.sessionSeed + 101 * (round + 1));
    this.levelCard.showEyeTestPrompt(roundText(round + 1, this.state.roundCount), EYE_PROMPT, EYE_BANDS_SOURCE);
    this.eyeTestAnswers.showAnswers();
  }

  private onAnswer(answer: Answer): void {
    if (!this.anchored) return;
    const result = this.state.answer(answer);
    if (!result) return;
    this.eyeTestAnswers.lockAnswers(answer);
    const tone = toneFor(result.density);
    const color = this.toneColor(tone);
    const generation = this.generation;
    // Feedback only after the answer: light the heads of one square metre, then the verdict.
    this.eyeTest.reveal(color, () => {
      if (generation !== this.generation || this.state.mode !== "eyeTest") return;
      this.state.finishReveal();
      // White headline: in the tone colour, "Right" at 5-6 per m² read as a red (wrong) answer.
      // The tone colour stays on the lit heads.
      this.levelCard.showEyeTestVerdict(
        verdictHeadline(result.correct),
        verdictDetail(result.density),
        sourceForTone(tone),
        VERDICT_COLOR,
        result.correct,
        result.correct ? this.calmColor : MISSED_COLOR,
      );
      if (result.correct) this.audio.playRight();
      else this.audio.playWrong();
      this.eyeTestAnswers.showNext();
    });
  }

  private onNext(): void {
    if (this.state.mode !== "eyeTest" || this.state.phase !== "revealed") return;
    const mode = this.state.next();
    if (mode === "eyeTest") this.startRound();
    else if (mode === "summary") this.showSummary();
  }

  private showSummary(): void {
    this.eyeTest.end();
    this.crowd.clearCrowd(true);
    this.audio.stopMurmur();
    this.levelCard.setVisible(false);
    this.eyeTestAnswers.setVisible(false);
    this.cardVisible = false;
    this.answersVisible = false;
    this.summaryCard.setVisible(true);
    this.summaryVisible = true;
    const n = this.state.roundCount;
    const previousBest = this.recordBest(this.state.score, n);
    this.summaryCard.showSummary(
      scoreText(this.state.score, n),
      this.state.results.map(reviewChip),
      bestText(this.state.score, previousBest, n),
      SUMMARY_TIP,
      SUMMARY_RULE,
      SUMMARY_SOURCE,
      previousBest >= 0 && this.state.score > previousBest, // the same test bestText uses for "New best"
    );
  }

  // The best score kept on this device for this round count, before this run (-1: none), and
  // store this run's score if it beats it. Storage failing only loses the best-score line's history.
  private recordBest(score: number, roundCount: number): number {
    const key = BEST_SCORE_KEY + "." + roundCount;
    try {
      const store = global.persistentStorageSystem.store;
      const previous = store.has(key) ? store.getInt(key) : -1;
      if (score > previous) store.putInt(key, score);
      return previous;
    } catch (e) {
      print("BreathingRoomMain: best score not stored (" + e + ")");
      return -1;
    }
  }

  // ---------------------------------------------------------------- space

  // Stage origin on the assumed floor under the camera; local -Z = the camera's horizontal look.
  private anchorStage(): void {
    const eye = this.cameraObject.getTransform().getWorldPosition();
    const fwd = this.horizontalForward();
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    let rot = quat.angleAxis(yaw, vec3.up());
    // Handedness self-check: local -Z must land on the look direction, else flip the yaw.
    const probe = rot.multiplyVec3(new vec3(0, 0, -1));
    if (probe.x * fwd.x + probe.z * fwd.z < 0.99) rot = quat.angleAxis(-yaw, vec3.up());
    const t = this.stageRoot.getTransform();
    t.setWorldRotation(rot);
    t.setWorldPosition(new vec3(eye.x, eye.y - this.eyeHeightCm, eye.z));
  }

  private placeUi(): void {
    const eye = this.cameraObject.getTransform().getWorldPosition();
    const fwd = this.horizontalForward();
    this.levelCard.placeInFront(eye, fwd);
    this.eyeTestAnswers.placeInFront(eye, fwd);
    this.summaryCard.placeInFront(eye, fwd);
  }

  private horizontalForward(): vec3 {
    const f = this.cameraObject.getTransform().getWorldRotation().multiplyVec3(new vec3(0, 0, -1));
    const flat = new vec3(f.x, 0, f.z);
    const len = flat.length;
    return len > 1e-4 ? flat.uniformScale(1 / len) : new vec3(0, 0, -1);
  }

  // The feel-mode card's window: its rectangle from the card's live pose, in the layout frame (to
  // count who it passes through) and in world space (for the figure shader).
  private cardVeil(eye: Eye): CardVeil | null {
    const r = this.levelCard.feelViewRect();
    const cardTr = this.levelCard.getSceneObject().getTransform();
    const world = cardTr.getWorldPosition();
    const rot = cardTr.getWorldRotation();
    const local = this.stageRoot.getTransform().getInvertedWorldTransform().multiplyPoint(world);
    const c = fromStageLocal(local.x, local.z);
    const ahead = c.z - eye.z;
    if (!(ahead > 1)) return null;
    return {
      eye,
      aheadCm: ahead,
      centerRightCm: c.x - eye.x,
      centerUpCm: local.y - eye.y,
      halfWidthCm: r.halfWidthCm,
      halfHeightCm: r.halfHeightCm,
      maxAheadCm: CARD_VEIL_MAX_AHEAD_CM,
      worldCenter: world,
      worldRight: rot.multiplyVec3(vec3.right()).uniformScale(r.halfWidthCm),
      worldUp: rot.multiplyVec3(vec3.up()).uniformScale(r.halfHeightCm),
    };
  }

  // The camera in the layout frame (x right, z ahead, y = height above the assumed floor).
  private eyeInLayout(): Eye {
    const world = this.cameraObject.getTransform().getWorldPosition();
    const local = this.stageRoot.getTransform().getInvertedWorldTransform().multiplyPoint(world);
    const p = fromStageLocal(local.x, local.z);
    return { x: p.x, y: local.y, z: p.z };
  }

  // The level card's gauge: one label ("4 / m²") and one tone colour per feel level.
  private scaleLabels(): string[] {
    return LEVELS.map((l) => numberText(l.density));
  }

  private scaleColors(): vec4[] {
    return LEVELS.map((l) => this.toneColor(l.tone));
  }

  private toneColor(tone: Tone): vec4 {
    if (tone === "danger") return this.dangerColor;
    if (tone === "rising") return this.risingColor;
    return this.calmColor;
  }

  private makeSeed(): number {
    return 1 + Math.floor(Math.random() * 2147483646);
  }

  // ---------------------------------------------------------------- LEAF surface

  private isSettled(): boolean {
    return (
      this.anchored &&
      this.crowd.isSettled() &&
      this.floor.isSettled() &&
      !this.eyeTest.isRevealing()
    );
  }

  getTestSnapshot(): BreathingRoomSnapshot {
    const s = this.state;
    const mode = s.mode;
    const inFeel = mode === "feel";
    const density = inFeel ? s.level().density : s.roundDensity();
    const ready = this.wired && this.started;
    const layout = inFeel ? this.feelLayout : null;
    const cell = inFeel ? this.feelCell : null;
    let expected = 0;
    if (ready && inFeel && layout) expected = layout.bodies.length;
    else if (ready && mode === "eyeTest") expected = this.eyeTest.expectedFigures();
    return {
      mode,
      intro: this.intro,
      started: this.anchored,
      density,
      tone: density > 0 ? toneFor(density) : "calm",
      numberText: inFeel && !this.intro ? numberText(density) : "",
      settled: ready && this.isSettled(),
      activeFigures: ready ? this.crowd.activeCount() : 0,
      leavingFigures: ready ? this.crowd.leavingCount() : 0,
      expectedFigures: expected,
      countSquareExpected: layout && cell ? bodiesInCell(layout, cell.i, cell.k).length : 0,
      countSquareMeasured: ready && cell ? this.crowd.countInside(cell.centerX, cell.centerZ, CELL_CM) : 0,
      tilesShown: ready ? this.floor.tilesShown() : 0,
      minEyeClearanceCm: ready && this.anchored ? this.crowd.measureMinClearanceCm(this.eyeInLayout()) : NO_FIGURE_CLEARANCE_CM,
      veiledFigures: ready ? this.crowd.veiledCount() : 0,
      wavesStarted: ready ? this.crowd.waveCount() : 0,
      waving: ready && this.crowd.isWaving(),
      heartbeat: ready ? this.audio.heartbeatVolume() : 0,
      touched: ready ? this.crowd.touchedCount() : 0,
      touches: ready ? this.crowd.touchCount() : 0,
      eyeRound: inFeel ? 0 : s.round + 1,
      eyeRoundCount: s.roundCount,
      eyeDensity: inFeel ? 0 : s.roundDensity(),
      eyePhase: mode === "eyeTest" ? s.phase : "",
      headsLit: ready ? this.eyeTest.headsLit() : 0,
      headsTotal: ready ? this.eyeTest.headsTotal() : 0,
      lastCorrect: s.lastCorrect,
      score: s.score,
      cardVisible: this.cardVisible,
      answersVisible: this.answersVisible,
      summaryVisible: this.summaryVisible,
    };
  }

  // Walks the tree from `obj` and toggles debugDrawEnabled on every collider/body (the UI buttons'
  // colliders; the crowd has none). Drives the debugColliders @input.
  private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
    const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
    if (c) c.debugDrawEnabled = enable;
    const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
    if (b) b.debugDrawEnabled = enable;
    for (let i = 0; i < obj.getChildrenCount(); i++) {
      this.setColliderDebugAll(obj.getChild(i), enable);
    }
  }
}
