// UIKitHelpers.ts - project-local UIKit composition helpers for Breathing Room.
//
// Written for THIS project against the installed declarations under
// Cache/TypeScript/Src/Packages (UIKit 4.0.0, InteractionKit 4.0.0) and the
// specs-build-ui references/uikit-4.0.md contract, on Lens Studio 5.25.1.26112106.
// It is NOT the specs-build-ui checked-in snapshot: that snapshot's version gate
// did not pass (its header stamps "LS 5.25", not this exact build), and its dark
// card palette contradicts the additive light palette in docs/project-plan.md section 4.
//
// Non-component module. Only the BreathingRoom*UI.ts modules (and their
// BreathingRoomLevelCard*.ts parts) import it.
// Size: ~550 lines because it is the single home for the shared UIKit doctrine below
// (theme, palette, type scale, depth, Flex/Text/Rect/Button cells, placement, tweens);
// splitting it would scatter that doctrine across files the modules must all agree on.
//
// Doctrine encoded here (keep it in one place):
//   * Theme is System 3.0 ("System3"), passed to Button.setVariant BEFORE initialize().
//   * Layout is FlexLayout/FlexItem only. Every FlexLayout sets
//     autoDiscoverItemsOnStart = false BEFORE addItems (addItems throws otherwise),
//     and every child is registered with parentLayout.addItems([item]).
//   * A FlexItem always sits on the SAME SceneObject as its content component
//     (Text, Button, FlexLayout, RoundedRectangle) so a UIKit item handler owns
//     the apply. A FlexItem on a bare wrapper is the "naked item" case, which
//     writes localScale = allocated / override and stretches glyphs.
//   * Panels: one host carries a Canvas (Hierarchy sorting) + the backing + the
//     content layer; the content layer gets ONE absolute +Z (CONTENT_Z_CM).
//   * Every translucent RoundedRectangle sets blendMode = RoundedRectBlendMode.Normal.
//     UIKit 4.0 defaults it to Disabled (opaque): a 6 % plate then paints solid white.
//     The panel backing also turns depthWrite off, so it never hides what is behind it.
//   * Buttons debounce onTriggerUp (PRESS_DEBOUNCE_SEC): two interactors (far-field ray
//     + direct pinch) can each end one press, which must count as one press. A press
//     that starts just after a button appeared under the hand (REVEAL_ARM_SEC) or just
//     after an accepted press (REPEAT_GAP_SEC) is dropped too.
//   * Raw Component.Text is used for every named, coloured or live text
//     (LEAF reads Component.Text by SceneObject name). Its size comes from
//     StudioLib.d.ts: in world space the em square in cm is size / 43.886.
//   * Button labels and icons are ElementContent in companion mode; the theme
//     owns their colours per style and state. Labels get the body font once built.
//   * Type: two fonts from ../Fonts (font-selector): Cal Sans for display text (numbers,
//     titles, verdicts) and Sora for everything else. Cal Sans has no "²", so any text
//     with "m²" stays in Sora. Both load lazily on the first text cell (never at module
//     load); a miss falls back to the system font.
//   * Panels are "glass": a faint diagonal white gradient (never a dark plate) and a
//     gradient edge that glows in the current accent (setGlassAccent).
//   * Icons outside buttons are Image cells on UIKit's own Image material, tinted by
//     baseColor (the icon PNGs are white).

