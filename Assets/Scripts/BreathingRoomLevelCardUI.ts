// BreathingRoomLevelCardUI.ts - the Breathing Room level card.
//
// One card, four states, all pushed by the caller (passive view):
//   intro    - first start only: title, tagline, accent bar, the whole 1-2-4-6 gauge, the
//              crowd line and the stay-put line (each with an icon), source and Begin
//              (no header row, so no Start again).
//   feel     - status pill, density digit + unit, breathing-room line and the "your share of
//              1 m²" square, the gauge lit up to the level, meaning line (holds, then fades),
//              source, and the Fewer / More people / Test my eye row.
//   prompt   - eye-test round pill + prompt + source (all text in the card's top ~15 cm).
//   verdict  - round pill + right/wrong icon and headline + detail + source.
// In the eye-test states the card hides its glass plate, so only its text shows, in the band
// between the judged crowd's heads and the answer row (EYE_TEST_BELOW_EYE_CM); feel mode puts
// the plate back and the card at aheadCm / belowEyeCm.
// "Start again" sits top-right in every state but the intro. The module holds no domain state:
// it renders the strings and colours it is given and reports button intent as events.
// It does own the meaning-line timing (hold meaningHoldSec, fade over meaningFadeSec).
//
// Built entirely with the project-local ./UIKitHelpers (UIKit 4.0 Flex layout, System3
// buttons, Canvas + single +Z content layer). The tree is built under this.sceneObject
// (the scene-authored "LevelCard" root) in onAwake; the panel starts hidden.
//
// Split across three files (size limit): this component (public API, pushed state,
// renderers), BreathingRoomLevelCardTree.ts (layout + tree build) and
// BreathingRoomLevelCardAnimator.ts (accent tween, pulse, meaning hold/fade).

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {
  applyFont,
  lerpColor,
  loadIcon,
  placeFacingEye,
  POP_FROM,
  POP_SEC,
  popIn,
  positiveOr,
  setIconColor,
  setIconShown,
  setItemShown,
  setTextColor,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  tween01,
  withAlpha
} from "./UIKitHelpers"
import type {CancelFunction} from "./UIKitHelpers"
import {spaceText} from "./BreathingRoomState"
import {copyColor, LevelCardAnimator, restingBarColor} from "./BreathingRoomLevelCardAnimator"
import type {CardIcons, CardTree} from "./BreathingRoomLevelCardTree"
import {buildLevelCardTree, CARD_H_CM, CARD_W_CM, SCALE_STEPS, shareSide} from "./BreathingRoomLevelCardTree"

// ─── Defaults for numeric @inputs (a serialized-unset input arrives as 0) ─────

const DEFAULT_AHEAD_CM = 100
const DEFAULT_BELOW_EYE_CM = 20
const DEFAULT_MEANING_HOLD_SEC = 6
const DEFAULT_COLOR_TRANSITION_MS = 400
const DEFAULT_MEANING_FADE_SEC = 0.8
/** The breathing-room number (and the share square) runs from the old level's value to the new one. */
const SPACE_TWEEN_SEC = 0.7
const DEFAULT_PULSE_SEC = 1.2
/** Gauge: segments fade to their new colours over this long. */
const GAUGE_TWEEN_SEC = 0.45
/** Gauge looks: unlit track, lit-but-passed segment, the whole scale on the intro. */
const SEG_TRACK = new vec4(1, 1, 1, 0.14)
const SEG_PASSED_ALPHA = 0.45
const SEG_INTRO_ALPHA = 0.8
const SEG_LABEL_DIM_ALPHA = 0.55

/**
 * Eye test: card centre this far below the eye, at aheadCm. With no plate only the text shows,
 * and it fills the card's top ~18 cm: at 100 cm that is about -3.4° to -13.5°. So it sits
 * between the judged crowd's heads (3-6 m ahead, -3° and up) and the answer row (80 cm ahead,
 * -14.7° and down), and covers bodies only, never a head that has to be counted.
 * (Top edge = -23.75 + 35.5 / 2 = -6 cm, as in v1.)
 */
const EYE_TEST_BELOW_EYE_CM = 23.75

