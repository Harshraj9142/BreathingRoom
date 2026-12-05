// BreathingRoomEyeTestAnswersUI.ts - the eye-test answer strip (Safe / Rising / Danger, then Next).
//
// Passive view: it shows the three answer buttons, locks them on the user's pick, and swaps to a
// single Next button when the caller says so. It reports intent through onAnswer / onNext. The
// caller (BreathingRoomMain) owns rounds, correctness, feedback and timing.
//
// Tree (built in onAwake under the scene-authored root "EyeTestAnswers"):
//   EyeTestAnswersPanel            host: Canvas + faint backing + content layer (toggle this one)
//     EyeTestAnswersPanelBacking
//     EyeTestAnswersPanelContent   +Z, Column (padding 0.8 / 0.6)
//       AnswerRow                  Row 36.4 x 8.8, centred, gap 1.5
//         SafeCell                 Column 11 x 8.8: SafeButton (11 x 6.6) + SafeRangeText (11 x 1.7)
//         RisingCell               Column 11 x 8.8: RisingButton + RisingRangeText
//         DangerCell               Column 11 x 8.8: DangerButton + DangerRangeText
//         NextButton               16 x 6.6, Primary, hidden except after showNext()

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {
  addButtonCell,
  addFlexBox,
  addTextCell,
  buildPanelShell,
  Button,
  FlexAlign,
  FlexDirection,
  FlexItem,
  FlexJustify,
  IconLayout,
  placeFacingEye,
  POP_FROM,
  POP_SEC,
  popIn,
  positiveOr,
  setItemShown,
  TEXT_SECONDARY,
  TYPE
} from "./UIKitHelpers"
import type {PanelShell} from "./UIKitHelpers"

/** One of the three density bands the user can pick. */
export type EyeTestAnswer = "Safe" | "Rising" | "Danger"

const DEFAULT_AHEAD_CM = 80
const DEFAULT_BELOW_EYE_CM = 25

// Panel geometry (cm). The view is only ~38.5 cm wide at 80 cm, so the panel is 38 x 10.
const PANEL_W = 38
const PANEL_H = 10
const PAD_X = 0.8
const PAD_Y = 0.6
const INNER_W = PANEL_W - 2 * PAD_X // 36.4
const INNER_H = PANEL_H - 2 * PAD_Y // 8.8

// Row: 3 x 11 + 2 x 1.5 = 36 <= 36.4.
const ROW_GAP = 1.5
const CELL_W = 11
const CELL_H = INNER_H // 8.8
const CELL_GAP = 0.3
// Cell: 6.6 + 0.3 + 1.7 = 8.6 <= 8.8.
const ANSWER_BUTTON_H = 6.6
const RANGE_TEXT_H = 1.7
const ANSWER_LABEL_EM_CM = 2.2
const ANSWER_ICON_CM = 1.8

const NEXT_BUTTON_W = 16
const NEXT_BUTTON_H = 6.6
const NEXT_LABEL_EM_CM = 2.4
const NEXT_ICON_CM = 2.4
const NEXT_ORDER = 3

interface AnswerSpec {
  answer: EyeTestAnswer
  cellName: string
  buttonName: string
  rangeName: string
  rangeText: string
}

const ANSWER_SPECS: AnswerSpec[] = [
  {answer: "Safe", cellName: "SafeCell", buttonName: "SafeButton", rangeName: "SafeRangeText", rangeText: "up to 2"},
  {
    answer: "Rising",
    cellName: "RisingCell",
    buttonName: "RisingButton",
    rangeName: "RisingRangeText",
    rangeText: "3 to 4"
  },
  {
    answer: "Danger",
    cellName: "DangerCell",
    buttonName: "DangerButton",
    rangeName: "DangerRangeText",
    rangeText: "5 or more"
  }
]

interface AnswerCell {
  answer: EyeTestAnswer
  cellItem: FlexItem
  button: Button
}

/** What the strip shows: the three answer cells, or the single Next button. */
type StripMode = "answers" | "next"

@component
export class BreathingRoomEyeTestAnswersUI extends BaseScriptComponent {
  @input
  @hint("Distance ahead of the eye, cm (unset or 0 = 80)")
  aheadCm: number = DEFAULT_AHEAD_CM