import animate, {CancelFunction} from "InteractionKit.lspkg/Utils/animate"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent, IconLayout, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexAlignSelf, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {IMAGE_MATERIAL_ASSET} from "UIKit.lspkg/Scripts/Utility/Assets"
import {RoundedRectangle, RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import type {GradientParameters} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"

// ─── Theme ──────────────────────────────────────────────────────────────────

/** The one theme name passed to setVariant. UIKit 4.0 ships only System 3.0. */
export const UI_THEME = "System3"

/** System 3.0 button styles used here. Prism is the iridescent bevelled main action. */
export type ButtonStyle = "Prism" | "PrismGhost" | "Primary" | "Secondary" | "Ghost"
/** System 3.0 button shapes used here. */
export type ButtonShape = "Rectangle" | "Capsule" | "Round"

// ─── Palette (docs/project-plan.md section 4) ────────────────────────────────────

/** "#RRGGBB" to vec4 (0..1) with an explicit alpha. */
export function hexColor(hex: string, alpha: number = 1): vec4 {
  const h = hex.charAt(0) === "#" ? hex.substring(1) : hex
  const r = parseInt(h.substring(0, 2), 16) / 255
  const g = parseInt(h.substring(2, 4), 16) / 255
  const b = parseInt(h.substring(4, 6), 16) / 255
  return new vec4(r, g, b, alpha)
}

/** text-primary #FFFFFF: numbers and headlines. */
export const TEXT_PRIMARY = hexColor("#FFFFFF")
/** text-secondary #CFE8FF: meaning line and sources. */
export const TEXT_SECONDARY = hexColor("#CFE8FF")
/** ui-plate: faint frosted white, never a dark plate (additive display). */
export const PLATE_FILL = new vec4(1, 1, 1, 0.06)
/** ui-plate edge: the brightest the plate ever gets (10 %). */
export const PLATE_EDGE = new vec4(1, 1, 1, 0.1)
export const PLATE_EDGE_CM = 0.15
export const PLATE_CORNER_CM = 2.4
/** Glass panel: diagonal white gradient, brightest top-left. All faint (additive display). */
const GLASS_TOP = new vec4(1, 1, 1, 0.13)
const GLASS_MID = new vec4(1, 1, 1, 0.05)
const GLASS_LOW = new vec4(1, 1, 1, 0.08)
/** Glass edge: accent at the top-left corner, fading to a plain faint edge. */
export const GLASS_EDGE_CM = 0.22
const GLASS_EDGE_ACCENT_ALPHA = 0.9
const GLASS_EDGE_FAR = new vec4(1, 1, 1, 0.12)

export function withAlpha(c: vec4, alpha: number): vec4 {
  return new vec4(c.x, c.y, c.z, alpha)
}

export function lerpColor(a: vec4, b: vec4, t: number): vec4 {
  return new vec4(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t)
}

// ─── Typography ─────────────────────────────────────────────────────────────

/** StudioLib.d.ts, Text.size: in world space the em square in cm is size / 43.886. */
export const TEXT_SIZE_PER_EM_CM = 43.886
/** Approximate cap height / em of the default system font. */
export const CAP_HEIGHT_PER_EM = 0.7
/** Line box per em used to size single-line cells (em * LINE_HEIGHT). */
export const LINE_HEIGHT = 1.2

/** "display" = Cal Sans (numbers, titles, verdicts; no "²"), "body" = Sora. */
export type FontRole = "display" | "body"

let fontsLoaded = false
let displayFont: Font | null = null
let bodyFont: Font | null = null

function loadFont(load: () => Font): Font | null {
  try {
    const f = load()
    return f ? f : null
  } catch (e) {
    return null
  }
}

/** The project font for a role, loaded on first use (from a lifecycle call, never at module load). */
export function uiFont(role: FontRole): Font | null {
  if (!fontsLoaded) {
    fontsLoaded = true
    displayFont = loadFont(() => requireAsset("../Fonts/Cal Sans.ttf") as Font)
    bodyFont = loadFont(() => requireAsset("../Fonts/Sora.ttf") as Font)
    if (!displayFont || !bodyFont) print("UIKitHelpers: a UI font did not load; that text uses the system font")
  }
  return role === "display" ? displayFont : bodyFont
}

/** Put a role's font on a Text (no-op when the font is missing). */
export function applyFont(t: Text, role: FontRole): void {
  const f = uiFont(role)
  if (f) t.font = f
}

/** Text.size (and ElementContent.textSize) for an em-square height in cm. */
export function textSizeForEm(emCm: number): number {
  return emCm * TEXT_SIZE_PER_EM_CM
}

/** Em-square height in cm that gives a cap height in cm. */
export function emForCap(capCm: number): number {
  return capCm / CAP_HEIGHT_PER_EM
}

/** Type scale at ~100 cm (docs/project-plan.md section 4). All values are em-square cm. */
export const TYPE = {
  /** Density number: about 7 cm cap height, bold. */
  densityNumberEmCm: emForCap(7),
  /** Verdict / score headline. */
  headlineEmCm: 4.0,
  /** Meaning line, prompts, details. */
  bodyEmCm: 2.4,
  /** Button labels: about 2.4 cm, 2.0 cm minimum where width is tight. */
  labelEmCm: 2.4,
  labelMinEmCm: 2.0,
  /** Source line: about 1.4 cm, always visible. */
  sourceEmCm: 1.4,
  /** Small caps-style labels (status pill, scale, units). */
  captionEmCm: 1.7,
  /** Bold weight for numbers and headlines. */
  boldWeight: 700
}

// ─── Depth ──────────────────────────────────────────────────────────────────

/** The single absolute +Z on a panel's content layer, in front of its backing. */
export const CONTENT_Z_CM = 0.15

// ─── Scene objects ──────────────────────────────────────────────────────────

/** Child SceneObject that inherits the parent's render layer. */
export function makeChild(parent: SceneObject, name: string): SceneObject {
  return createChildSceneObjectWithParentLayer(name, parent)
}

/** The FlexLayout on `parent`, or null. */
export function layoutOf(parent: SceneObject | null): FlexLayout | null {
  if (!parent) return null
  return parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
}

/** Register `item` with the FlexLayout on `parent` (no-op when `parent` has none). */
export function registerItem(parent: SceneObject, item: FlexItem): void {
  const layout = layoutOf(parent)
  if (layout) layout.addItems([item])
}

export interface ItemOpts {
  order?: number
  grow?: number
  alignSelf?: FlexAlignSelf
  /** false = no FlexItem (the object is positioned by its parent, e.g. two texts sharing one cell). */
  inLayout?: boolean
}

function makeItem(so: SceneObject, widthCm: number, heightCm: number, opts?: ItemOpts): FlexItem {
  const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
  if (widthCm > 0) item.overrideWidth = widthCm
  if (heightCm > 0) item.overrideHeight = heightCm
  item.flexShrink = 0
  item.flexGrow = opts?.grow ?? 0
  item.order = opts?.order ?? 0
  if (opts?.alignSelf !== undefined) item.alignSelf = opts.alignSelf
  return item
}

/**
 * Show or hide one laid-out child. Hidden = SceneObject disabled AND removed from
 * its parent layout, so the siblings re-flow (FlexItem.order keeps the sequence
 * when it comes back). Safe before the layout's OnStart (autoDiscover is off).
 */
export function setItemShown(item: FlexItem | null, shown: boolean): void {
  if (!item) return
  const so = item.sceneObject
  const layout = layoutOf(so.getParent())
  if (shown) {
    if (!so.enabled) markRevealed()
    so.enabled = true
    if (layout) layout.addItems([item])
  } else {
    if (layout) layout.removeItems([item])
    so.enabled = false
  }
}

// ─── Panel shell ────────────────────────────────────────────────────────────

export interface PanelShell {
  /** Toggle this ONE host to show/hide the whole panel (backing + content). */
  host: SceneObject
  canvas: CanvasController
  backing: RoundedRectangle
  /** Content layer, +Z in front of the backing, carrying `column`. */
  content: SceneObject
  column: FlexLayout
}

export interface PanelOpts {
  /** Edge glow colour (null: a plain faint edge). Change it later with setGlassAccent. */
  accent?: vec4 | null
  padX?: number
  padY?: number
  gap?: number
  cornerCm?: number
  justify?: FlexJustify
  align?: FlexAlign
}

/**
 * Host + Canvas + faint frosted backing + a +Z content column, centred on `root`.
 * The panel faces local +Z (towards the viewer once the root faces the eye).
 */
export function buildPanelShell(
  root: SceneObject,
  name: string,
  widthCm: number,
  heightCm: number,
  opts?: PanelOpts
): PanelShell {
  const host = makeChild(root, name)
  const canvas = new CanvasController(host)
  canvas.ensure(new vec2(widthCm, heightCm))

  // Backing first: Canvas Hierarchy sorting paints it before the content layer.
  const backingObject = makeChild(host, name + "Backing")
  const backing = backingObject.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  backing.size = new vec2(widthCm, heightCm)
  backing.cornerRadius = opts?.cornerCm ?? PLATE_CORNER_CM
  // UIKit 4.0 RoundedRectangle defaults to RoundedRectBlendMode.Disabled (opaque), which
  // ignores PLATE_FILL's 6 % alpha and paints a solid white plate. Normal = alpha blend.
  backing.blendMode = RoundedRectBlendMode.Normal
  styleGlass(backing, opts?.accent ?? null)
  // The stock material writes depth; a faint plate must never hide the crowd behind it.
  // (onInitialized is a ReplayEvent; UIKit carries direct pass writes across variant swaps.)
  backing.onInitialized.add(() => {
    backing.renderMeshVisual.mainPass.depthWrite = false
  })

  const content = makeChild(host, name + "Content")
  content.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z_CM))
  const column = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
  column.autoDiscoverItemsOnStart = false
  column.direction = FlexDirection.Column
  column.width = widthCm
  column.height = heightCm
  const padX = opts?.padX ?? 1.4
  const padY = opts?.padY ?? 1.2
  column.paddingLeft = padX
  column.paddingRight = padX
  column.paddingTop = padY
  column.paddingBottom = padY
  column.rowGap = opts?.gap ?? 0.6
  column.justifyContent = opts?.justify ?? FlexJustify.Start
  column.alignItems = opts?.align ?? FlexAlign.Stretch

  return {host, canvas, backing, content, column}
}

