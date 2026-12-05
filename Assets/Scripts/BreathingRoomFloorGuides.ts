// BreathingRoomFloorGuides.ts
// Owns: the code-authored floor graphics under "FloorGuides" (count square outline, its count
// tiles and footprint oval, the eye-test barrier line and highlight square), plus the count
// square's glide and colour tween. All of it is built once in onAwake and starts disabled.
// @inputs: floorMaterial (Material, cloned once per guide; colour via mainPass.baseColor),
// lineWidthCm, tileAlpha, ovalAlpha, glideMs.
// Must not: decide WHERE anything goes (every centre comes from the caller, in the layout frame:
// x = right, z = forward), touch figures, UI or audio, or call into any sibling component.
// This SceneObject sits at local identity under BreathingRoomStage, so a child's local position
// is its stage-local position: (layout.x, heightAboveFloor, -layout.z).

import type { Pt, TileRect } from "./BreathingRoomGeometry";
import { toStageLocal } from "./BreathingRoomGeometry";
import { clamp01, lerp, easeInOutCubic } from "./BreathingRoomCrowdMotion";
import {
  COUNT_SQUARE_NAME,
  countTileName,
  MAX_COUNT_TILES,
  FOOTPRINT_OVAL_NAME,
  BARRIER_LINE_NAME,
  HIGHLIGHT_SQUARE_NAME,
  FLOOR_HEIGHTS_CM,
  COUNT_SQUARE_SIZE_CM,
  FOOTPRINT_OVAL_CM,
  BARRIER_LINE_CM,
} from "./BreathingRoomSceneContracts";

const LOG = "BreathingRoomFloorGuides: ";
const OVAL_RGB = [0.812, 0.91, 1.0]; // #CFE8FF
const BARRIER_RGB = [0.749, 0.937, 1.0]; // #BFEFFF
const BARRIER_ALPHA = 0.9;
const TILE_INSET_CM = 1; // per side, so the split between neighbouring tiles reads
const OVAL_SEGMENTS = 32;
const FLOATS_PER_VERTEX = 5; // position (3) + texture0 (2)

// ---------------------------------------------------------------------------
// Mesh helpers. Flat geometry in the XZ plane at y = 0. Every triangle is emitted in BOTH
// windings so the guide shows from above whatever the material's cull mode.

function tri2(idx: number[], a: number, b: number, c: number): void {
  idx.push(a, b, c, a, c, b);
}

// Axis-aligned rectangle (x0, z0)-(x1, z1); uv maps a uvSpan-wide square centred on the origin.
function pushRect(verts: number[], idx: number[], x0: number, z0: number, x1: number, z1: number, uvSpan: number): void {
  const base = verts.length / FLOATS_PER_VERTEX;
  const corners: number[][] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  for (const [x, z] of corners) verts.push(x, 0, z, x / uvSpan + 0.5, z / uvSpan + 0.5);
  tri2(idx, base, base + 1, base + 2);
  tri2(idx, base, base + 2, base + 3);
}

function finishMesh(verts: number[], idx: number[], label: string): RenderMesh {
  const mb = new MeshBuilder([
    { name: "position", components: 3 },
    { name: "texture0", components: 2 },
  ]);
  mb.topology = MeshTopology.Triangles;
  mb.indexType = MeshIndexType.UInt16;
  mb.appendVerticesInterleaved(verts);
  mb.appendIndices(idx);
  if (!mb.isValid()) print(LOG + "ERROR the " + label + " mesh data is not valid.");
  mb.updateMesh();
  return mb.getMesh();
}

// 1 x 1 cm quad centred on the origin; each user scales it to size.
function buildUnitQuad(): RenderMesh {
  const v: number[] = [];
  const i: number[] = [];
  pushRect(v, i, -0.5, -0.5, 0.5, 0.5, 1);
  return finishMesh(v, i, "unit quad");
}

// size x size square outline: four non-overlapping strips, lineW wide, centred on the cell edge.
function buildSquareOutline(size: number, lineW: number): RenderMesh {
  const v: number[] = [];
  const i: number[] = [];
  const outer = size / 2 + lineW / 2;
  const inner = size / 2 - lineW / 2;
  const span = size + lineW;
  pushRect(v, i, -outer, -outer, outer, -inner, span); // edge at z = -size/2, full width
  pushRect(v, i, -outer, inner, outer, outer, span); // edge at z = +size/2, full width
  pushRect(v, i, -outer, -inner, -inner, inner, span); // edge at x = -size/2, between the two
  pushRect(v, i, inner, -inner, outer, inner, span); // edge at x = +size/2, between the two
  return finishMesh(v, i, "square outline");
}

// Filled ellipse, w along x and d along z, as a triangle fan around the centre.
function buildEllipse(w: number, d: number, segments: number): RenderMesh {
  const v: number[] = [0, 0, 0, 0.5, 0.5];
  const i: number[] = [];
  for (let s = 0; s < segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    const cx = Math.cos(a);
    const sz = Math.sin(a);
    v.push(cx * w * 0.5, 0, sz * d * 0.5, 0.5 + cx * 0.5, 0.5 + sz * 0.5);
  }
  for (let s = 0; s < segments; s++) tri2(i, 0, 1 + s, 1 + ((s + 1) % segments));
  return finishMesh(v, i, "footprint oval");
}

