// BreathingRoomLevelCardTree.ts - builds the level card's UIKit tree (part of
// BreathingRoomLevelCardUI, split out to keep each file under the size limit).
//
// Non-component module. Only BreathingRoomLevelCardUI.ts (and the animator) import it.
// It owns the card's layout constants and the one-time tree build; it holds no state.
// Every SceneObject name the LEAF tests read is kept from v1 - do not rename:
// LevelNumberText, LevelSpaceText, LevelMeaningText, LevelSourceText, IntroTitleText,
// EyeTestRoundText, EyeTestPromptText, EyeTestVerdictText, EyeTestDetailText and the buttons.
//
// v2 look (glass panel, accent edge, Cal Sans display type):
//
//   [● SAFE]                                [↻ Start again]   header: status pill / round pill
//   1  people                  ┌────────┐                      hero: density digit + unit,
//      per m²                  │ 1 m²   │                            breathing room line, and the
//   Breathing room: 1 m²       │   👤   │                            "your share of 1 m²" square
//                              └────────┘
//   ▬▬▬▬▬  ▬▬▬▬▬  ▬▬▬▬▬  ▬▬▬▬▬                                gauge: 1 2 4 6, lit up to the level
//   1      2      4      6
//   Meaning line (two lines)
//   📖 Source: ...
//        [ − Fewer ]   [ + More people ]                       Prism = the one main action

import type {ButtonCell, FlexBox, IconCell, PanelShell, RectCell, TextCell} from "./UIKitHelpers"
import {
  addButtonCell,
  addFlexBox,
  addIconCell,
  addRectCell,
  addTextCell,
  buildPanelShell,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  setFadeRight,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  TYPE,
  withAlpha
} from "./UIKitHelpers"

// ─── Layout (cm) ────────────────────────────────────────────────────────────

const PANEL_W = 42
const PANEL_H = 35.5
/** Card size, for callers that need its footprint in the view (the crowd veil). */
export const CARD_W_CM = PANEL_W
export const CARD_H_CM = PANEL_H
const PAD_X = 2.0
const PAD_Y = 1.5
const COLUMN_GAP = 0.6
/** Column inner width: 42 - 2 * 2 = 38. */
const INNER_W = PANEL_W - 2 * PAD_X

// Column check (feel): 1.5 + 4.2 + 0.6 + 8.2 + 0.6 + 3.0 + 0.6 + 5.4 + 0.6 + 1.9 + 0.6 + 6.2 + 1.5
// = 34.9 <= 35.5; the source row grows into the rest.
const HEADER_H = 4.2
const PILL_H = 3.4
const STATUS_PILL_W = 12.5
const ROUND_PILL_W = 15
const PILL_DOT_CM = 1.0
const START_AGAIN_W = 14
const START_AGAIN_H = 4.2
const START_AGAIN_ICON_CM = 1.8

const HERO_H = 8.2
const HERO_LEFT_W = 27
const NUMBER_ROW_H = 6.0
/** Density digit: Cal Sans, about 5.5 cm cap height. */
const NUMBER_EM_CM = 7.8
const NUMBER_W = 6.2
const UNIT_W = 14
const UNIT_H = 4.4
const SPACE_LINE_H = 2.2
/** The "1 m²" square; the inner square is each person's share of it. */
const SQUARE_CM = 8.2
const SQUARE_INSET_CM = 0.35
const SQUARE_ICON_CM = 2.2

/** Density gauge: one segment per feel level ("1  2  4  6"), lit up to the current one. */
export const SCALE_STEPS = 4
const GAUGE_H = 3.0
const GAUGE_GAP = 0.8
const SEG_W = (INNER_W - (SCALE_STEPS - 1) * GAUGE_GAP) / SCALE_STEPS // 8.9
const SEG_BAR_H = 0.7
const SEG_LABEL_H = 2.0

/** Intro title ("Breathing Room"): Cal Sans 5.0 em on one line. */
const INTRO_TITLE_H = 6.0
const INTRO_TITLE_EM_CM = 5.0
const TAGLINE_H = 2.4
const ACCENT_BAR_W = 16
const ACCENT_BAR_H = 0.45