/**
 * Glass look on a RoundedRectangle: a faint diagonal white gradient (top-left brightest)
 * and a gradient edge in `accent` (see setGlassAccent).
 */
export function styleGlass(rect: RoundedRectangle, accent: vec4 | null): void {
  rect.gradient = true
  rect.setBackgroundGradient({
    enabled: true,
    type: "Linear",
    start: new vec2(-1, 1),
    end: new vec2(1, -1),
    stop0: {enabled: true, color: GLASS_TOP, percent: 0},
    stop1: {enabled: true, color: GLASS_MID, percent: 0.55},
    stop2: {enabled: true, color: GLASS_LOW, percent: 1}
  })
  rect.border = true
  rect.borderSize = GLASS_EDGE_CM
  rect.borderType = "Gradient"
  setGlassAccent(rect, accent, 1)
}

/**
 * The glass edge in `accent` at `strength` (0..1+, 1 = resting): the accent is strongest at the
 * top-left corner and fades to a plain faint edge by the far side. null = plain edge.
 */
export function setGlassAccent(rect: RoundedRectangle, accent: vec4 | null, strength: number): void {
  const k = Math.max(0, strength)
  const near = accent ? withAlpha(accent, Math.min(1, GLASS_EDGE_ACCENT_ALPHA * k)) : PLATE_EDGE
  const mid = accent ? withAlpha(accent, Math.min(1, 0.32 * k)) : GLASS_EDGE_FAR
  const params: GradientParameters = {
    enabled: true,
    type: "Linear",
    start: new vec2(-1, 1),
    end: new vec2(1, -1),
    stop0: {enabled: true, color: near, percent: 0},
    stop1: {enabled: true, color: mid, percent: 0.4},
    stop2: {enabled: true, color: GLASS_EDGE_FAR, percent: 1}
  }
  rect.setBorderGradient(params)
}

