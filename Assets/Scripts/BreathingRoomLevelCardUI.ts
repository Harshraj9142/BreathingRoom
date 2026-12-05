// BreathingRoomLevelCardUI.ts - the Breathing Room level card.
//
// One card, four states, all pushed by the caller (passive view):
//   intro    - first start only: title, accent bar, one line, the stay-put line, source and Begin
//              (no header row, so no Start again).
//   feel     - density number in the level accent, accent bar, meaning line (holds,
//              then fades), source, and the Fewer / More people / Test my eye row.
//   prompt   - eye-test round + prompt + source (all text in the card's top ~19 cm).
//   verdict  - round + verdict headline in the pushed accent + detail + source.
// In the eye-test states the card hides its plate, so only its text shows, in the band between
// the judged crowd's heads and the answer row (EYE_TEST_BELOW_EYE_CM); feel mode puts the plate
// back and the card at aheadCm / belowEyeCm.
// "Start again" sits top-right in every state. The module holds no domain state: it
// renders the strings and colours it is given and reports button intent as events.
// It does own the meaning-line timing (hold meaningHoldSec, fade over meaningFadeSec).
//
// Built entirely with the project-local ./UIKitHelpers (UIKit 4.0 Flex layout, System3
// buttons, Canvas + single +Z content layer). The tree is built under this.sceneObject
// (the scene-authored "LevelCard" root) in onAwake; the panel starts hidden.
//
// Split across three files (size limit): this component (public API, pushed state,
// feel/prompt/verdict renderers), BreathingRoomLevelCardTree.ts (layout + tree build)
// and BreathingRoomLevelCardAnimator.ts (colour tweens, pulse, meaning hold/fade).

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {placeFacingEye, POP_FROM, POP_SEC, popIn, positiveOr, setItemShown, setTextColor, TEXT_PRIMARY, TEXT_SECONDARY, tween01, TYPE, withAlpha} from "./UIKitHelpers"
import type {CancelFunction} from "./UIKitHelpers"
import {spaceText} from "./BreathingRoomState"
import {copyColor, LevelCardAnimator, restingBarColor} from "./BreathingRoomLevelCardAnimator"
import type {CardIcons, CardTree} from "./BreathingRoomLevelCardTree"
import {
  buildLevelCardTree,
  CARD_H_CM,
  CARD_W_CM,
  HEADER_EYE_H,
  HEADER_FEEL_H,
  SCALE_STEPS,
  setHeaderHeight
} from "./BreathingRoomLevelCardTree"

// ─── Defaults for numeric @inputs (a serialized-unset input arrives as 0) ─────

const DEFAULT_AHEAD_CM = 100
const DEFAULT_BELOW_EYE_CM = 20
const DEFAULT_MEANING_HOLD_SEC = 6
const DEFAULT_COLOR_TRANSITION_MS = 400
const DEFAULT_MEANING_FADE_SEC = 0.8
/** Density scale: the other levels rest dim and regular; the current one is bold in the accent. */
const SCALE_DIM_ALPHA = 0.6
const SCALE_REST_WEIGHT = 400
/** The breathing-room number runs from the old level's value to the new one over this long. */
const SPACE_TWEEN_SEC = 0.7
const DEFAULT_PULSE_SEC = 1.2

/**
 * Eye test: card centre this far below the eye, at aheadCm. With no plate only the text shows,
 * and it fills the card's top ~19 cm: at 100 cm that is about -3.4° to -14.0°. So it sits
 * between the judged crowd's heads (3-6 m ahead, -3° and up) and the answer row (80 cm ahead,
 * -14.7° and down), and covers bodies only, never a head that has to be counted.
 */
