// BreathingRoomSummaryCardUI.ts - the end-of-eye-test summary card (passive view).
//
// Renders the score, a review chip per round ("6 / m²" over "right" / "missed"), the
// best-score line, one tip, the crowd-safety rule and its source exactly as pushed by
// BreathingRoomMain, and reports one intent: Start again. It holds no domain state and
// invents no strings beyond its button label. Same pose and width as the level card,
// 8 cm taller; Main never shows the two together.
//
// Built entirely in onAwake under the scene-authored "SummaryCard" root with the
// project-local UIKitHelpers (UIKit 4.0.0, InteractionKit 4.0.0, theme System3).
//
// SceneObjects LEAF can use (by name):
//   SummaryCardPanel          the one host that setVisible toggles
//   SummaryScoreText          Component.Text, e.g. "4 of 5 right"
//   SummaryRound1..6          Component.Text, "6 / m²\nright" (unused rounds hidden)
//   SummaryBestText           Component.Text, "Best so far: 4 of 5" / "New best: 4 of 5"
//   SummaryTipText            Component.Text
//   SummaryRuleText           Component.Text (compared exactly)
//   SummarySourceText         Component.Text
//   SummaryStartAgainButton   UIKit Button + Interactable, fires onStartAgain

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import type {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import type {CancelFunction, TextCell} from "./UIKitHelpers"
import {
  addButtonCell,
  addFlexBox,
  addTextCell,
  buildPanelShell,
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
  hexColor,
  POP_FROM,
  POP_SEC,
  popIn,
  tween01,
  setItemShown,
  setTextColor,
  IconLayout,
  placeFacingEye,
  positiveOr,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  TYPE
} from "./UIKitHelpers"

const DEFAULT_AHEAD_CM = 100
const DEFAULT_BELOW_EYE_CM = 20

// Panel geometry in cm. Column height check (score, review, best, tip, rule, source, button):
// 1.2 + 6 + 0.6 + 4.4 + 0.6 + 1.8 + 0.6 + 5.8 + 0.6 + 5.8 + 0.6 + 1.8 + 0.6 + 6.5 + 1.2 = 38.7 <= 39.
const PANEL_W = 40
const PANEL_H = 39
const PAD_X = 1.6
const PAD_Y = 1.2
const GAP = 0.6
const INNER_W = PANEL_W - 2 * PAD_X // 36.8

const SCORE_EM = 5.0
const SCORE_H = 6.0 // one line: 5.0 em * 1.2
const TWO_LINE_H = 5.8 // two lines: 2 * 2.4 em * 1.2 = 5.76
const SOURCE_H = 1.8 // one line: 1.4 em * 1.2 = 1.68
const MAX_CHIPS = 6 // clampRoundCount allows 3..6 rounds
const CHIP_EM = 1.8
const CHIP_H = 4.4 // two lines: 2 * 1.8 em * 1.2 = 4.32
const CHIP_W = 5.6
/** Review chips pop in one by one after the card: delay, each chip's pop, and the stagger. */
const CHIP_POP_DELAY_SEC = 0.2
const CHIP_POP_SEC = 0.28
const CHIP_STAGGER_SEC = 0.12
/** Gap between chips: wide for up to 5 rounds (5 * 5.6 + 4 * 1.6 = 34.4), tight for 6 (36.6). */
const CHIP_GAP_WIDE = 1.6
const CHIP_GAP_TIGHT = 0.6
/** A missed round reads warm, never in the danger tone (that colour means 5-6 per m²). */
const MISSED_COLOR = hexColor("#FFB4A8")
const BUTTON_W = 20
const BUTTON_H = 6.5
const BUTTON_ICON_CM = 2.4
const START_AGAIN_LABEL = "Start again"

/**
 * The tip and the rule are one line too long for the card at body size, and wrapping left
 * one word alone on the second line ("metre.", "coming in."). Break them on purpose instead:
 * after a colon when there is one ("Above 4 per m²:" / "stop people coming in."), otherwise
 * at the space nearest the middle. Short text stays on one line.
 */
const ONE_LINE_MAX_CHARS = 28

export function twoLines(text: string): string {
  const t = text.trim()
  if (t.length <= ONE_LINE_MAX_CHARS || t.indexOf("\n") >= 0) return t
  const colon = t.indexOf(": ")
  if (colon > 0 && colon < t.length - 2) return t.slice(0, colon + 1) + "\n" + t.slice(colon + 2)
  const mid = t.length / 2
  let best = -1
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== " ") continue
    if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i
  }
  return best < 0 ? t : t.slice(0, best) + "\n" + t.slice(best + 1)
}