/** A horizontal gradient on a flat rect: `color` at the left fading to transparent at the right. */
export function setFadeRight(rect: RoundedRectangle, color: vec4, endAlpha: number = 0): void {
  rect.gradient = true
  rect.setBackgroundGradient({
    enabled: true,
    type: "Linear",
    start: new vec2(-1, 0),
    end: new vec2(1, 0),
    stop0: {enabled: true, color: color, percent: 0},
    stop1: {enabled: true, color: withAlpha(color, endAlpha), percent: 1}
  })
}

// ─── Flex containers ────────────────────────────────────────────────────────

export interface FlexBox {
  so: SceneObject
  layout: FlexLayout
  item: FlexItem
}

export interface FlexBoxOpts extends ItemOpts {
  gap?: number
  padX?: number
  padY?: number
  justify?: FlexJustify
  align?: FlexAlign
}

/**
 * A nested row/column: FlexLayout + FlexItem on the same object, registered with
 * the parent layout. LayoutContainerHandler writes the allocation into width/height.
 */
export function addFlexBox(
  parent: SceneObject,
  name: string,
  direction: FlexDirection,
  widthCm: number,
  heightCm: number,
  opts?: FlexBoxOpts
): FlexBox {
  const so = makeChild(parent, name)
  const layout = so.createComponent(FlexLayout.getTypeName()) as FlexLayout
  layout.autoDiscoverItemsOnStart = false
  layout.direction = direction
  layout.width = widthCm > 0 ? widthCm : -1
  layout.height = heightCm > 0 ? heightCm : -1
  if (direction === FlexDirection.Row || direction === FlexDirection.RowReverse) {
    layout.columnGap = opts?.gap ?? 0
  } else {
    layout.rowGap = opts?.gap ?? 0
  }
  layout.paddingLeft = opts?.padX ?? 0
  layout.paddingRight = opts?.padX ?? 0
  layout.paddingTop = opts?.padY ?? 0
  layout.paddingBottom = opts?.padY ?? 0
  layout.justifyContent = opts?.justify ?? FlexJustify.Start
  layout.alignItems = opts?.align ?? FlexAlign.Center

  const item = makeItem(so, widthCm, heightCm, opts)
  registerItem(parent, item)
  return {so, layout, item}
}

