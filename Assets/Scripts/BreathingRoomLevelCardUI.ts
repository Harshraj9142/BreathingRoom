// BreathingRoomLevelCardUI.ts - the Breathing Room level card.
//
// One card, three states, all pushed by the caller (passive view):
//   feel     - density number in the level accent, accent bar, meaning line (holds,
//              then fades), source, and the Fewer / More people / Test my eye row.
//   prompt   - eye-test round + prompt + source (all text in the card's top ~19 cm,
//              because the nearer answer row covers the lower part).
//   verdict  - round + verdict headline in the pushed accent + detail + source.
// "Start again" sits top-right in every state. The module holds no domain state: it
// renders the strings and colours it is given and reports button intent as events.
// It does own the meaning-line timing (hold meaningHoldSec, fade over meaningFadeSec).
//
// Built entirely with the project-local ./UIKitHelpers (UIKit 4.0 Flex layout, System3
// buttons, Canvas + single +Z content layer). The tree is built under this.sceneObject
// (the scene-authored "LevelCard" root) in onAwake; the panel starts hidden.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import type {ButtonCell, CancelFunction, FlexBox, PanelShell, RectCell, TextCell} from "./UIKitHelpers"
import {
  addButtonCell,
  addFlexBox,
  addRectCell,
  addTextCell,
  buildPanelShell,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  lerpColor,
  placeFacingEye,
  PLATE_EDGE,
  positiveOr,
  setItemShown,
  setTextColor,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  tween01,
  tweenColor,
  TYPE,
  withAlpha
} from "./UIKitHelpers"

// ─── Defaults for numeric @inputs (a serialized-unset input arrives as 0) ─────

const DEFAULT_AHEAD_CM = 100
const DEFAULT_BELOW_EYE_CM = 20
const DEFAULT_MEANING_HOLD_SEC = 6
const DEFAULT_COLOR_TRANSITION_MS = 400
const DEFAULT_MEANING_FADE_SEC = 0.8
const DEFAULT_PULSE_SEC = 1.2

// ─── Layout (cm) ────────────────────────────────────────────────────────────

const PANEL_W = 40
const PANEL_H = 31
const PAD_X = 1.4
const PAD_Y = 1.2
const COLUMN_GAP = 0.6
/** Column inner width: 40 - 2 * 1.4 = 37.2. */
const INNER_W = PANEL_W - 2 * PAD_X

const HEADER_FEEL_H = 9.0
const HEADER_EYE_H = 6.0

const NUMBER_W = 22.0
const NUMBER_H = 9.0
const ROUND_W = 22.0
const ROUND_H = 6.0
const START_AGAIN_W = 14
const START_AGAIN_H = 6
const START_AGAIN_ICON_CM = 2.0

const ACCENT_BAR_H = 0.35
const MEANING_H = 5.8
const PROMPT_H = 6.0
const VERDICT_H = 4.8
const DETAIL_H = 3.0
const SOURCE_H = 1.8

const BUTTON_ROW_H = 6.5
const BUTTON_ROW_GAP = 1.6
const FEWER_W = 12
const WIDE_BUTTON_W = 19.5
const ROW_ICON_CM = 2.4

// ─── Look ───────────────────────────────────────────────────────────────────

/** Resting alpha of the accent bar; the pulse lifts it to 1 and back. */
const ACCENT_BAR_ALPHA = 0.85
/** Pulse peak: number scale 1 -> 1.05, backing edge towards the accent at 45 %. */
const PULSE_SCALE_GAIN = 0.05
const PULSE_EDGE_ALPHA = 0.45

type CardMode = "none" | "feel" | "prompt" | "verdict"

interface CardIcons {
  replay: Texture | null
  personRemove: Texture | null
  personAdd: Texture | null
  visibility: Texture | null
}

interface CardTree {
  shell: PanelShell
  header: FlexBox
  number: TextCell
  round: TextCell
  startAgain: ButtonCell
  accentBar: RectCell
  meaning: TextCell
  prompt: TextCell
  verdict: TextCell
  detail: TextCell
  source: TextCell
  buttonRow: FlexBox
  fewer: ButtonCell
  more: ButtonCell
  testEye: ButtonCell
}