const ROW_ICON_CM = 2.4
const ROW_ICON_GAP = 0.9
const ROW_TEXT_W = INNER_W - ROW_ICON_CM - ROW_ICON_GAP // 34.7
/** Body text. Sora runs wide (~0.48 em per character), so 2.0 em keeps the longest lines to two. */
const BODY_EM_CM = 2.0
const MEANING_H = 5.4 // two lines: 2 * 2.0 em * 1.2 = 4.8
const PROMPT_H = 6.4
const PROMPT_EM_CM = 2.8
const VERDICT_H = 5.2
const VERDICT_EM_CM = 4.4
const VERDICT_ICON_CM = 4.0
const DETAIL_H = 3.0
const SOURCE_H = 1.9
const SOURCE_ICON_CM = 1.5
const SOURCE_EM_CM = 1.35

const BUTTON_ROW_H = 6.2
const BUTTON_ROW_GAP = 1.6
const BUTTON_H = 6.0
const FEWER_W = 13
const WIDE_BUTTON_W = 21
const BEGIN_W = 18
const BUTTON_ICON_CM = 2.3

/** Faint white for the pills' resting edge and the m² square outline. */
const LINE_WHITE = new vec4(1, 1, 1, 0.35)

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CardIcons {
  replay: Texture | null
  personRemove: Texture | null
  personAdd: Texture | null
  visibility: Texture | null
  arrowForward: Texture | null
  person: Texture | null
  groups: Texture | null
  frontHand: Texture | null
  book: Texture | null
  right: Texture | null
  wrong: Texture | null
}

/** A capsule pill: rect + optional dot + one line of text (children, positioned by hand). */
export interface Pill {
  rect: RectCell
  dot: RectCell | null
  text: TextCell
}

/** [icon][text] row; the icon is shown only in the modes that use it. */
export interface IconRow {
  row: FlexBox
  icon: IconCell
  text: TextCell
}

export interface GaugeSegment {
  cell: FlexBox
  bar: RectCell
  label: TextCell
}

export interface CardTree {
  shell: PanelShell
  header: FlexBox
  status: Pill
  round: Pill
  startAgain: ButtonCell
  introTitle: TextCell
  tagline: TextCell
  accentBar: RectCell
  hero: FlexBox
  number: TextCell
  unit: TextCell
  space: TextCell
  square: RectCell
  squareFill: RectCell
  squareIcon: IconCell
  scale: FlexBox
  segments: GaugeSegment[]
  meaning: IconRow
  prompt: TextCell
  verdict: IconRow
  detail: IconRow
  source: IconRow
  buttonRow: FlexBox
  fewer: ButtonCell
  more: ButtonCell
  testEye: ButtonCell
  begin: ButtonCell
}

/** Button intent callbacks (the component forwards them to its events). */
export interface CardHandlers {
  onStartAgain: () => void
  onFewer: () => void
  onMorePeople: () => void
  onTestMyEye: () => void
  onBegin: () => void
}