// ─── Text ───────────────────────────────────────────────────────────────────

export type HAlign = "left" | "center" | "right"
export type VAlign = "top" | "center" | "bottom"
export type TextOverflow = "wrap" | "shrink" | "overflow"

export interface TextCellOpts extends ItemOpts {
  text?: string
  emCm: number
  color: vec4
  widthCm: number
  heightCm: number
  hAlign?: HAlign
  vAlign?: VAlign
  overflow?: TextOverflow
  weight?: number
  /** Font role (default "body"). */
  font?: FontRole
}

export interface TextCell {
  so: SceneObject
  text: Text
  /** null when created with inLayout: false. */
  item: FlexItem | null
}

/**
 * A raw Component.Text on its own named SceneObject, with its FlexItem on the same
 * object (TextHandler writes layoutRect = allocation; no transform scale).
 */
export function addTextCell(parent: SceneObject, name: string, opts: TextCellOpts): TextCell {
  const so = makeChild(parent, name)
  const t = so.createComponent("Component.Text") as Text
  t.text = opts.text ?? ""
  t.size = textSizeForEm(opts.emCm)
  applyFont(t, opts.font ?? "body")
  if (opts.weight !== undefined) t.weight = opts.weight
  t.depthTest = true
  const h = opts.hAlign ?? "left"
  t.horizontalAlignment =
    h === "center" ? HorizontalAlignment.Center : h === "right" ? HorizontalAlignment.Right : HorizontalAlignment.Left
  const v = opts.vAlign ?? "center"
  t.verticalAlignment = v === "top" ? VerticalAlignment.Top : v === "bottom" ? VerticalAlignment.Bottom : VerticalAlignment.Center
  const o = opts.overflow ?? "wrap"
  t.horizontalOverflow =
    o === "shrink" ? HorizontalOverflow.Shrink : o === "overflow" ? HorizontalOverflow.Overflow : HorizontalOverflow.Wrap
  t.verticalOverflow = VerticalOverflow.Overflow
  t.textFill.color = opts.color
  t.layoutRect = Rect.create(-opts.widthCm / 2, opts.widthCm / 2, -opts.heightCm / 2, opts.heightCm / 2)

  let item: FlexItem | null = null
  if (opts.inLayout !== false) {
    item = makeItem(so, opts.widthCm, opts.heightCm, opts)
    registerItem(parent, item)
  }
  return {so, text: t, item}
}

/** Assign a Text colour (always a fresh vec4). */
export function setTextColor(t: Text, c: vec4): void {
  t.textFill.color = new vec4(c.x, c.y, c.z, c.w)
}

// ─── Light surfaces ─────────────────────────────────────────────────────────