function setMatColor(mat: Material | null, r: number, g: number, b: number, a: number): void {
  if (mat) mat.mainPass.baseColor = new vec4(r, g, b, a);
}

interface Guide {
  so: SceneObject;
  mat: Material | null;
}

// ---------------------------------------------------------------------------

@component
export class BreathingRoomFloorGuides extends BaseScriptComponent {
  @input
  @hint("Assets/Materials/BreathingRoomFloorGlow.mat: Unlit, transparent blend, depth write off; colour via mainPass.baseColor")
  @allowUndefined
  floorMaterial: Material;

  @input
  @widget(new SliderWidget(0.5, 3, 0.1))
  lineWidthCm: number = 1.2;

  @input
  @widget(new SliderWidget(0, 0.4, 0.01))
  tileAlpha: number = 0.12;

  @input
  @widget(new SliderWidget(0, 0.5, 0.01))
  ovalAlpha: number = 0.25;

  @input
  @widget(new SliderWidget(100, 1000, 50))
  glideMs: number = 400;

  private square: Guide;
  private tiles: Guide[] = [];
  private oval: Guide;
  private barrier: Guide;
  private highlight: Guide;
  private shownTiles = 0;

  // Count-square glide + colour tween (driven by the one UpdateEvent).
  private gliding = false;
  private glideStartS = 0;
  private fromPos = new vec3(0, 0, 0);
  private toPos = new vec3(0, 0, 0);
  private squareColor = new vec4(1, 1, 1, 1);
  private fromColor = new vec4(1, 1, 1, 1);
  private toColor = new vec4(1, 1, 1, 1);

  onAwake(): void {
    if (!this.floorMaterial) {
      print(LOG + "ERROR floorMaterial is not wired (expected Assets/Materials/BreathingRoomFloorGlow.mat). " +
        "Floor guides will be invisible; placement, counts and timing still run.");
    }

    const quad = buildUnitQuad();
    const outline = buildSquareOutline(COUNT_SQUARE_SIZE_CM, this.lineWidthCm);
    const ellipse = buildEllipse(FOOTPRINT_OVAL_CM.w, FOOTPRINT_OVAL_CM.d, OVAL_SEGMENTS);
    const root = this.getSceneObject();

    // CountSquare: outline at line height; tiles and oval are its children so they glide with it.
    this.square = this.makeGuide(COUNT_SQUARE_NAME, root, outline);
    this.square.so.getTransform().setLocalPosition(new vec3(0, FLOOR_HEIGHTS_CM.line, 0));
    const tileLocalY = FLOOR_HEIGHTS_CM.tile - FLOOR_HEIGHTS_CM.line;
    for (let k = 0; k < MAX_COUNT_TILES; k++) {
      const tile = this.makeGuide(countTileName(k), this.square.so, quad);
      tile.so.getTransform().setLocalPosition(new vec3(0, tileLocalY, 0));
      tile.so.enabled = false;
      this.tiles.push(tile);
    }
    this.oval = this.makeGuide(FOOTPRINT_OVAL_NAME, this.square.so, ellipse);
    this.oval.so.getTransform().setLocalPosition(new vec3(0, FLOOR_HEIGHTS_CM.oval - FLOOR_HEIGHTS_CM.line, 0));
    setMatColor(this.oval.mat, OVAL_RGB[0], OVAL_RGB[1], OVAL_RGB[2], this.ovalAlpha);
    this.oval.so.enabled = false;
    this.applySquareColor(this.squareColor);
    this.square.so.enabled = false;

    // BarrierLine: a strip across the user's toes, layout (0, aheadCm).
    this.barrier = this.makeGuide(BARRIER_LINE_NAME, root, quad);
    const b = toStageLocal({ x: 0, z: BARRIER_LINE_CM.aheadCm });
    const bt = this.barrier.so.getTransform();
    bt.setLocalPosition(new vec3(b.x, FLOOR_HEIGHTS_CM.line, b.z));
    bt.setLocalScale(new vec3(BARRIER_LINE_CM.w, 1, this.lineWidthCm));
    setMatColor(this.barrier.mat, BARRIER_RGB[0], BARRIER_RGB[1], BARRIER_RGB[2], BARRIER_ALPHA);
    this.barrier.so.enabled = false;

    // EyeTestHighlightSquare: same outline mesh, placed per round by the caller.
    this.highlight = this.makeGuide(HIGHLIGHT_SQUARE_NAME, root, outline);
    this.highlight.so.getTransform().setLocalPosition(new vec3(0, FLOOR_HEIGHTS_CM.line, 0));
    this.highlight.so.enabled = false;

    this.createEvent("UpdateEvent").bind(() => this.tick());
  }

  // ---- Public surface -------------------------------------------------------