/** Starting colours for the accent-driven cells. */
export interface CardColors {
  number: vec4
  bar: vec4
  verdict: vec4
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

/** Capsule pill with an optional dot and one line of display text, all centred vertically. */
function addPill(parent: SceneObject, name: string, textName: string, widthCm: number, withDot: boolean, order: number): Pill {
  const rect = addRectCell(parent, name, widthCm, PILL_H, withAlpha(TEXT_PRIMARY, 0.08), {order: order, cornerCm: PILL_H / 2})
  rect.rect.border = true
  rect.rect.borderSize = 0.12
  rect.rect.borderColor = LINE_WHITE
  let dot: RectCell | null = null
  let textLeft = -widthCm / 2 + 1.3
  if (withDot) {
    dot = addRectCell(rect.so, name + "Dot", PILL_DOT_CM, PILL_DOT_CM, TEXT_PRIMARY, {inLayout: false})
    dot.so.getTransform().setLocalPosition(new vec3(-widthCm / 2 + 1.2 + PILL_DOT_CM / 2, 0, 0.01))
    textLeft = -widthCm / 2 + 1.2 + PILL_DOT_CM + 0.8
  }
  const textW = widthCm / 2 - 0.9 - textLeft
  const text = addTextCell(rect.so, textName, {
    text: "",
    emCm: TYPE.captionEmCm,
    color: TEXT_PRIMARY,
    widthCm: textW,
    heightCm: PILL_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "shrink",
    font: "display",
    inLayout: false
  })
  text.so.getTransform().setLocalPosition(new vec3(textLeft + textW / 2, 0, 0.01))
  return {rect, dot, text}
}

interface RowText {
  emCm: number
  color: vec4
  font?: "display" | "body"
  vAlign?: "top" | "center"
  overflow?: "wrap" | "shrink"
}

/** A row of [icon][text]; a missing texture leaves the icon out of the row for good. */
function addIconRow(
  parent: SceneObject,
  rowName: string,
  iconName: string,
  textName: string,
  icon: Texture | null,
  iconCm: number,
  heightCm: number,
  text: RowText,
  order: number,
  grow: number = 0
): IconRow {
  const row = addFlexBox(parent, rowName, FlexDirection.Row, INNER_W, heightCm, {
    justify: FlexJustify.Start,
    align: text.vAlign === "center" ? FlexAlign.Center : FlexAlign.Start,
    gap: ROW_ICON_GAP,
    order: order,
    grow: grow
  })
  const iconCell = addIconCell(row.so, iconName, icon, iconCm, TEXT_PRIMARY, {order: 0})
  const textCell = addTextCell(row.so, textName, {
    text: "",
    emCm: text.emCm,
    color: text.color,
    widthCm: ROW_TEXT_W,
    heightCm: heightCm,
    hAlign: "left",
    vAlign: text.vAlign ?? "top",
    overflow: text.overflow ?? "wrap",
    font: text.font ?? "body",
    order: 1,
    grow: 1
  })
  return {row, icon: iconCell, text: textCell}
}

// ─── Build ──────────────────────────────────────────────────────────────────

/** Build the whole card under `root` ("LevelCard"). The host is left enabled. */
export function buildLevelCardTree(
  root: SceneObject,
  icons: CardIcons,
  colors: CardColors,
  handlers: CardHandlers
): CardTree {
  const shell = buildPanelShell(root, "LevelCardPanel", PANEL_W, PANEL_H, {
    accent: colors.bar,
    padX: PAD_X,
    padY: PAD_Y,
    gap: COLUMN_GAP
  })
  const col = shell.content

  // 0 - header: status pill (feel) or round pill (eye test), Start again on the right.
  const header = addFlexBox(col, "LevelHeaderRow", FlexDirection.Row, INNER_W, HEADER_H, {
    justify: FlexJustify.SpaceBetween,
    align: FlexAlign.Center,
    order: 0
  })
  const status = addPill(header.so, "LevelStatusPill", "LevelStatusText", STATUS_PILL_W, true, 0)
  const round = addPill(header.so, "EyeTestRoundPill", "EyeTestRoundText", ROUND_PILL_W, false, 1)
  const startAgain = addButtonCell(header.so, "StartAgainButton", {
    label: "Start again",
    icon: icons.replay,
    widthCm: START_AGAIN_W,
    heightCm: START_AGAIN_H,
    style: "Secondary",
    shape: "Capsule",
    labelEmCm: 1.8,
    iconCm: START_AGAIN_ICON_CM,
    order: 9,
    onPress: handlers.onStartAgain
  })

  // 0.2 - intro title, tagline and a short accent bar fading to the right (intro only).
  const introTitle = addTextCell(col, "IntroTitleText", {
    text: "",
    emCm: INTRO_TITLE_EM_CM,
    color: TEXT_PRIMARY,
    widthCm: INNER_W,
    heightCm: INTRO_TITLE_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "shrink",
    font: "display",
    order: 0.2
  })
  const tagline = addTextCell(col, "IntroTaglineText", {
    text: "",
    emCm: 1.9,
    color: TEXT_SECONDARY,
    widthCm: INNER_W,
    heightCm: TAGLINE_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "shrink",
    order: 0.3
  })
  const accentBar = addRectCell(col, "LevelAccentBar", ACCENT_BAR_W, ACCENT_BAR_H, colors.bar, {order: 0.4})
  setFadeRight(accentBar.rect, colors.bar)

  // 1 - hero (feel): density digit + unit and the breathing-room line, then the m² square.
  const hero = addFlexBox(col, "LevelHeroRow", FlexDirection.Row, INNER_W, HERO_H, {
    justify: FlexJustify.SpaceBetween,
    align: FlexAlign.Center,
    order: 1
  })
  const heroLeft = addFlexBox(hero.so, "LevelHeroLeft", FlexDirection.Column, HERO_LEFT_W, HERO_H, {
    justify: FlexJustify.Center,
    align: FlexAlign.Start,
    order: 0
  })
  const numberRow = addFlexBox(heroLeft.so, "LevelNumberRow", FlexDirection.Row, HERO_LEFT_W, NUMBER_ROW_H, {
    justify: FlexJustify.Start,
    align: FlexAlign.Center,
    gap: 0.6,
    order: 0
  })
  const number = addTextCell(numberRow.so, "LevelNumberText", {
    text: "",
    emCm: NUMBER_EM_CM,
    color: colors.number,
    widthCm: NUMBER_W,
    heightCm: NUMBER_ROW_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "overflow",
    font: "display",
    order: 0
  })
  const unit = addTextCell(numberRow.so, "LevelUnitText", {
    text: "",
    emCm: 1.9,
    color: TEXT_PRIMARY,
    widthCm: UNIT_W,
    heightCm: UNIT_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "overflow",
    order: 1
  })
  const space = addTextCell(heroLeft.so, "LevelSpaceText", {
    text: "",
    emCm: 1.75,
    color: colors.number,
    widthCm: HERO_LEFT_W,
    heightCm: SPACE_LINE_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "shrink",
    order: 1
  })

  const square = addRectCell(hero.so, "LevelSpaceSquare", SQUARE_CM, SQUARE_CM, withAlpha(TEXT_PRIMARY, 0.05), {
    order: 1,
    cornerCm: 0.5
  })
  square.rect.border = true
  square.rect.borderSize = 0.1
  square.rect.borderColor = LINE_WHITE
  const fillSide = SQUARE_CM - 2 * SQUARE_INSET_CM
  const squareFill = addRectCell(square.so, "LevelSpaceFill", fillSide, fillSide, withAlpha(colors.number, 0.5), {
    inLayout: false,
    cornerCm: 0.35
  })
  squareFill.so.getTransform().setLocalPosition(new vec3(0, 0, 0.01))
  const squareIcon = addIconCell(square.so, "LevelSpaceIcon", icons.person, SQUARE_ICON_CM, TEXT_PRIMARY, {inLayout: false})
  squareIcon.so.getTransform().setLocalPosition(new vec3(0, 0, 0.02))
  const squareLabel = addTextCell(square.so, "LevelSpaceSquareLabel", {
    text: "1 m²",
    emCm: 1.15,
    color: withAlpha(TEXT_PRIMARY, 0.75),
    widthCm: SQUARE_CM - 1.0,
    heightCm: 1.6,
    hAlign: "left",
    vAlign: "center",
    overflow: "overflow",
    inLayout: false
  })
  squareLabel.so.getTransform().setLocalPosition(new vec3(0, SQUARE_CM / 2 - 1.15, 0.02))

  // 1.5 - density gauge (feel; the intro shows it whole): segment bars over their labels.
  const scale = addFlexBox(col, "LevelDensityScale", FlexDirection.Row, INNER_W, GAUGE_H, {
    justify: FlexJustify.Start,
    gap: GAUGE_GAP,
    align: FlexAlign.Start,
    order: 1.5
  })
  const segments: GaugeSegment[] = []
  for (let i = 0; i < SCALE_STEPS; i++) {
    const cell = addFlexBox(scale.so, "LevelScaleSeg" + (i + 1), FlexDirection.Column, SEG_W, GAUGE_H, {
      justify: FlexJustify.Start,
      align: FlexAlign.Start,
      gap: 0.3,
      order: i
    })
    const bar = addRectCell(cell.so, "LevelScaleBar" + (i + 1), SEG_W, SEG_BAR_H, withAlpha(TEXT_PRIMARY, 0.15), {order: 0})
    const label = addTextCell(cell.so, "LevelScaleStep" + (i + 1), {
      text: "",
      emCm: 1.6,
      color: TEXT_SECONDARY,
      widthCm: SEG_W,
      heightCm: SEG_LABEL_H,
      hAlign: "left",
      vAlign: "center",
      overflow: "overflow",
      order: 1
    })
    segments.push({cell, bar, label})
  }

  // 2 - meaning line (feel: text only, fades after the hold; intro: with the crowd icon).
  const meaning = addIconRow(col, "LevelMeaningRow", "LevelMeaningIcon", "LevelMeaningText", icons.groups, ROW_ICON_CM, MEANING_H, {
    emCm: BODY_EM_CM,
    color: TEXT_SECONDARY
  }, 2)

  // 3 - eye-test prompt.
  const prompt = addTextCell(col, "EyeTestPromptText", {
    text: "",
    emCm: PROMPT_EM_CM,
    color: TEXT_PRIMARY,
    widthCm: INNER_W,
    heightCm: PROMPT_H,
    hAlign: "left",
    vAlign: "top",
    overflow: "wrap",
    font: "display",
    order: 3
  })

  // 4 - eye-test verdict: right / wrong icon + headline (text == pushed headline exactly).
  const verdict = addIconRow(col, "EyeTestVerdictRow", "EyeTestVerdictIcon", "EyeTestVerdictText", icons.right, VERDICT_ICON_CM, VERDICT_H, {
    emCm: VERDICT_EM_CM,
    color: colors.verdict,
    font: "display",
    vAlign: "center",
    overflow: "shrink"
  }, 4)

  // 5 - eye-test verdict detail, or the intro's stay-put line (with the hand icon).
  const detail = addIconRow(col, "EyeTestDetailRow", "EyeTestDetailIcon", "EyeTestDetailText", icons.frontHand, ROW_ICON_CM, DETAIL_H, {
    emCm: BODY_EM_CM,
    color: TEXT_PRIMARY,
    vAlign: "center"
  }, 5)

  // 6 - source (every mode, book icon), grows into the spare height; its line stays at the top.
  const source = addIconRow(col, "LevelSourceRow", "LevelSourceIcon", "LevelSourceText", icons.book, SOURCE_ICON_CM, SOURCE_H, {
    emCm: SOURCE_EM_CM,
    color: TEXT_SECONDARY,
    vAlign: "top"
  }, 6, 1)

  // 7 - feel buttons, or Begin (intro). Prism = the one main action.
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
    heightCm: BUTTON_H,
    style: "Secondary",
    shape: "Capsule",
    labelEmCm: TYPE.labelMinEmCm,
    iconCm: BUTTON_ICON_CM,
    order: 0,
    onPress: handlers.onFewer
  })
  const more = addButtonCell(buttonRow.so, "MorePeopleButton", {
    label: "More people",
    icon: icons.personAdd,
    widthCm: WIDE_BUTTON_W,
    heightCm: BUTTON_H,
    style: "Prism",
    shape: "Capsule",
    labelEmCm: TYPE.labelMinEmCm,
    iconCm: BUTTON_ICON_CM,
    order: 1,
    onPress: handlers.onMorePeople
  })
  const testEye = addButtonCell(buttonRow.so, "TestMyEyeButton", {
    label: "Test my eye",
    icon: icons.visibility,
    widthCm: WIDE_BUTTON_W,
    heightCm: BUTTON_H,
    style: "Prism",
    shape: "Capsule",
    labelEmCm: TYPE.labelMinEmCm,
    iconCm: BUTTON_ICON_CM,
    order: 2,
    onPress: handlers.onTestMyEye
  })
  const begin = addButtonCell(buttonRow.so, "BeginButton", {
    label: "Begin",
    icon: icons.arrowForward,
    widthCm: BEGIN_W,
    heightCm: BUTTON_H,
    style: "Prism",
    shape: "Capsule",
    labelEmCm: TYPE.labelEmCm,
    iconCm: BUTTON_ICON_CM,
    order: 3,
    onPress: handlers.onBegin
  })

  return {
    shell,
    header,
    status,
    round,
    startAgain,
    introTitle,
    tagline,
    accentBar,
    hero,
    number,
    unit,
    space,
    square,
    squareFill,
    squareIcon,
    scale,
    segments,
    meaning,
    prompt,
    verdict,
    detail,
    source,
    buttonRow,
    fewer,
    more,
    testEye,
    begin
  }
}

/** Side of the inner "your share" square for a breathing room of m2 (out of 1 m²), cm. */
export function shareSide(m2: number): number {
  const full = SQUARE_CM - 2 * SQUARE_INSET_CM
  return full * Math.sqrt(Math.max(0, Math.min(1, m2)))
}