export interface RectCell {
  so: SceneObject
  rect: RoundedRectangle
  item: FlexItem | null
}

/**
 * A flat RoundedRectangle cell (accent bar, divider). ShapeHandler sizes it.
 * Always alpha-blended (RoundedRectBlendMode.Normal): its colour can carry alpha < 1
 * (the accent bar rests at 85 %), and the UIKit default (Disabled) would draw it opaque.
 */
export function addRectCell(
  parent: SceneObject,
  name: string,
  widthCm: number,
  heightCm: number,
  color: vec4,
  opts?: ItemOpts & {cornerCm?: number}
): RectCell {
  const so = makeChild(parent, name)
  const rect = so.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rect.size = new vec2(widthCm, heightCm)
  rect.cornerRadius = opts?.cornerCm ?? Math.min(widthCm, heightCm) / 2
  rect.blendMode = RoundedRectBlendMode.Normal
  rect.gradient = false
  rect.border = false
  rect.backgroundColor = color
  let item: FlexItem | null = null
  if (opts?.inLayout !== false) {
    item = makeItem(so, widthCm, heightCm, opts)
    registerItem(parent, item)
  }
  return {so, rect, item}
}

// ─── Icons ──────────────────────────────────────────────────────────────────

export interface IconCell {
  so: SceneObject
  image: Image
  item: FlexItem | null
  /** false: the texture did not load, so the icon never shows (see setIconShown). */
  hasTexture: boolean
}

/**
 * A square icon (Image on UIKit's Image material, tinted by `color`; the PNGs are white).
 * In a layout, ImageHandler writes the allocation into localScale; out of one, it keeps sizeCm.
 * A null texture leaves the cell disabled (callers keep the text next to it).
 */
export function addIconCell(
  parent: SceneObject,
  name: string,
  texture: Texture | null,
  sizeCm: number,
  color: vec4,
  opts?: ItemOpts
): IconCell {
  const so = makeChild(parent, name)
  const image = so.createComponent("Component.Image") as Image
  image.mainMaterial = IMAGE_MATERIAL_ASSET.clone()
  if (texture) image.mainPass.baseTex = texture
  image.mainPass.baseColor = color
  image.stretchMode = StretchMode.Stretch
  so.getTransform().setLocalScale(new vec3(sizeCm, sizeCm, 1))
  if (!texture) so.enabled = false
  let item: FlexItem | null = null
  if (opts?.inLayout !== false) {
    item = makeItem(so, sizeCm, sizeCm, opts)
    if (texture) registerItem(parent, item)
  }
  return {so, image, item, hasTexture: texture !== null}
}

/** Show or hide a laid-out icon; an icon without a texture stays hidden. */
export function setIconShown(icon: IconCell, shown: boolean): void {
  if (icon.item) setItemShown(icon.item, shown && icon.hasTexture)
  else icon.so.enabled = shown && icon.hasTexture
}

/** Tint an icon (fresh vec4). */
export function setIconColor(icon: IconCell, c: vec4): void {
  icon.image.mainPass.baseColor = new vec4(c.x, c.y, c.z, c.w)
}

/**
 * Load an icon texture by exact icon-selector name from a lifecycle call; null on a miss.
 * `load` must hold the literal requireAsset path (requireAsset resolves from the caller's file).
 */
export function loadIcon(owner: string, name: string, load: () => Texture): Texture | null {
  let tex: Texture | null = null
  try {
    tex = load()
  } catch (e) {
    tex = null
  }
  if (!tex) print(owner + ": icon '" + name + "' did not load; the item shows without it")
  return tex ? tex : null
}

// ─── Buttons ────────────────────────────────────────────────────────────────

/**
 * A second onTriggerUp on ANY button within this many seconds of the last accepted
 * press is dropped. UIKit pairs one onTriggerUp with each onTriggerDown per interactor,
 * but one pinch can reach a button through two interactors (far-field ray + direct
 * pinch of the same hand). The lock is shared by every button, not kept per button:
 * the first press can swap the button under the hand (More people becomes Test my eye
 * at 6 per m²), and the second interactor's release then lands on the new button.
 */