/** Margin around the card for the crowd veil, cm. */
const VEIL_MARGIN_CM = 3

/** The card's footprint in the view, for the crowd veil (feel mode only). */
export interface CardViewRect {
  aheadCm: number
  centerUpCm: number
  halfWidthCm: number
  halfHeightCm: number
}

type CardMode = "none" | "intro" | "feel" | "prompt" | "verdict"

@component
export class BreathingRoomLevelCardUI extends BaseScriptComponent {
  @input
  @hint("Distance ahead of the eye (horizontal), cm")
  aheadCm: number = DEFAULT_AHEAD_CM

  @input
  @hint("Card centre below eye height, cm")
  belowEyeCm: number = DEFAULT_BELOW_EYE_CM

  @input
  @hint("Seconds the meaning line stays at full opacity before it fades")
  meaningHoldSec: number = DEFAULT_MEANING_HOLD_SEC

  @input
  @hint("Accent colour transition, milliseconds")
  colorTransitionMs: number = DEFAULT_COLOR_TRANSITION_MS

  @input
  @hint("Meaning line fade-out duration, seconds")
  meaningFadeSec: number = DEFAULT_MEANING_FADE_SEC

  @input
  @hint("Duration of the single slow accent pulse, seconds")
  pulseSec: number = DEFAULT_PULSE_SEC

  // ─── Events (intent only) ─────────────────────────────────────────────────

  private readonly onMorePeopleEvent = new Event<void>()
  public readonly onMorePeople: PublicApi<void> = this.onMorePeopleEvent.publicApi()

  private readonly onFewerEvent = new Event<void>()
  public readonly onFewer: PublicApi<void> = this.onFewerEvent.publicApi()

  private readonly onTestMyEyeEvent = new Event<void>()
  public readonly onTestMyEye: PublicApi<void> = this.onTestMyEyeEvent.publicApi()

  private readonly onStartAgainEvent = new Event<void>()
  public readonly onStartAgain: PublicApi<void> = this.onStartAgainEvent.publicApi()

  private readonly onBeginEvent = new Event<void>()
  public readonly onBegin: PublicApi<void> = this.onBeginEvent.publicApi()

  // ─── Pushed state (stored at any time, rendered once built) ──────────────

  private ui: CardTree | null = null
  private anim: LevelCardAnimator | null = null
  private icons: CardIcons | null = null
  private visible = false
  private mode: CardMode = "none"

  private pushedTitle = ""
  private pushedTagline = ""
  private pushedNumber = ""
  private pushedUnit = ""
  private pushedStatus = ""
  private pushedMeaning = ""
  private pushedSource = ""
  /** Last feel-mode / intro accent. */
  private lastAccent: vec4 = copyColor(TEXT_PRIMARY, TEXT_PRIMARY)

  private pushedRound = ""
  private pushedPrompt = ""
  private pushedHeadline = ""
  private pushedDetail = ""
  private verdictAccent: vec4 = copyColor(TEXT_PRIMARY, TEXT_PRIMARY)
  private verdictCorrect = true
  private verdictIconColor: vec4 = copyColor(TEXT_PRIMARY, TEXT_PRIMARY)

  /** Gauge: one label and colour per feel level, and which one is current (-1: the whole scale). */
  private scaleLabels: string[] = []
  private scaleColors: vec4[] = []
  private scaleActive = -1
  private segShown: vec4[] = []
  private gaugeCancel: CancelFunction | null = null
  /** Breathing room per person at the current level (m², 0: none) and the value shown now. */
  private spaceTarget = 0
  private spaceShown = 0
  private spaceCancel: CancelFunction | null = null
  private popCancel: CancelFunction | null = null

  private canFewer = false
  private canMore = true
  private canTestEye = false