const EYE_TEST_BELOW_EYE_CM = 22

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
  private visible = false
  private mode: CardMode = "none"

  private pushedTitle = ""
  private pushedNumber = ""
  private pushedMeaning = ""
  private pushedSource = ""
  /** Last feel-mode accent (number, bar, pulse edge). */
  private lastAccent: vec4 = copyColor(TEXT_PRIMARY, TEXT_PRIMARY)

  private pushedRound = ""
  private pushedPrompt = ""
  private pushedHeadline = ""
  private pushedDetail = ""
  private verdictAccent: vec4 = copyColor(TEXT_PRIMARY, TEXT_PRIMARY)

  /** Density scale: one label per feel level, and which one is current (-1: none). */
  private scaleLabels: string[] = []
  private scaleActive = -1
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
    const barColor = restingBarColor(TEXT_PRIMARY)

    const ui = buildLevelCardTree(
      this.sceneObject,
      icons,
      {number: this.lastAccent, bar: barColor, verdict: this.verdictAccent},
      {
        onStartAgain: () => this.onStartAgainEvent.invoke(),
        onFewer: () => this.onFewerEvent.invoke(),
        onMorePeople: () => this.onMorePeopleEvent.invoke(),
        onTestMyEye: () => this.onTestMyEyeEvent.invoke(),
        onBegin: () => this.onBeginEvent.invoke()
      }
    )
    this.anim = new LevelCardAnimator(
      ui,
      this.createEvent("DelayedCallbackEvent"),
      () => this.mode === "feel",
      barColor
    )
    this.ui = ui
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

  /** Intro (first start): title over the accent bar, one line, the stay-put line, source, Begin. */
  public showIntro(title: string, line: string, stay: string, source: string, accent: vec4): void {
    this.pushedTitle = title ?? ""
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

  /** Feel mode: density number, meaning line, source and the feel buttons. */
  public showLevel(numberText: string, meaning: string, source: string, accent: vec4): void {
    this.pushedNumber = numberText ?? ""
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
   * Feel mode's density scale: one label per level ("1", "2", "4", "6") and the current index,
   * drawn in the accent, and the breathing room each person has (m²), which runs from the last
   * value to this one. Stored always; applied while feel mode is shown.
   */
  public setDensityScale(labels: string[], activeIndex: number, spaceM2: number): void {
    this.scaleLabels = (labels ?? []).slice(0, SCALE_STEPS)
    this.scaleActive = activeIndex
    const from = this.spaceShown
    this.spaceTarget = spaceM2 > 0 ? spaceM2 : 0
    if (this.ui && this.mode === "feel") {
      this.applyScale(true)
      this.runSpace(from)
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
    ui.meaning.text.text = this.pushedMeaning
    ui.source.text.text = this.pushedSource
    anim.restartMeaningHold(
      positiveOr(this.meaningHoldSec, DEFAULT_MEANING_HOLD_SEC),
      positiveOr(this.meaningFadeSec, DEFAULT_MEANING_FADE_SEC)
    )
  }

  /** One slow pulse of the accent (number scale, bar alpha, backing edge). Feel mode only. */
  public pulseAccent(): void {
    if (!this.ui || !this.anim || this.mode !== "feel") return
    this.anim.pulse(this.lastAccent, positiveOr(this.pulseSec, DEFAULT_PULSE_SEC))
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

  /** Eye-test verdict mode: headline in the accent, detail and source; round unchanged. */
  public showEyeTestVerdict(headline: string, detail: string, source: string, accent: vec4): void {
    this.pushedHeadline = headline ?? ""
    this.pushedDetail = detail ?? ""
    this.pushedSource = source ?? ""
    this.verdictAccent = copyColor(accent, TEXT_PRIMARY)
    this.mode = "verdict"
    this.visible = true
    if (!this.ui) return
    this.renderVerdict(true)
    this.applyVisible()
  }

  // ─── Icons (exact icon-selector paths, loaded in onAwake) ─────────────────

  private loadIcons(): CardIcons {
    return {
      replay: this.loadIcon("replay", () => requireAsset("../Icons/replay.png") as Texture),
      personRemove: this.loadIcon("person_remove", () => requireAsset("../Icons/person_remove.png") as Texture),
      personAdd: this.loadIcon("person_add", () => requireAsset("../Icons/person_add.png") as Texture),
      visibility: this.loadIcon("visibility", () => requireAsset("../Icons/visibility.png") as Texture),
      arrowForward: this.loadIcon("arrow_forward", () => requireAsset("../Icons/arrow_forward.png") as Texture)
    }
  }

  private loadIcon(name: string, load: () => Texture): Texture | null {
    let tex: Texture | null = null
    try {
      tex = load()
    } catch (e) {
      tex = null
    }
    if (!tex) print("BreathingRoomLevelCardUI: icon '" + name + "' did not load; using a text-only label")
    return tex ? tex : null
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

  private renderFeel(animated: boolean, startMeaningHold: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    // A pulse belongs to the level it was started for; a new level starts from rest.
    anim.cancelPulse()
    anim.cancelMeaningFade()

    this.enterLayout(false)
    this.showHeader(true)
    setHeaderHeight(ui, HEADER_FEEL_H)
    setItemShown(ui.round.item, false)
    setItemShown(ui.number.item, true)
    setItemShown(ui.startAgain.item, true)

    ui.number.text.text = this.pushedNumber
    const sec = animated ? this.colorSec() : 0
    anim.tweenNumberColor(this.lastAccent, sec)
    anim.tweenBarAccent(this.lastAccent, sec)
    setItemShown(ui.accentBar.item, true)
    this.applyScale(true)

    ui.meaning.text.text = this.pushedMeaning
    setTextColor(ui.meaning.text, TEXT_SECONDARY)
    setItemShown(ui.meaning.item, true)

    setItemShown(ui.prompt.item, false)
    setItemShown(ui.verdict.item, false)
    setItemShown(ui.detail.item, false)

    ui.source.text.text = this.pushedSource
    setItemShown(ui.source.item, true)

    setItemShown(ui.buttonRow.item, true)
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

    this.enterLayout(true)
    this.showHeader(true)
    setHeaderHeight(ui, HEADER_EYE_H)
    setItemShown(ui.number.item, false)
    ui.round.text.text = this.pushedRound
    setItemShown(ui.round.item, true)
    setItemShown(ui.startAgain.item, true)

    setItemShown(ui.accentBar.item, false)
    this.applyScale(false)
    setItemShown(ui.meaning.item, false)
    setItemShown(ui.buttonRow.item, false)

    anim.cancelVerdictColor()
    ui.verdict.text.text = ""
    ui.detail.text.text = ""
    setItemShown(ui.verdict.item, false)
    setItemShown(ui.detail.item, false)

    ui.prompt.text.text = this.pushedPrompt
    setItemShown(ui.prompt.item, true)

    ui.source.text.text = this.pushedSource
    setItemShown(ui.source.item, true)
  }

  private renderVerdict(animated: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    anim.cancelPulse()
    anim.cancelMeaningFade()

    this.enterLayout(true)
    this.showHeader(true)
    setHeaderHeight(ui, HEADER_EYE_H)
    setItemShown(ui.number.item, false)
    ui.round.text.text = this.pushedRound
    setItemShown(ui.round.item, true)
    setItemShown(ui.startAgain.item, true)

    setItemShown(ui.accentBar.item, false)
    this.applyScale(false)
    setItemShown(ui.meaning.item, false)
    setItemShown(ui.buttonRow.item, false)
    setItemShown(ui.prompt.item, false)

    ui.verdict.text.text = this.pushedHeadline
    anim.tweenVerdictColor(this.verdictAccent, animated ? this.colorSec() : 0)
    setItemShown(ui.verdict.item, true)

    ui.detail.text.text = this.pushedDetail
    setItemShown(ui.detail.item, true)

    ui.source.text.text = this.pushedSource
    setItemShown(ui.source.item, true)
  }

  private renderIntro(animated: boolean): void {
    const ui = this.ui
    const anim = this.anim
    if (!ui || !anim) return
    anim.cancelPulse()
    anim.cancelMeaningFade()
    anim.cancelVerdictColor()

    this.enterLayout(false)
    this.showHeader(false)
    ui.introTitle.text.text = this.pushedTitle
    setItemShown(ui.introTitle.item, true)
    anim.tweenBarAccent(this.lastAccent, animated ? this.colorSec() : 0)
    setItemShown(ui.accentBar.item, true)
    this.applyScale(false)

    // The line stays: it is the whole explanation, so no hold and fade.
    ui.meaning.text.text = this.pushedMeaning
    setTextColor(ui.meaning.text, TEXT_PRIMARY)
    setItemShown(ui.meaning.item, true)

    setItemShown(ui.prompt.item, false)
    ui.verdict.text.text = ""
    setItemShown(ui.verdict.item, false)
    ui.detail.text.text = this.pushedDetail
    setItemShown(ui.detail.item, true)

    ui.source.text.text = this.pushedSource
    setItemShown(ui.source.item, true)

    setItemShown(ui.buttonRow.item, true)
    setItemShown(ui.fewer.item, false)
    setItemShown(ui.more.item, false)
    setItemShown(ui.testEye.item, false)
    setItemShown(ui.begin.item, true)
  }

  /** Header row (number or round, Start again) in every state but the intro, which has its title. */
  private showHeader(shown: boolean): void {
    const ui = this.ui
    if (!ui) return
    setItemShown(ui.header.item, shown)
    setItemShown(ui.introTitle.item, !shown)
  }

  private applyScale(shown: boolean): void {
    const ui = this.ui
    if (!ui) return
    const show = shown && this.scaleLabels.length > 0
    setItemShown(ui.scale.item, show)
    if (!show) {
      this.stopSpace()
      return
    }
    setItemShown(ui.space.item, this.spaceTarget > 0)
    setTextColor(ui.space.text, this.lastAccent)
    if (!this.spaceCancel) this.setSpace(this.spaceTarget)
    const dim = withAlpha(TEXT_SECONDARY, SCALE_DIM_ALPHA)
    for (let i = 0; i < ui.scaleSteps.length; i++) {
      const step = ui.scaleSteps[i]
      const label = i < this.scaleLabels.length ? this.scaleLabels[i] : ""
      setItemShown(step.item, label !== "")
      if (label === "") continue
      const active = i === this.scaleActive
      step.text.text = label
      step.text.weight = active ? TYPE.boldWeight : SCALE_REST_WEIGHT
      setTextColor(step.text, active ? this.lastAccent : dim)
    }
  }

  // Run the breathing-room number from `from` to the target (jump when there is nothing to run from).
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
    if (this.ui) this.ui.space.text.text = m2 > 0 ? spaceText(m2) : ""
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