export const PRESS_DEBOUNCE_SEC = 0.3

// Shared press lock for every button built by addButtonCell (see PRESS_DEBOUNCE_SEC).
let lastAcceptedPressSec = -1

function acceptPress(): boolean {
  const now = getTime()
  const dt = now - lastAcceptedPressSec
  // dt < 0 means the lens clock restarted under a still-loaded module: accept and re-arm.
  if (lastAcceptedPressSec >= 0 && dt >= 0 && dt < PRESS_DEBOUNCE_SEC) return false
  lastAcceptedPressSec = now
  return true
}

/**
 * A press that STARTS within this many seconds after any laid-out item was revealed is
 * dropped. Next and Rising share the middle of the answer strip, and Test my eye takes
 * More people's slot, so pressing one reveals the other under the same hand. Logged in
 * preview (5 Dec): the same interactor began a press on the fresh button ~70 ms after the
 * accepted release and ended it ~270 ms after, so PRESS_DEBOUNCE_SEC alone missed it
 * whenever a frame ran late, and a round answered itself. A person needs longer than
 * this to see a new button and pinch it.
 */
export const REVEAL_ARM_SEC = 0.5

let lastRevealSec = -1

/** Record that something new just appeared (setItemShown calls this on hidden -> shown). */
export function markRevealed(): void {
  lastRevealSec = getTime()
}

/**
 * A press that STARTS within this many seconds after the last accepted press is dropped.
 * Logged in preview (5 Dec): after a release the hand produced one more short press
 * (~35 ms long) up to ~0.6 s later, on whatever button was then under it. Every press
 * here starts an animation of 0.4 s or more, so a deliberate second pinch comes later.
 */
export const REPEAT_GAP_SEC = 0.75

/** True when `since` is unset, the lens clock restarted (dt < 0), or `gap` seconds have passed. */
function quietFor(since: number, gap: number, now: number): boolean {
  if (since < 0) return true
  const dt = now - since
  return dt < 0 || dt >= gap
}

function pressStartReason(): string | null {
  const now = getTime()
  if (!quietFor(lastRevealSec, REVEAL_ARM_SEC, now)) return "just revealed"
  if (!quietFor(lastAcceptedPressSec, REPEAT_GAP_SEC, now)) return "too soon after the last press"
  return null
}

export interface ButtonCellOpts extends ItemOpts {
  label: string
  icon?: Texture | null
  widthCm: number
  heightCm: number
  style: ButtonStyle
  shape?: ButtonShape
  labelEmCm?: number
  iconCm?: number
  iconLayout?: IconLayout
  toggleable?: boolean
  onPress: () => void
}

export interface ButtonCell {
  so: SceneObject
  button: Button
  content: ElementContent
  item: FlexItem | null
}

/**
 * A UIKit Button on its own named SceneObject (the Interactable lives on that
 * object, so LEAF finds it by name). Order: setVariant -> setIsToggleable ->
 * size -> initialize() -> onTriggerUp wiring -> companion ElementContent.
 * Hover/press highlight comes from the System 3.0 style. opts.onPress runs only for a
 * press that passes the three shared guards above (getTime(), seconds).
 */