  // Last pose from placeInFront, reused when the mode moves the card.
  private placedEye: vec3 | null = null
  private placedForward: vec3 | null = null
  private placedEyeTest = false

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  onAwake(): void {
    const icons = this.loadIcons()
    this.icons = icons
    const ui = buildLevelCardTree(
      this.sceneObject,
      icons,
      {number: this.lastAccent, bar: restingBarColor(this.lastAccent), verdict: this.verdictAccent},
      {
        onStartAgain: () => this.onStartAgainEvent.invoke(),
        onFewer: () => this.onFewerEvent.invoke(),
        onMorePeople: () => this.onMorePeopleEvent.invoke(),
        onTestMyEye: () => this.onTestMyEyeEvent.invoke(),
        onBegin: () => this.onBeginEvent.invoke()
      }
    )
    this.anim = new LevelCardAnimator(ui, this.createEvent("DelayedCallbackEvent"), () => this.mode === "feel", this.lastAccent)
    this.ui = ui
    for (let i = 0; i < SCALE_STEPS; i++) this.segShown.push(copyColor(SEG_TRACK, SEG_TRACK))
    // Starts hidden; applyState renders whatever was pushed before the build and
    // then applies the requested visibility.
    ui.shell.host.enabled = false
    this.applyState()
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  /** Pose the card ahead of the eye, facing it. Never changes visibility. */
  public placeInFront(eye: vec3, forward: vec3): void {
    this.placedEye = eye
    this.placedForward = forward
    this.applyPose()
  }

  /** Where the feel-mode card sits in the view (the crowd ghosts figures in front of it). */
  public feelViewRect(): CardViewRect {
    return {
      aheadCm: positiveOr(this.aheadCm, DEFAULT_AHEAD_CM),
      centerUpCm: -positiveOr(this.belowEyeCm, DEFAULT_BELOW_EYE_CM),
      halfWidthCm: CARD_W_CM / 2 + VEIL_MARGIN_CM,
      halfHeightCm: CARD_H_CM / 2 + VEIL_MARGIN_CM
    }
  }

  /** Show or hide the whole panel (one host). */
  public setVisible(visible: boolean): void {
    this.visible = visible === true
    this.applyVisible()
  }

  /**
   * Intro (first start): title, tagline, accent bar, the whole gauge (if setDensityScale was
   * called with activeIndex -1), the crowd line, the stay-put line, source, Begin.
   */
  public showIntro(title: string, line: string, stay: string, source: string, accent: vec4, tagline: string = ""): void {
    this.pushedTitle = title ?? ""
    this.pushedTagline = tagline ?? ""
    this.pushedMeaning = line ?? ""
    this.pushedDetail = stay ?? ""
    this.pushedSource = source ?? ""
    this.lastAccent = copyColor(accent, TEXT_PRIMARY)
    this.mode = "intro"
    this.visible = true
    if (!this.ui) return
    this.renderIntro(true)
    this.applyVisible()
    this.pop()
  }

  /**
   * Feel mode: density digit (numberText, e.g. "6") with its unit ("people per m²"), status pill
   * text ("DANGER"), meaning line, source and the feel buttons, all in `accent`.
   */
  public showLevel(numberText: string, meaning: string, source: string, accent: vec4, unit: string = "", status: string = ""): void {
    this.pushedNumber = numberText ?? ""
    this.pushedUnit = unit ?? ""
    this.pushedStatus = status ?? ""
    this.pushedMeaning = meaning ?? ""
    this.pushedSource = source ?? ""
    this.lastAccent = copyColor(accent, TEXT_PRIMARY)
    this.mode = "feel"
    this.visible = true
    if (!this.ui) return
    this.renderFeel(true, true)
    this.applyVisible()
  }

  /**
   * The density gauge: one label per level ("1", "2", "4", "6"), the current index (-1: the
   * intro's whole scale), each level's tone colour, and the breathing room each person has
   * (m²), which runs from the last value to this one. Stored always; applied when shown.
   */
  public setDensityScale(labels: string[], activeIndex: number, spaceM2: number, colors: vec4[] = []): void {
    this.scaleLabels = (labels ?? []).slice(0, SCALE_STEPS)
    this.scaleColors = (colors ?? []).slice(0, SCALE_STEPS).map((c) => copyColor(c, TEXT_PRIMARY))
    this.scaleActive = activeIndex
    const from = this.spaceShown
    this.spaceTarget = spaceM2 > 0 ? spaceM2 : 0
    if (this.ui && (this.mode === "feel" || this.mode === "intro")) {
      this.applyScale(true, true)
      if (this.mode === "feel") this.runSpace(from)
    }
  }

  /** Which feel buttons are offered. Stored always; applied while feel mode is shown. */
  public setFeelButtons(canFewer: boolean, canMore: boolean, canTestEye: boolean): void {
    this.canFewer = canFewer === true
    this.canMore = canMore === true
    this.canTestEye = canTestEye === true
    if (!this.ui) return
    if (this.mode === "feel" || this.mode === "none") this.applyFeelButtons()
  }

  /**
   * Feel mode: swap the meaning line and source for a note (the 6 per m² wave), shown at full
   * strength and faded like the meaning line. Number, accent and buttons stay as they are.
   */
  public showNote(line: string, source: string): void {
    if (this.mode !== "feel") return
    this.pushedMeaning = line ?? ""
    this.pushedSource = source ?? ""
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    ui.meaning.text.text.text = this.pushedMeaning
    this.applySource()
    anim.restartMeaningHold(
      positiveOr(this.meaningHoldSec, DEFAULT_MEANING_HOLD_SEC),
      positiveOr(this.meaningFadeSec, DEFAULT_MEANING_FADE_SEC)
    )
  }

  /** One slow pulse of the accent (digit, glass edge, pill, share square). Feel mode only. */
  public pulseAccent(): void {
    if (!this.ui || !this.anim || this.mode !== "feel") return
    this.anim.pulse(positiveOr(this.pulseSec, DEFAULT_PULSE_SEC))
  }

  /** Eye-test prompt mode: round, prompt and source. */
  public showEyeTestPrompt(roundText: string, prompt: string, source: string): void {
    this.pushedRound = roundText ?? ""
    this.pushedPrompt = prompt ?? ""
    this.pushedSource = source ?? ""
    this.pushedHeadline = ""
    this.pushedDetail = ""
    const wasPrompt = this.mode === "prompt" || this.mode === "verdict"
    this.mode = "prompt"
    this.visible = true
    if (!this.ui) return
    this.renderPrompt()
    this.applyVisible()
    if (!wasPrompt) this.pop() // into the eye test; later rounds keep the card still
  }

  /**
   * Eye-test verdict mode: headline in the accent, a right / wrong icon in iconColor, detail and
   * source; round unchanged.
   */
  public showEyeTestVerdict(
    headline: string,
    detail: string,
    source: string,
    accent: vec4,
    correct: boolean = true,
    iconColor: vec4 | null = null
  ): void {
    this.pushedHeadline = headline ?? ""
    this.pushedDetail = detail ?? ""
    this.pushedSource = source ?? ""
    this.verdictAccent = copyColor(accent, TEXT_PRIMARY)
    this.verdictCorrect = correct !== false
    this.verdictIconColor = copyColor(iconColor, this.verdictAccent)
    this.mode = "verdict"
    this.visible = true
    if (!this.ui) return
    this.renderVerdict(true)
    this.applyVisible()
  }

  // ─── Icons (exact icon-selector paths, loaded in onAwake) ─────────────────

  private loadIcons(): CardIcons {
    const o = "BreathingRoomLevelCardUI"
    return {
      replay: loadIcon(o, "replay", () => requireAsset("../Icons/replay.png") as Texture),
      personRemove: loadIcon(o, "person_remove", () => requireAsset("../Icons/person_remove.png") as Texture),
      personAdd: loadIcon(o, "person_add", () => requireAsset("../Icons/person_add.png") as Texture),
      visibility: loadIcon(o, "visibility", () => requireAsset("../Icons/visibility.png") as Texture),
      arrowForward: loadIcon(o, "arrow_forward", () => requireAsset("../Icons/arrow_forward.png") as Texture),
      person: loadIcon(o, "person", () => requireAsset("../Icons/person.png") as Texture),
      groups: loadIcon(o, "groups", () => requireAsset("../Icons/groups.png") as Texture),
      frontHand: loadIcon(o, "front_hand", () => requireAsset("../Icons/front_hand.png") as Texture),
      book: loadIcon(o, "menu_book", () => requireAsset("../Icons/menu_book.png") as Texture),
      right: loadIcon(o, "check_circle", () => requireAsset("../Icons/check_circle.png") as Texture),
      wrong: loadIcon(o, "cancel", () => requireAsset("../Icons/cancel.png") as Texture)
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  /** Re-render the stored state after the build (no tweens), then apply visibility. */
  private applyState(): void {
    if (!this.ui) return
    if (this.mode === "intro") {
      this.renderIntro(false)
    } else if (this.mode === "prompt") {
      this.renderPrompt()
    } else if (this.mode === "verdict") {
      this.renderVerdict(false)
    } else {
      // "none" lays out the feel card (empty) so a bare setVisible(true) shows a sane card.
      this.renderFeel(false, this.mode === "feel")
    }
    this.applyVisible()
  }

  private applyVisible(): void {
    if (!this.ui) return
    const host = this.ui.shell.host
    const turningOn = this.visible && !host.enabled
    host.enabled = this.visible
    if (turningOn) this.pop()
  }

  /** The card pops in (scale 0.9 -> 1): on appearing and on entering a new state. */
  private pop(): void {
    if (!this.ui) return
    if (this.popCancel) this.popCancel()
    this.popCancel = popIn(this.ui.shell.host, POP_SEC, POP_FROM)
  }

  /** Feel pose or eye-test pose (text between the heads and the answers), from the last placeInFront. */
  private applyPose(): void {
    if (!this.placedEye || !this.placedForward) return
    const eyeTest = this.mode === "prompt" || this.mode === "verdict"
    this.placedEyeTest = eyeTest
    const ahead = positiveOr(this.aheadCm, DEFAULT_AHEAD_CM)
    const below = eyeTest ? EYE_TEST_BELOW_EYE_CM : positiveOr(this.belowEyeCm, DEFAULT_BELOW_EYE_CM)
    placeFacingEye(this.sceneObject, this.placedEye, this.placedForward, ahead, below)
  }

  /** Eye test: no plate, so the empty lower part of the card never veils the crowd. */
  private setPlateShown(shown: boolean): void {
    if (!this.ui) return
    const backing = this.ui.shell.backing.sceneObject
    if (backing.enabled !== shown) backing.enabled = shown
  }

  private enterLayout(eyeTest: boolean): void {
    this.setPlateShown(!eyeTest)
    if (this.placedEyeTest !== eyeTest) this.applyPose()
  }

  /** Which of the card's sections are shown (each a laid-out row). */
  private showSections(s: {
    header: boolean
    status?: boolean
    intro?: boolean
    hero?: boolean
    meaning?: boolean
    prompt?: boolean
    verdict?: boolean
    detail?: boolean
    buttons?: boolean
  }): void {
    const ui = this.ui
    if (!ui) return
    setItemShown(ui.header.item, s.header)
    setItemShown(ui.status.rect.item, s.header && s.status === true)
    setItemShown(ui.round.rect.item, s.header && s.status !== true)
    setItemShown(ui.startAgain.item, s.header)
    const intro = s.intro === true
    setItemShown(ui.introTitle.item, intro)
    setItemShown(ui.tagline.item, intro && this.pushedTagline !== "")
    // v2: the coloured gauge under the tagline replaces v1's accent bar (kept, never shown).
    setItemShown(ui.accentBar.item, false)
    setItemShown(ui.hero.item, s.hero === true)
    setItemShown(ui.meaning.row.item, s.meaning === true)
    setItemShown(ui.prompt.item, s.prompt === true)
    setItemShown(ui.verdict.row.item, s.verdict === true)
    setItemShown(ui.detail.row.item, s.detail === true)
    setItemShown(ui.buttonRow.item, s.buttons === true)
  }

  private renderFeel(animated: boolean, startMeaningHold: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    // A pulse belongs to the level it was started for; a new level starts from rest.
    anim.cancelPulse()
    anim.cancelMeaningFade()
    anim.cancelVerdictColor()

    this.enterLayout(false)
    this.showSections({header: true, status: true, hero: true, meaning: true, buttons: true})

    ui.status.text.text.text = this.pushedStatus
    ui.number.text.text = this.pushedNumber
    ui.unit.text.text = this.pushedUnit.replace(" per ", "\nper ")
    anim.tweenAccent(this.lastAccent, animated ? this.colorSec() : 0)
    this.applyScale(true, animated)
    if (!this.spaceCancel) this.setSpace(this.spaceTarget)

    setIconShown(ui.meaning.icon, false)
    ui.meaning.text.text.text = this.pushedMeaning
    setTextColor(ui.meaning.text.text, TEXT_SECONDARY)
    this.applySource()
    this.applyFeelButtons()

    if (startMeaningHold) {
      anim.restartMeaningHold(
        positiveOr(this.meaningHoldSec, DEFAULT_MEANING_HOLD_SEC),
        positiveOr(this.meaningFadeSec, DEFAULT_MEANING_FADE_SEC)
      )
    }
  }

  private renderPrompt(): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    anim.cancelPulse()
    anim.cancelMeaningFade()
    anim.cancelVerdictColor()

    this.enterLayout(true)
    this.showSections({header: true, prompt: true})
    this.applyScale(false, false)
    ui.round.text.text.text = this.pushedRound
    ui.verdict.text.text.text = ""
    ui.detail.text.text.text = ""
    ui.prompt.text.text = this.pushedPrompt
    this.applySource()
  }

  private renderVerdict(animated: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    anim.cancelPulse()
    anim.cancelMeaningFade()

    this.enterLayout(true)
    this.showSections({header: true, verdict: true, detail: true})
    this.applyScale(false, false)
    ui.round.text.text.text = this.pushedRound

    const icons = this.icons
    const tex = icons ? (this.verdictCorrect ? icons.right : icons.wrong) : null
    if (tex) ui.verdict.icon.image.mainPass.baseTex = tex
    setIconColor(ui.verdict.icon, this.verdictIconColor)
    setIconShown(ui.verdict.icon, tex !== null)
    ui.verdict.text.text.text = this.pushedHeadline
    anim.tweenVerdictColor(this.verdictAccent, animated ? this.colorSec() : 0)

    setIconShown(ui.detail.icon, false)
    ui.detail.text.text.text = this.pushedDetail
    this.applySource()
  }

  private renderIntro(animated: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    anim.cancelPulse()
    anim.cancelMeaningFade()
    anim.cancelVerdictColor()

    this.enterLayout(false)
    this.showSections({header: false, intro: true, meaning: true, detail: true, buttons: true})
    ui.introTitle.text.text = this.pushedTitle
    ui.tagline.text.text = this.pushedTagline
    anim.tweenAccent(this.lastAccent, animated ? this.colorSec() : 0)
    this.applyScale(true, animated)

    // The lines stay: they are the whole explanation, so no hold and fade.
    setIconShown(ui.meaning.icon, true)
    setIconColor(ui.meaning.icon, this.lastAccent)
    ui.meaning.text.text.text = this.pushedMeaning
    setTextColor(ui.meaning.text.text, TEXT_PRIMARY)
    setIconShown(ui.detail.icon, true)
    setIconColor(ui.detail.icon, this.lastAccent)
    ui.detail.text.text.text = this.pushedDetail
    this.applySource()

    setItemShown(ui.fewer.item, false)
    setItemShown(ui.more.item, false)
    setItemShown(ui.testEye.item, false)
    setItemShown(ui.begin.item, true)
  }

  /** Source line with its book icon (no source: no icon, so an empty line stays empty). */
  private applySource(): void {
    const ui = this.ui
    if (!ui) return
    ui.source.text.text.text = this.pushedSource
    setIconShown(ui.source.icon, this.pushedSource !== "")
    setIconColor(ui.source.icon, withAlpha(TEXT_SECONDARY, 0.8))
  }

  // ─── Gauge ────────────────────────────────────────────────────────────────

  /** The gauge: hidden, the intro's whole scale, or lit up to the current level. */
  private applyScale(shown: boolean, animated: boolean): void {
    const ui = this.ui
    if (!ui) return
    const show = shown && this.scaleLabels.length > 0
    setItemShown(ui.scale.item, show)
    if (!show) {
      this.stopGauge()
      return
    }
    const whole = this.scaleActive < 0
    const targets: vec4[] = []
    for (let i = 0; i < ui.segments.length; i++) {
      const seg = ui.segments[i]
      const label = i < this.scaleLabels.length ? this.scaleLabels[i] : ""
      setItemShown(seg.cell.item, label !== "")
      const tone = i < this.scaleColors.length ? this.scaleColors[i] : TEXT_PRIMARY
      const active = i === this.scaleActive
      if (whole) targets.push(withAlpha(tone, SEG_INTRO_ALPHA))
      else if (active) targets.push(withAlpha(tone, 1))
      else if (i < this.scaleActive) targets.push(withAlpha(tone, SEG_PASSED_ALPHA))
      else targets.push(copyColor(SEG_TRACK, SEG_TRACK))
      seg.label.text.text = label
      applyFont(seg.label.text, active ? "display" : "body")
      setTextColor(seg.label.text, active ? TEXT_PRIMARY : withAlpha(TEXT_SECONDARY, whole ? 0.85 : SEG_LABEL_DIM_ALPHA))
    }
    this.runGauge(targets, animated)
  }

  private runGauge(targets: vec4[], animated: boolean): void {
    this.stopGauge()
    const from = this.segShown.map((c) => copyColor(c, SEG_TRACK))
    const set = (t: number) => {
      const ui = this.ui
      if (!ui) return
      for (let i = 0; i < ui.segments.length && i < targets.length; i++) {
        const c = t >= 1 ? copyColor(targets[i], targets[i]) : lerpColor(from[i], targets[i], t)
        this.segShown[i] = c
        ui.segments[i].bar.rect.backgroundColor = c
      }
    }
    if (!animated) {
      set(1)
      return
    }
    this.gaugeCancel = tween01(GAUGE_TWEEN_SEC, set, () => {
      this.gaugeCancel = null
      set(1)
    })
  }

  private stopGauge(): void {
    if (this.gaugeCancel) {
      this.gaugeCancel()
      this.gaugeCancel = null
    }
  }

  // ─── Breathing room (line + share square) ─────────────────────────────────

  // Run the breathing room from `from` to the target (jump when there is nothing to run from).
  private runSpace(from: number): void {
    this.stopSpace()
    const to = this.spaceTarget
    if (!(from > 0) || !(to > 0) || Math.abs(from - to) < 0.005) {
      this.setSpace(to)
      return
    }
    this.spaceCancel = tween01(
      SPACE_TWEEN_SEC,
      (t) => this.setSpace(from + (to - from) * t),
      () => {
        this.spaceCancel = null
        this.setSpace(to)
      },
      "ease-out-sine"
    )
  }

  private stopSpace(): void {
    if (this.spaceCancel) {
      this.spaceCancel()
      this.spaceCancel = null
    }
  }

  private setSpace(m2: number): void {
    this.spaceShown = m2
    const ui = this.ui
    if (!ui) return
    ui.space.text.text = m2 > 0 ? spaceText(m2) : ""
    const side = shareSide(m2)
    ui.squareFill.rect.size = new vec2(side, side)
    ui.squareFill.rect.cornerRadius = Math.min(0.35, side / 2)
    ui.squareFill.so.enabled = side > 0.05
    // The person icon shrinks with a tight share, so it never spills over the inner square.
    const icon = Math.min(2.2, side * 0.62)
    ui.squareIcon.so.getTransform().setLocalScale(new vec3(icon, icon, 1))
  }

  private applyFeelButtons(): void {
    const ui = this.ui
    if (!ui) return
    // Fewer always holds its slot (dimmed and inert at 1 per m²), so More people never
    // slides sideways under the hand when Fewer becomes available. Shown first, so the
    // Element is enabled when its state changes.
    setItemShown(ui.begin.item, false)
    setItemShown(ui.fewer.item, true)
    ui.fewer.button.inactive = !this.canFewer
    setItemShown(ui.more.item, this.canMore)
    setItemShown(ui.testEye.item, !this.canMore && this.canTestEye)
  }

  private colorSec(): number {
    return positiveOr(this.colorTransitionMs, DEFAULT_COLOR_TRANSITION_MS) / 1000
  }
}