  @input
  @hint("Distance below the eye, cm (unset or 0 = 25)")
  belowEyeCm: number = DEFAULT_BELOW_EYE_CM

  private readonly onAnswerEvent = new Event<{answer: EyeTestAnswer}>()
  /** Fires once per round, when the user pinches one of the three answers. */
  public readonly onAnswer: PublicApi<{answer: "Safe" | "Rising" | "Danger"}> = this.onAnswerEvent.publicApi()

  private readonly onNextEvent = new Event<void>()
  /** Fires when the user pinches Next (only after showNext()). */
  public readonly onNext: PublicApi<void> = this.onNextEvent.publicApi()

  // Built tree (null until onAwake).
  private shell: PanelShell | null = null
  private cells: AnswerCell[] = []
  private nextButton: Button | null = null
  private nextItem: FlexItem | null = null
  private built = false

  // Requested state, buffered so any public call is safe before onAwake.
  private visible = false
  private mode: StripMode = "answers"
  private locked = false
  private picked: EyeTestAnswer | null = null
  private nextArmed = false

  onAwake(): void {
    this.build()
    this.built = true
    this.applyState()
  }

  // ─── Public API ──────────────────────────────────────────────────────────

  /** Pose the panel ahead of and below the eye, facing it. Never changes visibility. */
  placeInFront(eye: vec3, forward: vec3): void {
    placeFacingEye(
      this.sceneObject,
      eye,
      forward,
      positiveOr(this.aheadCm, DEFAULT_AHEAD_CM),
      positiveOr(this.belowEyeCm, DEFAULT_BELOW_EYE_CM)
    )
  }

  /** Show or hide the whole panel (backing and content). */
  setVisible(visible: boolean): void {
    this.visible = visible
    this.applyVisible()
  }

  /** New round: the three answers, unlocked and unselected; Next hidden. Shows the panel. */
  showAnswers(): void {
    this.mode = "answers"
    this.locked = false
    this.picked = null
    this.nextArmed = false
    this.visible = true
    this.applyState()
  }

  /** Lock the answers on `picked`: it keeps the selected look, the other two dim. Idempotent. */
  lockAnswers(picked: "Safe" | "Rising" | "Danger"): void {
    this.locked = true
    this.picked = picked
    if (this.built && this.mode === "answers") this.applyAnswerButtons()
  }

  /** Swap the answers for the single Next button and arm it. Shows the panel. */
  showNext(): void {
    this.mode = "next"
    this.nextArmed = true
    this.visible = true
    this.applyState()
  }

  // ─── Build ───────────────────────────────────────────────────────────────

  private build(): void {
    const icons = this.loadIcons()

    const shell = buildPanelShell(this.sceneObject, "EyeTestAnswersPanel", PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: 0
    })
    this.shell = shell

    const row = addFlexBox(shell.content, "AnswerRow", FlexDirection.Row, INNER_W, INNER_H, {
      gap: ROW_GAP,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      order: 0
    })

    for (let i = 0; i < ANSWER_SPECS.length; i++) {
      const spec = ANSWER_SPECS[i]
      const answer = spec.answer
      const cell = addFlexBox(row.so, spec.cellName, FlexDirection.Column, CELL_W, CELL_H, {
        gap: CELL_GAP,
        justify: FlexJustify.Start,
        align: FlexAlign.Center,
        order: i
      })
      const buttonCell = addButtonCell(cell.so, spec.buttonName, {
        label: answer,
        icon: icons[answer],
        widthCm: CELL_W,
        heightCm: ANSWER_BUTTON_H,
        style: "Secondary",
        iconLayout: IconLayout.Top,
        iconCm: ANSWER_ICON_CM,
        labelEmCm: ANSWER_LABEL_EM_CM,
        toggleable: true,
        order: 0,
        onPress: () => this.onAnswerPressed(answer)
      })
      addTextCell(cell.so, spec.rangeName, {
        text: spec.rangeText,
        emCm: TYPE.sourceEmCm,
        color: TEXT_SECONDARY,
        widthCm: CELL_W,
        heightCm: RANGE_TEXT_H,
        hAlign: "center",
        vAlign: "center",
        overflow: "shrink",
        order: 1
      })
      this.cells.push({answer: answer, cellItem: cell.item, button: buttonCell.button})
    }