/** One review chip: the round's density over "right" / "missed". */
export interface ReviewChip {
  top: string
  bottom: string
  missed: boolean
}

interface SummaryContent {
  score: string
  review: ReviewChip[]
  best: string
  tip: string
  rule: string
  source: string
}

@component
export class BreathingRoomSummaryCardUI extends BaseScriptComponent {
  @input
  aheadCm: number = 100

  @input
  belowEyeCm: number = 20

  private readonly startAgainEvent = new Event<void>()
  /** Fired when the user presses "Start again". No argument. */
  public readonly onStartAgain: PublicApi<void> = this.startAgainEvent.publicApi()

  // Built tree (null until onAwake has run).
  private host: SceneObject | null = null
  private scoreText: Text | null = null
  private chips: TextCell[] = []
  private chipRow: FlexLayout | null = null
  private bestText: Text | null = null
  private tipText: Text | null = null
  private ruleText: Text | null = null
  private sourceText: Text | null = null

  // Requested state, buffered so any public call is safe before the build.
  private visible: boolean = false
  private popCancel: CancelFunction | null = null
  private chipCancel: CancelFunction | null = null
  private content: SummaryContent | null = null

  onAwake(): void {
    this.build()
    this.applyState()
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  /** Pose the card ahead of and below the eye, facing it. Never changes visibility. */
  placeInFront(eye: vec3, forward: vec3): void {
    placeFacingEye(
      this.sceneObject,
      eye,
      forward,
      positiveOr(this.aheadCm, DEFAULT_AHEAD_CM),
      positiveOr(this.belowEyeCm, DEFAULT_BELOW_EYE_CM)
    )
  }

  /** Show or hide the whole card (backing + content) by toggling its one host. */
  setVisible(visible: boolean): void {
    this.visible = visible
    this.applyVisible()
  }

  /** Set the texts and review chips exactly as given and make the card visible. */
  showSummary(scoreText: string, review: ReviewChip[], best: string, tip: string, rule: string, source: string): void {
    this.content = {score: scoreText, review: (review ?? []).slice(0, MAX_CHIPS), best: best, tip: tip, rule: rule, source: source}
    this.visible = true
    this.applyState()
  }

  // ─── Build ────────────────────────────────────────────────────────────────

  private build(): void {
    if (this.host) return

    const replayIcon = this.loadReplayIcon()

    const shell = buildPanelShell(this.sceneObject, "SummaryCardPanel", PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: GAP
    })
    const column = shell.content

    this.scoreText = addTextCell(column, "SummaryScoreText", {
      text: "",
      emCm: SCORE_EM,
      weight: TYPE.boldWeight,
      color: TEXT_PRIMARY,
      widthCm: INNER_W,
      heightCm: SCORE_H,
      hAlign: "center",
      vAlign: "center",
      overflow: "shrink",
      order: 0
    }).text

    // One chip per round, centred; rounds beyond the test's count stay hidden.
    const row = addFlexBox(column, "SummaryRoundsRow", FlexDirection.Row, INNER_W, CHIP_H, {
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: CHIP_GAP_WIDE,
      order: 1
    })
    this.chipRow = row.layout
    this.chips = []
    for (let i = 0; i < MAX_CHIPS; i++) {
      this.chips.push(
        addTextCell(row.so, "SummaryRound" + (i + 1), {
          text: "",
          emCm: CHIP_EM,
          color: TEXT_PRIMARY,
          widthCm: CHIP_W,
          heightCm: CHIP_H,
          hAlign: "center",
          vAlign: "center",
          overflow: "shrink",
          order: i
        })
      )
    }

    this.bestText = addTextCell(column, "SummaryBestText", {
      text: "",
      emCm: TYPE.sourceEmCm,
      color: TEXT_SECONDARY,
      widthCm: INNER_W,
      heightCm: SOURCE_H,
      hAlign: "center",
      vAlign: "center",
      overflow: "shrink",
      order: 2
    }).text

    this.tipText = addTextCell(column, "SummaryTipText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      color: TEXT_PRIMARY,
      widthCm: INNER_W,
      heightCm: TWO_LINE_H,
      hAlign: "center",
      vAlign: "top",
      overflow: "wrap",
      order: 3
    }).text