function copyColor(c: vec4 | null | undefined, fallback: vec4): vec4 {
  const s = c ? c : fallback
  return new vec4(s.x, s.y, s.z, s.w)
}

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

  // ─── Pushed state (stored at any time, rendered once built) ──────────────

  private ui: CardTree | null = null
  private visible = false
  private mode: CardMode = "none"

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

  private canFewer = false
  private canMore = true
  private canTestEye = false

  // ─── Animation state (one cancel handle per animated property) ───────────

  private numberColorCancel: CancelFunction | null = null
  private barColorCancel: CancelFunction | null = null
  private verdictColorCancel: CancelFunction | null = null
  private meaningFadeCancel: CancelFunction | null = null
  private pulseCancel: CancelFunction | null = null

  private meaningHoldEvent: DelayedCallbackEvent | null = null
  private meaningHoldArmed = false

  /** Accent bar colour channel (tweened by showLevel); alpha comes from barPulse. */
  private barColor: vec4 = withAlpha(TEXT_PRIMARY, ACCENT_BAR_ALPHA)
  /** 0..1 pulse lift on the accent bar alpha (0.85 -> 1). */
  private barPulse = 0
  /** Backing edge colour at the pulse peak. */
  private pulseEdgeTarget: vec4 = withAlpha(PLATE_EDGE, PLATE_EDGE.w)

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  onAwake(): void {
    const icons = this.loadIcons()

    this.meaningHoldEvent = this.createEvent("DelayedCallbackEvent")
    this.meaningHoldEvent.bind(() => this.onMeaningHoldElapsed())

    this.ui = this.build(icons)
    // Starts hidden; applyState renders whatever was pushed before the build and
    // then applies the requested visibility.
    this.ui.shell.host.enabled = false
    this.applyState()
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  /** Pose the card ahead of the eye, facing it. Never changes visibility. */
  public placeInFront(eye: vec3, forward: vec3): void {
    placeFacingEye(
      this.sceneObject,
      eye,
      forward,
      positiveOr(this.aheadCm, DEFAULT_AHEAD_CM),
      positiveOr(this.belowEyeCm, DEFAULT_BELOW_EYE_CM)
    )
  }

  /** Show or hide the whole panel (one host). */
  public setVisible(visible: boolean): void {
    this.visible = visible === true
    this.applyVisible()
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

  /** Which feel buttons are offered. Stored always; applied while feel mode is shown. */
  public setFeelButtons(canFewer: boolean, canMore: boolean, canTestEye: boolean): void {
    this.canFewer = canFewer === true
    this.canMore = canMore === true
    this.canTestEye = canTestEye === true
    if (!this.ui) return
    if (this.mode === "feel" || this.mode === "none") this.applyFeelButtons()
  }

  /** One slow pulse of the accent (number scale, bar alpha, backing edge). Feel mode only. */
  public pulseAccent(): void {
    if (!this.ui || this.mode !== "feel") return
    this.cancelPulse()
    this.pulseEdgeTarget = withAlpha(this.lastAccent, PULSE_EDGE_ALPHA)
    this.pulseCancel = tween01(
      positiveOr(this.pulseSec, DEFAULT_PULSE_SEC),
      (t: number) => this.applyPulse(Math.sin(Math.PI * t)),
      () => {
        this.pulseCancel = null
        this.applyPulse(0)
      },
      "linear"
    )
  }

  /** Eye-test prompt mode: round, prompt and source. */
  public showEyeTestPrompt(roundText: string, prompt: string, source: string): void {
    this.pushedRound = roundText ?? ""
    this.pushedPrompt = prompt ?? ""
    this.pushedSource = source ?? ""
    this.pushedHeadline = ""
    this.pushedDetail = ""
    this.mode = "prompt"
    this.visible = true
    if (!this.ui) return
    this.renderPrompt()
    this.applyVisible()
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

  // ─── Build ────────────────────────────────────────────────────────────────

  private loadIcons(): CardIcons {
    return {
      replay: this.loadIcon("replay", () => requireAsset("../Icons/replay.png") as Texture),
      personRemove: this.loadIcon("person_remove", () => requireAsset("../Icons/person_remove.png") as Texture),
      personAdd: this.loadIcon("person_add", () => requireAsset("../Icons/person_add.png") as Texture),
      visibility: this.loadIcon("visibility", () => requireAsset("../Icons/visibility.png") as Texture)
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

  private build(icons: CardIcons): CardTree {
    const shell = buildPanelShell(this.sceneObject, "LevelCardPanel", PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: COLUMN_GAP
    })
    const col = shell.content

    // 0 - header: number (feel) or round (eye test), Start again top-right always.
    const header = addFlexBox(col, "LevelHeaderRow", FlexDirection.Row, INNER_W, HEADER_FEEL_H, {
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Start,
      order: 0
    })
    const number = addTextCell(header.so, "LevelNumberText", {
      text: "",
      emCm: TYPE.densityNumberEmCm,
      color: this.lastAccent,
      widthCm: NUMBER_W,
      heightCm: NUMBER_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "shrink",
      weight: TYPE.boldWeight,
      order: 0
    })
    const round = addTextCell(header.so, "EyeTestRoundText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      color: TEXT_PRIMARY,
      widthCm: ROUND_W,
      heightCm: ROUND_H,
      hAlign: "left",
      vAlign: "center",
      weight: TYPE.boldWeight,
      order: 1
    })
    const startAgain = addButtonCell(header.so, "StartAgainButton", {
      label: "Start again",
      icon: icons.replay,
      widthCm: START_AGAIN_W,
      heightCm: START_AGAIN_H,
      style: "Secondary",
      labelEmCm: TYPE.labelMinEmCm,
      iconCm: START_AGAIN_ICON_CM,
      order: 9,
      onPress: () => this.onStartAgainEvent.invoke()
    })

    // 1 - accent bar (feel).
    const accentBar = addRectCell(col, "LevelAccentBar", INNER_W, ACCENT_BAR_H, this.barColor, {order: 1})

    // 2 - meaning line (feel), two lines, fades after the hold.
    const meaning = addTextCell(col, "LevelMeaningText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      color: TEXT_SECONDARY,
      widthCm: INNER_W,
      heightCm: MEANING_H,
      hAlign: "left",
      vAlign: "top",
      overflow: "wrap",
      order: 2
    })

    // 3 - eye-test prompt.
    const prompt = addTextCell(col, "EyeTestPromptText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      color: TEXT_PRIMARY,
      widthCm: INNER_W,
      heightCm: PROMPT_H,
      hAlign: "left",
      vAlign: "top",
      overflow: "wrap",
      weight: TYPE.boldWeight,
      order: 3
    })

    // 4 - eye-test verdict headline (text == pushed headline exactly).
    const verdict = addTextCell(col, "EyeTestVerdictText", {
      text: "",
      emCm: TYPE.headlineEmCm,
      color: this.verdictAccent,
      widthCm: INNER_W,
      heightCm: VERDICT_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "shrink",
      weight: TYPE.boldWeight,
      order: 4
    })

    // 5 - eye-test verdict detail.
    const detail = addTextCell(col, "EyeTestDetailText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      color: TEXT_PRIMARY,
      widthCm: INNER_W,
      heightCm: DETAIL_H,
      hAlign: "left",
      vAlign: "top",
      overflow: "wrap",
      order: 5
    })

    // 6 - source (every mode), grows into the spare height.
    const source = addTextCell(col, "LevelSourceText", {
      text: "",
      emCm: TYPE.sourceEmCm,
      color: TEXT_SECONDARY,
      widthCm: INNER_W,
      heightCm: SOURCE_H,
      hAlign: "left",
      vAlign: "top",
      overflow: "wrap",
      grow: 1,
      order: 6
    })

    // 7 - feel buttons.
    const buttonRow = addFlexBox(col, "LevelButtonRow", FlexDirection.Row, INNER_W, BUTTON_ROW_H, {
      justify: FlexJustify.Center,
      gap: BUTTON_ROW_GAP,
      align: FlexAlign.Center,
      order: 7
    })
    const fewer = addButtonCell(buttonRow.so, "FewerButton", {
      label: "Fewer",
      icon: icons.personRemove,
      widthCm: FEWER_W,
      heightCm: BUTTON_ROW_H,
      style: "Secondary",
      labelEmCm: TYPE.labelEmCm,
      iconCm: ROW_ICON_CM,
      order: 0,
      onPress: () => this.onFewerEvent.invoke()
    })
    const more = addButtonCell(buttonRow.so, "MorePeopleButton", {
      label: "More people",
      icon: icons.personAdd,
      widthCm: WIDE_BUTTON_W,
      heightCm: BUTTON_ROW_H,
      style: "Primary",
      labelEmCm: TYPE.labelEmCm,
      iconCm: ROW_ICON_CM,
      order: 1,
      onPress: () => this.onMorePeopleEvent.invoke()
    })
    const testEye = addButtonCell(buttonRow.so, "TestMyEyeButton", {
      label: "Test my eye",
      icon: icons.visibility,
      widthCm: WIDE_BUTTON_W,
      heightCm: BUTTON_ROW_H,
      style: "Primary",
      labelEmCm: TYPE.labelEmCm,
      iconCm: ROW_ICON_CM,
      order: 2,
      onPress: () => this.onTestMyEyeEvent.invoke()
    })

    return {
      shell,
      header,
      number,
      round,
      startAgain,
      accentBar,
      meaning,
      prompt,
      verdict,
      detail,
      source,
      buttonRow,
      fewer,
      more,
      testEye
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  /** Re-render the stored state after the build (no tweens), then apply visibility. */
  private applyState(): void {
    if (!this.ui) return
    if (this.mode === "prompt") {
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
    this.ui.shell.host.enabled = this.visible
  }

  private renderFeel(animated: boolean, startMeaningHold: boolean): void {
    const ui = this.ui
    if (!ui) return
    // A pulse belongs to the level it was started for; a new level starts from rest.
    this.cancelPulse()
    this.cancelMeaningFade()

    this.setHeaderHeight(HEADER_FEEL_H)
    setItemShown(ui.round.item, false)
    setItemShown(ui.number.item, true)
    setItemShown(ui.startAgain.item, true)

    ui.number.text.text = this.pushedNumber
    const sec = animated ? this.colorSec() : 0
    this.tweenNumberColor(this.lastAccent, sec)
    this.tweenBarColor(withAlpha(this.lastAccent, ACCENT_BAR_ALPHA), sec)
    setItemShown(ui.accentBar.item, true)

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

    if (startMeaningHold) this.restartMeaningHold()
  }

  private renderPrompt(): void {
    const ui = this.ui
    if (!ui) return
    this.cancelPulse()
    this.cancelMeaningFade()

    this.setHeaderHeight(HEADER_EYE_H)
    setItemShown(ui.number.item, false)
    ui.round.text.text = this.pushedRound
    setItemShown(ui.round.item, true)
    setItemShown(ui.startAgain.item, true)

    setItemShown(ui.accentBar.item, false)
    setItemShown(ui.meaning.item, false)
    setItemShown(ui.buttonRow.item, false)

    if (this.verdictColorCancel) {
      this.verdictColorCancel()
      this.verdictColorCancel = null
    }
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
    if (!ui) return
    this.cancelPulse()
    this.cancelMeaningFade()

    this.setHeaderHeight(HEADER_EYE_H)
    setItemShown(ui.number.item, false)
    ui.round.text.text = this.pushedRound
    setItemShown(ui.round.item, true)
    setItemShown(ui.startAgain.item, true)

    setItemShown(ui.accentBar.item, false)
    setItemShown(ui.meaning.item, false)
    setItemShown(ui.buttonRow.item, false)
    setItemShown(ui.prompt.item, false)

    ui.verdict.text.text = this.pushedHeadline
    this.tweenVerdictColor(this.verdictAccent, animated ? this.colorSec() : 0)
    setItemShown(ui.verdict.item, true)

    ui.detail.text.text = this.pushedDetail
    setItemShown(ui.detail.item, true)

    ui.source.text.text = this.pushedSource
    setItemShown(ui.source.item, true)
  }

  private applyFeelButtons(): void {
    const ui = this.ui
    if (!ui) return
    setItemShown(ui.fewer.item, this.canFewer)
    setItemShown(ui.more.item, this.canMore)
    setItemShown(ui.testEye.item, !this.canMore && this.canTestEye)
  }

  private setHeaderHeight(heightCm: number): void {
    const ui = this.ui
    if (!ui) return
    ui.header.item.overrideHeight = heightCm
    ui.header.layout.height = heightCm
  }

  private colorSec(): number {
    return positiveOr(this.colorTransitionMs, DEFAULT_COLOR_TRANSITION_MS) / 1000
  }

  // ─── Colour tweens (finish exactly on the target) ─────────────────────────

  private tweenNumberColor(target: vec4, sec: number): void {
    const ui = this.ui
    if (!ui) return
    if (this.numberColorCancel) {
      this.numberColorCancel()
      this.numberColorCancel = null
    }
    const text = ui.number.text
    if (sec <= 0) {
      setTextColor(text, target)
      return
    }
    const from = copyColor(text.textFill.color, target)
    this.numberColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => setTextColor(text, c),
      () => {
        this.numberColorCancel = null
        setTextColor(text, target)
      }
    )
  }

  private tweenBarColor(target: vec4, sec: number): void {
    if (!this.ui) return
    if (this.barColorCancel) {
      this.barColorCancel()
      this.barColorCancel = null
    }
    if (sec <= 0) {
      this.barColor = copyColor(target, target)
      this.applyBar()
      return
    }
    const from = copyColor(this.barColor, target)
    this.barColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => {
        this.barColor = c
        this.applyBar()
      },
      () => {
        this.barColorCancel = null
        this.barColor = copyColor(target, target)
        this.applyBar()
      }
    )
  }

  private tweenVerdictColor(target: vec4, sec: number): void {
    const ui = this.ui
    if (!ui) return
    if (this.verdictColorCancel) {
      this.verdictColorCancel()
      this.verdictColorCancel = null
    }
    const text = ui.verdict.text
    if (sec <= 0) {
      setTextColor(text, target)
      return
    }
    const from = copyColor(text.textFill.color, target)
    this.verdictColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => setTextColor(text, c),
      () => {
        this.verdictColorCancel = null
        setTextColor(text, target)
      }
    )
  }

  /** Accent bar = tweened colour channel + pulse-lifted alpha (0.85 at rest). */
  private applyBar(): void {
    const ui = this.ui
    if (!ui) return
    const alpha = ACCENT_BAR_ALPHA + (1 - ACCENT_BAR_ALPHA) * this.barPulse
    ui.accentBar.rect.backgroundColor = withAlpha(this.barColor, alpha)
  }

  // ─── Pulse ────────────────────────────────────────────────────────────────

  /** s in 0..1 (0 = exact resting values). */
  private applyPulse(s: number): void {
    const ui = this.ui
    if (!ui) return
    const k = s > 0 ? 1 + PULSE_SCALE_GAIN * s : 1
    ui.number.so.getTransform().setLocalScale(new vec3(k, k, k))
    this.barPulse = s > 0 ? s : 0
    this.applyBar()
    ui.shell.backing.borderColor =
      s > 0 ? lerpColor(PLATE_EDGE, this.pulseEdgeTarget, s) : withAlpha(PLATE_EDGE, PLATE_EDGE.w)
  }

  /** Stop a running pulse and restore the exact resting values. */
  private cancelPulse(): void {
    if (this.pulseCancel) {
      this.pulseCancel()
      this.pulseCancel = null
    }
    this.applyPulse(0)
  }

  // ─── Meaning line hold + fade (owned by this module) ──────────────────────

  private restartMeaningHold(): void {
    const ui = this.ui
    if (!ui || !this.meaningHoldEvent) return
    this.cancelMeaningFade()
    setTextColor(ui.meaning.text, TEXT_SECONDARY)
    this.meaningHoldArmed = true
    this.meaningHoldEvent.reset(positiveOr(this.meaningHoldSec, DEFAULT_MEANING_HOLD_SEC))
  }

  /** Disarm the pending hold and stop a running fade (text string is kept). */
  private cancelMeaningFade(): void {
    this.meaningHoldArmed = false
    if (this.meaningFadeCancel) {
      this.meaningFadeCancel()
      this.meaningFadeCancel = null
    }
  }

  private onMeaningHoldElapsed(): void {
    const ui = this.ui
    if (!ui || !this.meaningHoldArmed || this.mode !== "feel") return
    this.meaningHoldArmed = false
    if (this.meaningFadeCancel) {
      this.meaningFadeCancel()
      this.meaningFadeCancel = null
    }
    const text = ui.meaning.text
    this.meaningFadeCancel = tween01(
      positiveOr(this.meaningFadeSec, DEFAULT_MEANING_FADE_SEC),
      (t: number) => setTextColor(text, withAlpha(TEXT_SECONDARY, 1 - t)),
      () => {
        this.meaningFadeCancel = null
        setTextColor(text, withAlpha(TEXT_SECONDARY, 0))
      }
    )
  }
}