  // Centre, tiles and oval are in the layout frame. Hidden -> appears at the target with the
  // colour at once; visible -> glides there and tweens its colour over glideMs.
  showCountSquare(centerX: number, centerZ: number, tiles: TileRect[], oval: Pt, color: vec4): void {
    const c = toStageLocal({ x: centerX, z: centerZ });
    const target = new vec3(c.x, FLOOR_HEIGHTS_CM.line, c.z);
    const target4 = new vec4(color.x, color.y, color.z, 1);
    const t = this.square.so.getTransform();

    if (!this.square.so.enabled) {
      this.gliding = false;
      t.setLocalPosition(target);
      this.applySquareColor(target4);
      this.square.so.enabled = true;
    } else {
      const here = t.getLocalPosition();
      const moved = here.distance(target) > 0.01;
      const recoloured = !sameRgb(this.squareColor, target4);
      if (moved || recoloured || this.gliding) {
        this.fromPos = here;
        this.toPos = target;
        this.fromColor = this.squareColor;
        this.toColor = target4;
        this.glideStartS = getTime();
        this.gliding = true;
      }
    }

    if (tiles.length > MAX_COUNT_TILES) {
      print(LOG + "WARN " + tiles.length + " tiles requested; showing the first " + MAX_COUNT_TILES + ".");
    }
    this.shownTiles = Math.min(tiles.length, MAX_COUNT_TILES);
    const tileLocalY = FLOOR_HEIGHTS_CM.tile - FLOOR_HEIGHTS_CM.line;
    for (let k = 0; k < MAX_COUNT_TILES; k++) {
      const tile = this.tiles[k];
      if (k >= this.shownTiles) {
        tile.so.enabled = false;
        continue;
      }
      const r = tiles[k];
      const rel = toStageLocal({ x: r.x - centerX, z: r.z - centerZ });
      const tt = tile.so.getTransform();
      tt.setLocalPosition(new vec3(rel.x, tileLocalY, rel.z));
      tt.setLocalScale(new vec3(Math.max(0.1, r.w - 2 * TILE_INSET_CM), 1, Math.max(0.1, r.d - 2 * TILE_INSET_CM)));
      tile.so.enabled = true;
    }
    // Re-apply so tiles pick up the current colour and any live tileAlpha change.
    this.applySquareColor(this.squareColor);

    const o = toStageLocal({ x: oval.x - centerX, z: oval.z - centerZ });
    this.oval.so.getTransform().setLocalPosition(new vec3(o.x, FLOOR_HEIGHTS_CM.oval - FLOOR_HEIGHTS_CM.line, o.z));
    setMatColor(this.oval.mat, OVAL_RGB[0], OVAL_RGB[1], OVAL_RGB[2], this.ovalAlpha);
    this.oval.so.enabled = true;
  }

  hideCountSquare(): void {
    this.gliding = false;
    this.square.so.enabled = false;
  }

  setBarrier(visible: boolean): void {
    this.barrier.so.enabled = visible;
  }

  showHighlight(centerX: number, centerZ: number, color: vec4): void {
    const c = toStageLocal({ x: centerX, z: centerZ });
    this.highlight.so.getTransform().setLocalPosition(new vec3(c.x, FLOOR_HEIGHTS_CM.line, c.z));
    setMatColor(this.highlight.mat, color.x, color.y, color.z, 1);
    this.highlight.so.enabled = true;
  }

  hideHighlight(): void {
    this.highlight.so.enabled = false;
  }

  tilesShown(): number {
    return this.square.so.enabled ? this.shownTiles : 0;
  }

  isSettled(): boolean {
    return !this.gliding;
  }

  // ---- Internals ------------------------------------------------------------

  private makeGuide(name: string, parent: SceneObject, mesh: RenderMesh): Guide {
    const so = global.scene.createSceneObject(name);
    so.setParent(parent);
    const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mesh = mesh;
    const mat = this.floorMaterial ? this.floorMaterial.clone() : null;
    if (mat) rmv.mainMaterial = mat;
    return { so, mat };
  }

  // Outline at full alpha, tiles share the rgb at tileAlpha.
  private applySquareColor(c: vec4): void {
    this.squareColor = c;
    setMatColor(this.square.mat, c.x, c.y, c.z, 1);
    for (const tile of this.tiles) setMatColor(tile.mat, c.x, c.y, c.z, this.tileAlpha);
  }

  private tick(): void {
    if (!this.gliding) return;
    const durS = Math.max(0.001, this.glideMs / 1000);
    const u = clamp01((getTime() - this.glideStartS) / durS);
    const e = easeInOutCubic(u);
    const f = this.fromPos;
    const g = this.toPos;
    this.square.so.getTransform().setLocalPosition(new vec3(lerp(f.x, g.x, e), lerp(f.y, g.y, e), lerp(f.z, g.z, e)));
    const a = this.fromColor;
    const b = this.toColor;
    this.applySquareColor(new vec4(lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.z, b.z, e), 1));
    if (u >= 1) this.gliding = false;
  }
}

function sameRgb(a: vec4, b: vec4): boolean {
  return Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 && Math.abs(a.z - b.z) < 1e-4;
}