    this.ruleText = addTextCell(column, "SummaryRuleText", {
      text: "",
      emCm: TYPE.bodyEmCm,
      weight: TYPE.boldWeight,
      color: TEXT_PRIMARY,
      widthCm: INNER_W,
      heightCm: TWO_LINE_H,
      hAlign: "center",
      vAlign: "top",
      overflow: "wrap",
      order: 4
    }).text

    this.sourceText = addTextCell(column, "SummarySourceText", {
      text: "",
      emCm: TYPE.sourceEmCm,
      color: TEXT_SECONDARY,
      widthCm: INNER_W,
      heightCm: SOURCE_H,
      hAlign: "center",
      vAlign: "top",
      overflow: "wrap",
      order: 5,
      grow: 1
    }).text

    // Primary action on the lower edge, centred on the column's cross axis.
    addButtonCell(column, "SummaryStartAgainButton", {
      label: START_AGAIN_LABEL,
      icon: replayIcon,
      widthCm: BUTTON_W,
      heightCm: BUTTON_H,
      style: "Primary",
      labelEmCm: TYPE.labelEmCm,
      iconCm: BUTTON_ICON_CM,
      iconLayout: IconLayout.Left,
      order: 6,
      alignSelf: FlexAlignSelf.Center,
      onPress: () => this.startAgainEvent.invoke()
    })

    this.host = shell.host
    // Starts hidden; applyState() then applies any visibility requested before the build.
    this.host.enabled = false
  }

  /** The replay icon from the icon-selector path, or null (label-only button). */
  private loadReplayIcon(): Texture | null {
    let icon: Texture | null = null
    try {
      icon = requireAsset("../Icons/replay.png") as Texture
    } catch (e) {
      icon = null
    }
    if (!icon) {
      print("BreathingRoomSummaryCardUI: replay icon did not load; Start again shows its label only")
    }
    return icon
  }

  // ─── State application ────────────────────────────────────────────────────

  private applyState(): void {
    if (!this.host) return
    const c = this.content
    if (c) {
      if (this.scoreText) this.scoreText.text = c.score ?? ""
      if (this.chipRow) this.chipRow.columnGap = c.review.length > 5 ? CHIP_GAP_TIGHT : CHIP_GAP_WIDE
      for (let i = 0; i < this.chips.length; i++) {
        const chip = this.chips[i]
        const r = i < c.review.length ? c.review[i] : null
        setItemShown(chip.item, r !== null)
        if (!r) continue
        chip.text.text = r.top + "\n" + r.bottom
        setTextColor(chip.text, r.missed ? MISSED_COLOR : TEXT_PRIMARY)
      }
      if (this.bestText) this.bestText.text = c.best ?? ""
      if (this.tipText) this.tipText.text = twoLines(c.tip ?? "")
      if (this.ruleText) this.ruleText.text = twoLines(c.rule ?? "")
      if (this.sourceText) this.sourceText.text = c.source ?? ""
    }
    this.applyVisible()
  }

  private applyVisible(): void {
    if (!this.host) return
    const turningOn = this.visible && !this.host.enabled
    this.host.enabled = this.visible
    if (!turningOn) return
    if (this.popCancel) this.popCancel()
    this.popCancel = popIn(this.host, POP_SEC, POP_FROM)
    this.popChips(this.content ? this.content.review.length : 0)
  }

  // The review chips pop in one after another, left to right (scale only: their text and
  // visibility are final at once).
  private popChips(n: number): void {
    if (this.chipCancel) this.chipCancel()
    this.chipCancel = null
    const count = Math.min(n, this.chips.length)
    if (count <= 0) return
    const total = CHIP_POP_DELAY_SEC + CHIP_POP_SEC + (count - 1) * CHIP_STAGGER_SEC
    const set = (now: number) => {
      for (let i = 0; i < count; i++) {
        const u = Math.min(1, Math.max(0, (now - CHIP_POP_DELAY_SEC - i * CHIP_STAGGER_SEC) / CHIP_POP_SEC))
        const e = 1 - (1 - u) * (1 - u) * (1 - u)
        const k = 0.3 + 0.7 * e
        this.chips[i].so.getTransform().setLocalScale(new vec3(k, k, k))
      }
    }
    set(0)
    this.chipCancel = tween01(
      total,
      (t) => set(t * total),
      () => {
        this.chipCancel = null
        set(total + 1)
      },
      "linear"
    )
  }
}
