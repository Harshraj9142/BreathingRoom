// BreathingRoomSummaryCardUI.ts - the end-of-eye-test summary card (passive view).
//
// Renders the score, a review chip per round ("6 / m²" over "right" / "missed"), the
// best-score badge, one tip, the crowd-safety rule and its source exactly as pushed by
// BreathingRoomMain, and reports one intent: Start again. It holds no domain state and
// invents no strings beyond its button label. Same pose as the level card, a little taller;
// Main never shows the two together.
//
// v2 look: glass panel with a mint edge; trophy + score in Cal Sans; a "best" pill (gold
// when it is a new best); one capsule chip per round (mint edge = right, warm = missed);
// the tip with an eye icon; the rule in a box with a rose edge and a warning icon; the
// source with a book icon; a Prism Start again.
//
// Built entirely in onAwake under the scene-authored "SummaryCard" root with the
// project-local UIKitHelpers (UIKit 4.0.0, InteractionKit 4.0.0, theme System3).
//
// SceneObjects LEAF can use (by name):
//   SummaryCardPanel          the one host that setVisible toggles
//   SummaryScoreText          Component.Text, e.g. "4 of 5 right"
//   SummaryRound1..6          Component.Text, "6 / m²\nright" (inside SummaryChip1..6; unused hidden)
//   SummaryBestText           Component.Text, "Best so far: 4 of 5" / "New best: 4 of 5"
//   SummaryTipText            Component.Text
//   SummaryRuleText           Component.Text (compared exactly, line breaks aside)
//   SummarySourceText         Component.Text
//   SummaryStartAgainButton   UIKit Button + Interactable, fires onStartAgain

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import type {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import type {CancelFunction, IconCell, RectCell, TextCell} from "./UIKitHelpers"
import {
  addButtonCell,
  addFlexBox,
  addIconCell,
  addRectCell,
  addTextCell,
  buildPanelShell,
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
  hexColor,
  IconLayout,
  loadIcon,
  placeFacingEye,
  POP_FROM,
  POP_SEC,
  popIn,
  positiveOr,
  setItemShown,
  setTextColor,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  tween01,
  TYPE,
  withAlpha
} from "./UIKitHelpers"

const DEFAULT_AHEAD_CM = 100
const DEFAULT_BELOW_EYE_CM = 20

// Panel geometry in cm. Column height check (score row, best, chips, tip, rule box, source, button):
// 1.5 + 6.4 + 0.6 + 3.0 + 0.6 + 5.0 + 0.6 + 2.6 + 0.6 + 6.4 + 0.6 + 1.9 + 0.6 + 6.2 + 1.5 = 38.1 <= 39.
const PANEL_W = 42
const PANEL_H = 39
const PAD_X = 2.0
const PAD_Y = 1.5
const GAP = 0.6
const INNER_W = PANEL_W - 2 * PAD_X // 38

const SCORE_ROW_H = 6.4
const TROPHY_CM = 4.6
const SCORE_EM = 4.4
const SCORE_W = 27
const BEST_W = 20
const BEST_H = 3.0
const MAX_CHIPS = 6 // clampRoundCount allows 3..6 rounds
const CHIP_EM = 1.45
const CHIP_H = 5.0
const CHIP_W = 6.0
/** Review chips pop in one by one after the card: delay, each chip's pop, and the stagger. */
const CHIP_POP_DELAY_SEC = 0.2
const CHIP_POP_SEC = 0.28
const CHIP_STAGGER_SEC = 0.12
/** Gap between chips: wide for up to 5 rounds (5 * 6 + 4 * 1.2 = 34.8), tight for 6 (6 * 6 + 5 * 0.4 = 38). */
const CHIP_GAP_WIDE = 1.2
const CHIP_GAP_TIGHT = 0.4
const ROW_ICON_CM = 2.2
const ROW_GAP = 0.9
const ROW_TEXT_W = INNER_W - ROW_ICON_CM - ROW_GAP
const TIP_H = 2.6
const TIP_EM = 1.9
const RULE_H = 6.4
const RULE_EM = 2.1
const RULE_ICON_CM = 3.0
const SOURCE_H = 1.9
const SOURCE_ICON_CM = 1.5
const BUTTON_W = 21
const BUTTON_H = 6.2
const BUTTON_ICON_CM = 2.4
const START_AGAIN_LABEL = "Start again"

/** Round right: mint. A missed round reads warm, never in the danger tone (that colour means 5-6 per m²). */
const RIGHT_COLOR = new vec4(0.424, 1.0, 0.769, 1)
const MISSED_COLOR = hexColor("#FFB4A8")
/** The trophy and a new best: warm gold. */
const GOLD = hexColor("#FFD36E")
/** The rule box edge and icon: the danger rose (the rule is about danger densities). */
const RULE_COLOR = new vec4(1.0, 0.302, 0.427, 1)

/**
 * The rule is one line too long for the card at body size, and wrapping left one word alone
 * on the second line ("coming in."). Break it on purpose instead: after a colon when there is
 * one ("Above 4 per m²:" / "stop people coming in."), otherwise at the space nearest the
 * middle. Short text stays on one line.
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
  newBest: boolean
  tip: string
  rule: string
  source: string
}

interface Chip {
  rect: RectCell
  text: TextCell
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
  private chips: Chip[] = []
  private chipRow: FlexLayout | null = null
  private bestPill: RectCell | null = null
  private bestText: Text | null = null
  private tipText: Text | null = null
  private ruleText: Text | null = null
  private sourceText: Text | null = null
  private sourceIcon: IconCell | null = null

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

  /**
   * Set the texts and review chips exactly as given and make the card visible. newBest = this
   * run beat an earlier best on this device (the best pill turns gold).
   */
  showSummary(
    scoreText: string,
    review: ReviewChip[],
    best: string,
    tip: string,
    rule: string,
    source: string,
    newBest: boolean = false
  ): void {
    this.content = {
      score: scoreText,
      review: (review ?? []).slice(0, MAX_CHIPS),
      best: best,
      newBest: newBest === true,
      tip: tip,
      rule: rule,
      source: source
    }
    this.visible = true
    this.applyState()
  }

  // ─── Build ────────────────────────────────────────────────────────────────

  private build(): void {
    if (this.host) return
    const o = "BreathingRoomSummaryCardUI"
    const replayIcon = loadIcon(o, "replay", () => requireAsset("../Icons/replay.png") as Texture)
    const trophyIcon = loadIcon(o, "trophy", () => requireAsset("../Icons/trophy.png") as Texture)
    const eyeIcon = loadIcon(o, "visibility", () => requireAsset("../Icons/visibility.png") as Texture)
    const warnIcon = loadIcon(o, "warning", () => requireAsset("../Icons/warning.png") as Texture)
    const bookIcon = loadIcon(o, "menu_book", () => requireAsset("../Icons/menu_book.png") as Texture)

    const shell = buildPanelShell(this.sceneObject, "SummaryCardPanel", PANEL_W, PANEL_H, {
      accent: RIGHT_COLOR,
      padX: PAD_X,
      padY: PAD_Y,
      gap: GAP
    })
    const column = shell.content

    // 0 - trophy + score, centred.
    const scoreRow = addFlexBox(column, "SummaryScoreRow", FlexDirection.Row, INNER_W, SCORE_ROW_H, {
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: 1.0,
      order: 0
    })
    addIconCell(scoreRow.so, "SummaryTrophyIcon", trophyIcon, TROPHY_CM, GOLD, {order: 0})
    this.scoreText = addTextCell(scoreRow.so, "SummaryScoreText", {
      text: "",
      emCm: SCORE_EM,
      color: TEXT_PRIMARY,
      widthCm: SCORE_W,
      heightCm: SCORE_ROW_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "shrink",
      font: "display",
      order: 1
    }).text

    // 1 - best pill, centred.
    const bestPill = addRectCell(column, "SummaryBestPill", BEST_W, BEST_H, withAlpha(TEXT_PRIMARY, 0.08), {
      order: 1,
      alignSelf: FlexAlignSelf.Center,
      cornerCm: BEST_H / 2
    })
    bestPill.rect.border = true
    bestPill.rect.borderSize = 0.12
    bestPill.rect.borderColor = withAlpha(TEXT_PRIMARY, 0.35)
    this.bestPill = bestPill
    const best = addTextCell(bestPill.so, "SummaryBestText", {
      text: "",
      emCm: TYPE.captionEmCm,
      color: TEXT_PRIMARY,
      widthCm: BEST_W - 1.6,
      heightCm: BEST_H,
      hAlign: "center",
      vAlign: "center",
      overflow: "shrink",
      font: "display",
      inLayout: false
    })
    best.so.getTransform().setLocalPosition(new vec3(0, 0, 0.01)) // in front of the pill, never in its plane
    this.bestText = best.text

    // 2 - one chip per round, centred; rounds beyond the test's count stay hidden.
    const row = addFlexBox(column, "SummaryRoundsRow", FlexDirection.Row, INNER_W, CHIP_H, {
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: CHIP_GAP_WIDE,
      order: 2
    })
    this.chipRow = row.layout
    this.chips = []
    for (let i = 0; i < MAX_CHIPS; i++) {
      const rect = addRectCell(row.so, "SummaryChip" + (i + 1), CHIP_W, CHIP_H, withAlpha(TEXT_PRIMARY, 0.06), {
        order: i,
        cornerCm: 1.2
      })
      rect.rect.border = true
      rect.rect.borderSize = 0.14
      const text = addTextCell(rect.so, "SummaryRound" + (i + 1), {
        text: "",
        emCm: CHIP_EM,
        color: TEXT_PRIMARY,
        widthCm: CHIP_W - 0.9,
        heightCm: CHIP_H,
        hAlign: "center",
        vAlign: "center",
        overflow: "shrink",
        inLayout: false
      })
      text.so.getTransform().setLocalPosition(new vec3(0, 0, 0.01))
      this.chips.push({rect, text})
    }

    // 3 - the tip, with the eye icon.
    const tipRow = addFlexBox(column, "SummaryTipRow", FlexDirection.Row, INNER_W, TIP_H, {
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: ROW_GAP,
      order: 3
    })
    addIconCell(tipRow.so, "SummaryTipIcon", eyeIcon, ROW_ICON_CM, TEXT_PRIMARY, {order: 0})
    this.tipText = addTextCell(tipRow.so, "SummaryTipText", {
      text: "",
      emCm: TIP_EM,
      color: TEXT_PRIMARY,
      widthCm: ROW_TEXT_W,
      heightCm: TIP_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "shrink",
      order: 1,
      grow: 1
    }).text

    // 4 - the rule, in a box with a rose edge and a warning icon (children placed by hand).
    const ruleBox = addRectCell(column, "SummaryRuleBox", INNER_W, RULE_H, withAlpha(RULE_COLOR, 0.08), {
      order: 4,
      cornerCm: 1.2
    })
    ruleBox.rect.border = true
    ruleBox.rect.borderSize = 0.16
    ruleBox.rect.borderColor = withAlpha(RULE_COLOR, 0.8)
    const ruleIcon = addIconCell(ruleBox.so, "SummaryRuleIcon", warnIcon, RULE_ICON_CM, RULE_COLOR, {inLayout: false})
    ruleIcon.so.getTransform().setLocalPosition(new vec3(-INNER_W / 2 + 1.4 + RULE_ICON_CM / 2, 0, 0.01))
    const ruleLeft = -INNER_W / 2 + 1.4 + RULE_ICON_CM + 1.2
    const ruleW = INNER_W / 2 - 1.2 - ruleLeft
    const rule = addTextCell(ruleBox.so, "SummaryRuleText", {
      text: "",
      emCm: RULE_EM,
      color: TEXT_PRIMARY,
      widthCm: ruleW,
      heightCm: RULE_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "wrap",
      inLayout: false
    })
    rule.so.getTransform().setLocalPosition(new vec3(ruleLeft + ruleW / 2, 0, 0.01))
    this.ruleText = rule.text

    // 5 - source, with the book icon; grows into the spare height.
    const sourceRow = addFlexBox(column, "SummarySourceRow", FlexDirection.Row, INNER_W, SOURCE_H, {
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: ROW_GAP,
      order: 5,
      grow: 1
    })
    this.sourceIcon = addIconCell(sourceRow.so, "SummarySourceIcon", bookIcon, SOURCE_ICON_CM, withAlpha(TEXT_SECONDARY, 0.8), {
      order: 0
    })
    this.sourceText = addTextCell(sourceRow.so, "SummarySourceText", {
      text: "",
      emCm: 1.35,
      color: TEXT_SECONDARY,
      widthCm: ROW_TEXT_W,
      heightCm: SOURCE_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "wrap",
      order: 1,
      grow: 1
    }).text

    // 6 - the one action, Prism, centred on the lower edge.
    addButtonCell(column, "SummaryStartAgainButton", {
      label: START_AGAIN_LABEL,
      icon: replayIcon,
      widthCm: BUTTON_W,
      heightCm: BUTTON_H,
      style: "Prism",
      shape: "Capsule",
      labelEmCm: TYPE.labelMinEmCm,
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
        setItemShown(chip.rect.item, r !== null)
        if (!r) continue
        const tone = r.missed ? MISSED_COLOR : RIGHT_COLOR
        chip.text.text.text = r.top + "\n" + r.bottom
        setTextColor(chip.text.text, r.missed ? MISSED_COLOR : TEXT_PRIMARY)
        chip.rect.rect.borderColor = withAlpha(tone, 0.85)
        chip.rect.rect.backgroundColor = withAlpha(tone, 0.1)
      }
      if (this.bestText) {
        this.bestText.text = c.best ?? ""
        setTextColor(this.bestText, c.newBest ? GOLD : TEXT_PRIMARY)
      }
      if (this.bestPill) {
        this.bestPill.rect.backgroundColor = c.newBest ? withAlpha(GOLD, 0.16) : withAlpha(TEXT_PRIMARY, 0.08)
        this.bestPill.rect.borderColor = c.newBest ? withAlpha(GOLD, 0.85) : withAlpha(TEXT_PRIMARY, 0.35)
      }
      if (this.tipText) this.tipText.text = c.tip ?? ""
      if (this.ruleText) this.ruleText.text = twoLines(c.rule ?? "")
      if (this.sourceText) this.sourceText.text = c.source ?? ""
      if (this.sourceIcon) setItemShown(this.sourceIcon.item, this.sourceIcon.hasTexture && (c.source ?? "") !== "")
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
        this.chips[i].rect.so.getTransform().setLocalScale(new vec3(k, k, k))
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