export function addButtonCell(parent: SceneObject, name: string, opts: ButtonCellOpts): ButtonCell {
  const so = makeChild(parent, name)
  const button = so.createComponent(Button.getTypeName()) as Button
  button.setVariant({theme: UI_THEME, shape: opts.shape ?? "Rectangle", style: opts.style})
  if (opts.toggleable) button.setIsToggleable(true)
  button.size = new vec3(opts.widthCm, opts.heightCm, 1)
  button.initialize()
  // UIKit ends a press on the element that reported its onTriggerDown, so judging the
  // press where it starts (REVEAL_ARM_SEC, REPEAT_GAP_SEC) and again where it ends
  // (PRESS_DEBOUNCE_SEC) covers every way one pinch was seen to land twice.
  let dropReason: string | null = null
  button.onTriggerDown.add(() => {
    dropReason = pressStartReason()
  })
  button.onTriggerUp.add(() => {
    const reason = dropReason !== null ? dropReason : acceptPress() ? null : "second release of one pinch"
    dropReason = null
    if (reason !== null) {
      print("BreathingRoom: ignored a press on " + name + " (" + reason + ")")
      return
    }
    opts.onPress()
  })

  const content = addContentToElement(so, {
    text: opts.label,
    leadingIcon: opts.icon ? opts.icon : undefined,
    iconLayout: opts.iconLayout ?? IconLayout.Left,
    textAlignment: TextAlignment.Center,
    textSize: textSizeForEm(opts.labelEmCm ?? TYPE.labelEmCm)
  })
  if (opts.icon) content.leadingIconSize = opts.iconCm ?? 2.0
  // ElementContent builds its Text later (onInitialized is a ReplayEvent): set the font then.
  content.onInitialized.add(() => {
    const label = content.textComponent
    if (label) applyFont(label, "body")
  })

  let item: FlexItem | null = null
  if (opts.inLayout !== false) {
    item = makeItem(so, opts.widthCm, opts.heightCm, opts)
    registerItem(parent, item)
  }
  return {so, button, content, item}
}

// ─── Placement ──────────────────────────────────────────────────────────────

/**
 * Pose `target` `aheadCm` along the horizontal part of `forward` from `eye`,
 * `belowEyeCm` lower, with its local +Z (the panel face) pointing at the eye.
 */
export function placeFacingEye(target: SceneObject, eye: vec3, forward: vec3, aheadCm: number, belowEyeCm: number): void {
  let flat = new vec3(forward.x, 0, forward.z)
  if (flat.length < 0.0001) flat = new vec3(0, 0, -1)
  flat = flat.normalize()
  const pos = eye.add(flat.uniformScale(aheadCm)).add(new vec3(0, -belowEyeCm, 0))
  let toEye = eye.sub(pos)
  if (toEye.length < 0.0001) toEye = flat.uniformScale(-1)
  const t = target.getTransform()
  t.setWorldPosition(pos)
  t.setWorldRotation(quat.lookAt(toEye.normalize(), vec3.up()))
}

/** A numeric @input that arrived unset (0) or invalid falls back to its default. */
export function positiveOr(value: number, fallback: number): number {
  return typeof value === "number" && isFinite(value) && value > 0 ? value : fallback
}

// ─── Tweens (InteractionKit animate, seconds) ───────────────────────────────

/** Tween a colour; `apply` receives a fresh vec4 each frame. durationSec <= 0 jumps. */
export function tweenColor(
  from: vec4,
  to: vec4,
  durationSec: number,
  apply: (c: vec4) => void,
  onDone?: () => void
): CancelFunction {
  return animate({
    duration: Math.max(0, durationSec),
    easing: "ease-in-out-sine",
    update: (t: number) => apply(lerpColor(from, to, t)),
    ended: onDone
  })
}

/** Tween a number 0..1 through `apply`. durationSec <= 0 jumps. */
export function tween01(
  durationSec: number,
  apply: (t: number) => void,
  onDone?: () => void,
  easing: "linear" | "ease-in-out-sine" | "ease-out-sine" | "ease-in-sine" = "ease-in-out-sine"
): CancelFunction {
  return animate({
    duration: Math.max(0, durationSec),
    easing: easing,
    update: (t: number) => apply(t),
    ended: onDone
  })
}

/** Panel pop-in: local scale runs from fromScale to 1 with an ease-out. Returns the cancel. */
export function popIn(target: SceneObject, durationSec: number, fromScale: number): CancelFunction {
  const tr = target.getTransform()
  const set = (k: number) => tr.setLocalScale(new vec3(k, k, k))
  set(fromScale)
  return tween01(durationSec, (t) => set(fromScale + (1 - fromScale) * t), () => set(1), "ease-out-sine")
}

/** How long a panel takes to pop in, and the scale it starts from. */
export const POP_SEC = 0.32
export const POP_FROM = 0.9

export type {CancelFunction}

// Re-export the vocabulary so module files import from one place.
export {
  Button,
  ElementContent,
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexItem,
  FlexJustify,
  FlexLayout,
  IconLayout,
  RoundedRectangle,
  RoundedRectBlendMode
}