    const next = addButtonCell(row.so, "NextButton", {
      label: "Next",
      icon: icons.Next,
      widthCm: NEXT_BUTTON_W,
      heightCm: NEXT_BUTTON_H,
      style: "Primary",
      iconLayout: IconLayout.Left,
      iconCm: NEXT_ICON_CM,
      labelEmCm: NEXT_LABEL_EM_CM,
      order: NEXT_ORDER,
      onPress: () => this.onNextPressed()
    })
    this.nextButton = next.button
    this.nextItem = next.item
    // Next only appears after showNext(). (No refreshChildren(): the layouts own their item
    // lists explicitly, and a rescan would re-add hidden items.)
    setItemShown(this.nextItem, false)

    // Starts hidden; applyState() then applies whatever was requested.
    shell.host.enabled = false
  }

  /** Icon textures from the exact icon-selector paths. A miss falls back to label only. */
  private loadIcons(): {Safe: Texture | null; Rising: Texture | null; Danger: Texture | null; Next: Texture | null} {
    const missing: string[] = []
    const load = (name: string, loader: () => Texture): Texture | null => {
      try {
        const tex = loader()
        if (tex) return tex
      } catch (e) {
        // fall through to the label-only fallback
      }
      missing.push(name)
      return null
    }
    const icons = {
      Safe: load("check_circle", () => requireAsset("../Icons/check_circle.png") as Texture),
      Rising: load("warning", () => requireAsset("../Icons/warning.png") as Texture),
      Danger: load("error", () => requireAsset("../Icons/error.png") as Texture),
      Next: load("arrow_forward", () => requireAsset("../Icons/arrow_forward.png") as Texture)
    }
    if (missing.length > 0) {
      print("BreathingRoomEyeTestAnswersUI: icon(s) not found, using label only: " + missing.join(", "))
    }
    return icons
  }

  // ─── Input ───────────────────────────────────────────────────────────────

  private onAnswerPressed(answer: EyeTestAnswer): void {
    if (this.locked || this.mode !== "answers") return
    // Lock first so a second pinch in the same round is ignored, then report once.
    this.lockAnswers(answer)
    this.onAnswerEvent.invoke({answer: answer})
  }

  private onNextPressed(): void {
    if (!this.nextArmed) return
    this.nextArmed = false
    this.onNextEvent.invoke()
  }

  // ─── Apply ───────────────────────────────────────────────────────────────

  private applyState(): void {
    if (!this.built) return
    const showAnswers = this.mode === "answers"
    // Show before touching button state, so each Element is enabled when its state changes.
    for (const cell of this.cells) setItemShown(cell.cellItem, showAnswers)
    setItemShown(this.nextItem, !showAnswers)
    if (showAnswers) {
      this.applyAnswerButtons()
    } else if (this.nextButton) {
      this.nextButton.inactive = false
      this.nextButton.inputPaused = false
    }
    this.applyVisible()
  }

  /**
   * Answer button looks from (locked, picked). Order matters: a toggle is changed only while the
   * button is active, so the theme repaints it; inactive is set last when dimming.
   */
  private applyAnswerButtons(): void {
    for (const cell of this.cells) {
      const b = cell.button
      if (!this.locked || this.picked === null) {
        b.inactive = false
        b.inputPaused = false
        b.isOn = false
      } else if (cell.answer === this.picked) {
        b.inactive = false
        b.isOn = true // selected look
        b.inputPaused = true // keeps the look, ignores input (no un-toggle on a second pinch)
      } else {
        b.isOn = false
        b.inactive = true // dimmed, no input
        b.inputPaused = false
      }
    }
  }

  private applyVisible(): void {
    if (!this.built || !this.shell) return
    const turningOn = this.visible && !this.shell.host.enabled
    this.shell.host.enabled = this.visible
    if (turningOn) popIn(this.shell.host, POP_SEC, POP_FROM)
  }
}
