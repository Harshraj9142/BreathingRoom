// BreathingRoomLevelCardTree.ts - builds the level card's UIKit tree (part of
// BreathingRoomLevelCardUI, split out to keep each file under the size limit).
//
// Non-component module. Only BreathingRoomLevelCardUI.ts (and the animator) import it.
// It owns the card's layout constants and the one-time tree build; it holds no state.
// Every SceneObject name here is part of the LEAF / ui.json contract - do not rename.

import type {ButtonCell, FlexBox, PanelShell, RectCell, TextCell} from "./UIKitHelpers"
import {
  addButtonCell,
  addFlexBox,
  addRectCell,
  addTextCell,
  buildPanelShell,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  TYPE
} from "./UIKitHelpers"

// ─── Layout (cm) ────────────────────────────────────────────────────────────

const PANEL_W = 40
const PANEL_H = 32
/** Card size, for callers that need its footprint in the view (the crowd veil). */
export const CARD_W_CM = PANEL_W
export const CARD_H_CM = PANEL_H
const PAD_X = 1.4
const PAD_Y = 1.2
const COLUMN_GAP = 0.6
/** Column inner width: 40 - 2 * 1.4 = 37.2. */
const INNER_W = PANEL_W - 2 * PAD_X

/** Header height in feel mode (the big density number). */
export const HEADER_FEEL_H = 9.0
/** Header height in the eye-test modes (the round line). */
export const HEADER_EYE_H = 6.0

const NUMBER_W = 22.0
const NUMBER_H = 9.0
const ROUND_W = 22.0
const ROUND_H = 6.0
const START_AGAIN_W = 14
const START_AGAIN_H = 6
const START_AGAIN_ICON_CM = 2.0

/** Intro title ("Breathing Room"), one line at the headline size: 4.0 em * 1.2 = 4.8. */
const INTRO_TITLE_H = 5.0
const ACCENT_BAR_H = 0.35
/** Density scale under the bar: one step per feel level ("1  2  4  6"), the current one lit. */
export const SCALE_STEPS = 4
const SCALE_H = 2.4 // one line: 2.0 em * 1.2
const SCALE_STEP_W = 2.6
const SCALE_GAP = 1.4
/** Breathing-room line at the right end of the scale row; grows into the rest of the row. */
const SPACE_W = 18
const MEANING_H = 5.8
const PROMPT_H = 6.0
const VERDICT_H = 4.8
const DETAIL_H = 3.0
const SOURCE_H = 1.8

const BUTTON_ROW_H = 6.5
const BUTTON_ROW_GAP = 1.6
const FEWER_W = 12
const WIDE_BUTTON_W = 19.5
const BEGIN_W = 15
const ROW_ICON_CM = 2.4

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CardIcons {
  replay: Texture | null
  personRemove: Texture | null
  personAdd: Texture | null
  visibility: Texture | null
  arrowForward: Texture | null
}

export interface CardTree {
  shell: PanelShell
  header: FlexBox
  number: TextCell
  round: TextCell
  startAgain: ButtonCell
  introTitle: TextCell
  accentBar: RectCell
  scale: FlexBox
  scaleSteps: TextCell[]
  space: TextCell
  meaning: TextCell
  prompt: TextCell
  verdict: TextCell
  detail: TextCell
  source: TextCell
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

// ─── Build ──────────────────────────────────────────────────────────────────

/** Build the whole card under `root` ("LevelCard"). The host is left enabled. */
export function buildLevelCardTree(
  root: SceneObject,
  icons: CardIcons,
  colors: CardColors,
  handlers: CardHandlers
): CardTree {
  const shell = buildPanelShell(root, "LevelCardPanel", PANEL_W, PANEL_H, {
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
    color: colors.number,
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
    onPress: handlers.onStartAgain
  })

  // 0.5 - intro title (intro only; the header row is hidden then).
  // Column check (intro): 1.2 + 5 + 0.6 + 0.35 + 0.6 + 5.8 + 0.6 + 3 + 0.6 + 1.8 + 0.6 + 6.5 + 1.2
  // = 27.85 <= 32.
  const introTitle = addTextCell(col, "IntroTitleText", {
    text: "",
    emCm: TYPE.headlineEmCm,
    color: TEXT_PRIMARY,
    widthCm: INNER_W,
    heightCm: INTRO_TITLE_H,
    hAlign: "left",
    vAlign: "center",
    overflow: "shrink",
    weight: TYPE.boldWeight,
    order: 0.5
  })

  // 1 - accent bar (feel, intro).
  const accentBar = addRectCell(col, "LevelAccentBar", INNER_W, ACCENT_BAR_H, colors.bar, {order: 1})

  // 1.5 - density scale (feel): where this level sits among the four, left-aligned like the text.
  // Column check (feel): 1.2 + 9 + 0.6 + 0.35 + 0.6 + 2.4 + 0.6 + 5.8 + 0.6 + 1.8 + 0.6 + 6.5 + 1.2
  // = 31.25 <= 32; the source cell grows into the rest.
  const scale = addFlexBox(col, "LevelDensityScale", FlexDirection.Row, INNER_W, SCALE_H, {
    justify: FlexJustify.Start,
    gap: SCALE_GAP,
    align: FlexAlign.Center,
    order: 1.5
  })
  const scaleSteps: TextCell[] = []
  for (let i = 0; i < SCALE_STEPS; i++) {
    scaleSteps.push(
      addTextCell(scale.so, "LevelScaleStep" + (i + 1), {
        text: "",
        emCm: TYPE.labelMinEmCm,
        color: TEXT_SECONDARY,
        widthCm: SCALE_STEP_W,
        heightCm: SCALE_H,
        hAlign: "left",
        vAlign: "center",
        overflow: "overflow",
        order: i
      })
    )
  }

  const space = addTextCell(scale.so, "LevelSpaceText", {
    text: "",
    emCm: TYPE.labelMinEmCm,
    color: TEXT_SECONDARY,
    widthCm: SPACE_W,
    heightCm: SCALE_H,
    hAlign: "right",
    vAlign: "center",
    overflow: "overflow",
    grow: 1,
    order: SCALE_STEPS
  })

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
    color: colors.verdict,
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

  // 7 - feel buttons, or Begin (intro).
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
    onPress: handlers.onFewer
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
    onPress: handlers.onMorePeople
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
    onPress: handlers.onTestMyEye
  })
  const begin = addButtonCell(buttonRow.so, "BeginButton", {
    label: "Begin",
    icon: icons.arrowForward,
    widthCm: BEGIN_W,
    heightCm: BUTTON_ROW_H,
    style: "Primary",
    labelEmCm: TYPE.labelEmCm,
    iconCm: ROW_ICON_CM,
    order: 3,
    onPress: handlers.onBegin
  })

  return {
    shell,
    header,
    number,
    round,
    startAgain,
    introTitle,
    accentBar,
    scale,
    scaleSteps,
    space,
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

/** Resize the header row (feel mode is taller than the eye-test modes). */
export function setHeaderHeight(ui: CardTree, heightCm: number): void {
  ui.header.item.overrideHeight = heightCm
  ui.header.layout.height = heightCm
}
