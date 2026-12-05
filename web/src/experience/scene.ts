// The 3D crowd, drawn with three.js from the Lens's own modules:
//   - the people are BreathingRoomFigureMesh's geometry (16 looks, 3 levels of detail),
//   - where they stand comes from CrowdLayout (passed in by the flow),
//   - how they move (step in, sway, idle turns, the push at 6 per m²) comes from BreathingRoomCrowdMotion,
//   - the push lean is held inside each person's clearance with BreathingRoomGeometry.
// Frames: the Lens layout frame is x right, z forward (cm). three.js looks down -Z, so a layout
// point (x, z) is drawn at (x, y, -z). Units stay in centimetres.

import * as THREE from "three";
import { fillOrder, type Body, type Layout } from "@lens/CrowdLayout";
import { FIGURE_LOOKS, buildFigureGeometry, lodForRank } from "@lens/BreathingRoomFigureMesh";
import { CLEARANCE_MIN_CM, FIGURE, figureClearanceCm, type Eye, type Pt, type TileRect } from "@lens/BreathingRoomGeometry";
import {
  STEP_BOB_CM,
  STEP_IN_CM,
  WAVE_HALF_WIDTH_CM,
  clamp01,
  easeOutCubic,
  fillDelaysMs,
  glanceDegFor,
  hash01,
  idleYawRad,
  labelOffset,
  leanLimitRad,
  stepBackCm,
  stepBobCm,
  swayCm,
  waveBump,
  waveFrontX,
  type LabelSpot,
} from "@lens/BreathingRoomCrowdMotion";

export type SceneMode = "intro" | "feel" | "eyeTest" | "summary";

const FILL_TOTAL_MS = 900;
const FILL_ITEM_MS = 560;
const LEAVE_MS = 380;
const VEIL_DIST_CM = 170;
const VEIL_COS = Math.cos((38 * Math.PI) / 180);
const VEIL_OPACITY = 0.22;
const WAVE_FIRST_DELAY_MS = 7000;
const WAVE_PAUSE_MS = 12000;
const TOUCH_REACH_CM = 320;
const TOUCH_FADE_MS = 600;
const HEAD_COUNT_ABOVE_CM = 16;
const HEAD_RADIUS_CM = FIGURE.headDiameterCm / 2;

interface Fig {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  body: Body;
  height: number;
  phase: number;
  driftSec: number;
  swaySec: number;
  dirX: number;
  dirZ: number;
  delay: number;
  born: number;
  leaving: number;
  leanMax: number;
  touchedAt: number;
  lit: boolean;
  litAt: number;
  litColor: THREE.Color;
  x: number; // current drawn spot, layout frame
  z: number;
}

interface HeadLabel {
  fig: Fig;
  el: HTMLElement;
  dx: number;
  dz: number;
  lift: number;
}

export class CrowdScene {
  readonly ok: boolean;
  yaw = 0;
  pitch = (-10 * Math.PI) / 180;
  onWave: (() => void) | null = null;
  onTouch: (() => void) | null = null;

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 16 / 9, 5, 5000);
  private geometries = new Map<string, THREE.BufferGeometry>();
  private haloGeometry = new THREE.SphereGeometry(HEAD_RADIUS_CM + 2.5, 20, 14);
  private figs: Fig[] = [];
  private labels: HeadLabel[] = [];
  private mode: SceneMode = "intro";
  private density = 1;
  private eye: Eye = { x: 0, y: 160, z: 0 };
  private touchEnabled = false;
  private touchColor = new THREE.Color("#6CFFC4");
  private hovered: Fig | null = null;
  private pointer = new THREE.Vector2();
  private pointerActive = false;
  private pointerMoved = false;
  private raycaster = new THREE.Raycaster();
  private settledAt = -1;
  private nextWaveAt = -1;
  private waveStart = -1;
  private waveFromX = 0;
  private waveToX = 0;
  private floorGuides = new THREE.Group();
  private eyeGuides = new THREE.Group();
  private running = false;
  private raf = 0;
  private reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(
    private canvas: HTMLCanvasElement,
    private labelLayer: HTMLElement,
  ) {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      this.ok = true;
    } catch {
      this.ok = false;
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.scene.background = new THREE.Color("#0A1020");
    this.scene.fog = new THREE.Fog("#0A1020", 650, 2400);

    this.scene.add(new THREE.HemisphereLight("#EAF2FF", "#2B3550", 2.4));
    const sun = new THREE.DirectionalLight("#FFFFFF", 1.5);
    sun.position.set(300, 900, 500);
    this.scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8000, 8000),
      new THREE.MeshLambertMaterial({ color: "#121C33" }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    this.scene.add(this.makeGrid(1600));
    this.scene.add(this.floorGuides, this.eyeGuides);

    this.camera.position.set(this.eye.x, this.eye.y, -this.eye.z);
    this.camera.rotation.order = "YXZ";
  }

  // ---------------------------------------------------------------- lifecycle

  start(): void {
    if (!this.ok || this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(width: number, height: number): void {
    if (!this.ok || width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = width / height < 1 ? 78 : 60;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- crowd

  setMode(mode: SceneMode, density: number): void {
    this.mode = mode;
    this.density = density;
    this.touchEnabled = mode === "feel";
    if (mode !== "feel") this.hovered = null;
    this.settledAt = -1;
    this.waveStart = -1;
    this.nextWaveAt = -1;
  }

  setTouchColor(hex: string): void {
    this.touchColor.set(hex);
  }

  /** Replace the crowd: the old one fades out while the new one steps in, far to near. */
  showCrowd(layout: Layout, heights: number[], eye: Eye): void {
    this.eye = eye;
    this.clearCrowd();
    const now = performance.now();
    const order = fillOrder(layout, eye.x, eye.z);
    const delays = fillDelaysMs(order.length, FILL_TOTAL_MS, FILL_ITEM_MS);
    const byNear = [...layout.bodies].sort(
      (a, b) => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 - ((b.x - eye.x) ** 2 + (b.z - eye.z) ** 2),
    );
    const rank = new Map<Body, number>();
    byNear.forEach((b, i) => rank.set(b, i));
    const heightOf = new Map<Body, number>();
    layout.bodies.forEach((b, i) => heightOf.set(b, heights[i]));

    let minX = Infinity;
    let maxX = -Infinity;
    order.forEach((body, i) => {
      const fig = this.makeFig(body, heightOf.get(body) ?? body.heightCm, rank.get(body) ?? 999, delays[i], now);
      this.figs.push(fig);
      minX = Math.min(minX, body.x);
      maxX = Math.max(maxX, body.x);
    });
    this.settledAt = now + FILL_TOTAL_MS;
    this.waveFromX = minX - WAVE_HALF_WIDTH_CM;
    this.waveToX = maxX + WAVE_HALF_WIDTH_CM;
    this.nextWaveAt = this.settledAt + WAVE_FIRST_DELAY_MS;
    this.waveStart = -1;
  }

  /** Fade every current person out (they are removed when the fade ends). */
  clearCrowd(): void {
    const now = performance.now();
    for (const f of this.figs) if (f.leaving < 0) f.leaving = now;
    this.clearLabels();
    this.hovered = null;
  }

  /** Light one person's head (eye-test reveal) and show the count-along number above it. */
  lightHead(body: Body, colorHex: string, label: string): void {
    const fig = this.figs.find((f) => f.leaving < 0 && f.body === body);
    if (!fig) return;
    fig.lit = true;
    fig.litAt = performance.now();
    fig.litColor.set(colorHex);

    const shown: LabelSpot[] = this.labels.map((l) => ({
      x: l.fig.x + l.dx,
      z: l.fig.z + l.dz,
      y: l.fig.height + HEAD_COUNT_ABOVE_CM + l.lift,
    }));
    const at: LabelSpot = { x: fig.x, z: fig.z, y: fig.height + HEAD_COUNT_ABOVE_CM };
    const off = labelOffset(this.eye.x, this.eye.y, this.eye.z, at, shown);
    const el = document.createElement("span");
    el.className = "head-count";
    el.textContent = label;
    el.style.color = colorHex;
    el.style.visibility = "hidden"; // placeLabels shows it once it has a spot, so it never flashes at 0,0
    this.labelLayer.appendChild(el);
    this.labels.push({ fig, el, dx: off.dx, dz: off.dz, lift: off.liftCm });
  }

  clearLabels(): void {
    for (const l of this.labels) l.el.remove();
    this.labels = [];
  }

  // ---------------------------------------------------------------- floor guides

  /** Feel mode: the glowing 1 m count square, one tile per person, and the footprint oval. */
  showCountSquare(center: Pt, tiles: TileRect[], oval: Pt, colorHex: string): void {
    this.clearGroup(this.floorGuides);
    const color = new THREE.Color(colorHex);
    this.floorGuides.add(this.rect(center.x, center.z, 100, 100, color, 0.12, 0.95, 0.4));
    for (const t of tiles) this.floorGuides.add(this.rect(t.x, t.z, t.w - 3, t.d - 3, color, 0, 0.45, 0.45));
    const ovalLine = this.ellipse(oval.x, oval.z, 30, 15, new THREE.Color("#FFFFFF"), 0.75);
    this.floorGuides.add(ovalLine);
  }

  hideCountSquare(): void {
    this.clearGroup(this.floorGuides);
  }

  /** Eye test: the line you stand behind. */
  showBarrier(on: boolean): void {
    this.clearGroup(this.eyeGuides);
    if (!on) return;
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 2.4),
      new THREE.MeshBasicMaterial({ color: "#CFE8FF", transparent: true, opacity: 0.85, depthWrite: false }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.5, -20);
    this.eyeGuides.add(line);
  }

  /** Eye test: light the square metre whose heads are counted. */
  showHighlight(center: Pt, colorHex: string): void {
    this.eyeGuides.add(this.rect(center.x, center.z, 100, 100, new THREE.Color(colorHex), 0.2, 1, 0.5));
  }

  // ---------------------------------------------------------------- input

  setPointer(clientX: number, clientY: number, active: boolean): void {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.pointerActive = active;
    this.pointerMoved = true;
  }

  look(dYaw: number, dPitch: number): void {
    this.yaw += dYaw;
    this.pitch = Math.max((-60 * Math.PI) / 180, Math.min((20 * Math.PI) / 180, this.pitch + dPitch));
  }

  /** Horizontal field of view, radians (for the minimap's view wedge). */
  hfov(): number {
    const v = (this.camera.fov * Math.PI) / 180;
    return 2 * Math.atan(Math.tan(v / 2) * this.camera.aspect);
  }

  // ---------------------------------------------------------------- frame

  private frame(): void {
    const now = performance.now();
    const t = this.reducedMotion ? 0 : now / 1000;

    this.camera.position.set(this.eye.x, this.eye.y, -this.eye.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    this.camera.updateMatrixWorld();
    const fx = -Math.sin(this.yaw);
    const fz = Math.cos(this.yaw); // view direction, layout frame

    // The push at 6 per m²: starts 7 s after the crowd settles, then after every 12 s pause.
    let front = Number.NaN;
    if (this.mode === "feel" && this.density >= 6 && this.settledAt > 0 && !this.reducedMotion) {
      if (this.waveStart < 0 && now >= this.nextWaveAt) {
        this.waveStart = now;
        this.onWave?.();
      }
      if (this.waveStart >= 0) {
        const f = waveFrontX(this.waveFromX, (now - this.waveStart) / 1000);
        if (f > this.waveToX) {
          this.waveStart = -1;
          this.nextWaveAt = now + WAVE_PAUSE_MS;
        } else front = f;
      }
    }

    this.updateHover(now);

    const glance = glanceDegFor(this.density);
    const keep: Fig[] = [];
    for (const f of this.figs) {
      let alpha = 1;
      let stepBack = 0;
      let bob = 0;
      if (f.leaving >= 0) {
        const u = (now - f.leaving) / LEAVE_MS;
        if (u >= 1) {
          this.disposeFig(f);
          continue;
        }
        alpha = 1 - u;
      } else {
        const u = clamp01((now - f.born - f.delay) / FILL_ITEM_MS);
        alpha = easeOutCubic(u);
        stepBack = stepBackCm(u, STEP_IN_CM);
        bob = stepBobCm(u, STEP_BOB_CM);
      }
      keep.push(f);

      const sway = swayCm(t, f.phase, f.swaySec, 1);
      f.x = f.body.x + sway.dx + f.dirX * stepBack;
      f.z = f.body.z + sway.dz + f.dirZ * stepBack;
      const yaw = (f.body.yawDeg * Math.PI) / 180 + idleYawRad(t, f.phase, f.driftSec, glance);
      const lean = Number.isNaN(front) ? 0 : f.leanMax * waveBump(f.body.x, front, WAVE_HALF_WIDTH_CM);
      f.mesh.position.set(f.x, bob, -f.z);
      f.mesh.rotation.set(0, yaw, -lean, "ZYX");

      // Veil: in feel mode, the people right in front of your eyes turn to ghosts so you can see
      // the crowd beyond them (the Lens does the same for the people between you and its card).
      if (this.mode === "feel") {
        const vx = f.x - this.eye.x;
        const vz = f.z - this.eye.z;
        const d = Math.hypot(vx, vz);
        if (d < VEIL_DIST_CM && d > 1 && (vx * fx + vz * fz) / d > VEIL_COS) alpha *= VEIL_OPACITY;
      }
      const transparent = alpha < 0.995;
      if (f.mat.transparent !== transparent) {
        f.mat.transparent = transparent;
        f.mat.needsUpdate = true;
      }
      f.mat.opacity = alpha;
      f.mat.depthWrite = alpha > 0.6;
      f.mesh.visible = alpha > 0.01;

      // Glow: touched (feel mode) or counted (eye test).
      const touch = f === this.hovered ? 1 : f.touchedAt > 0 ? clamp01(1 - (now - f.touchedAt) / TOUCH_FADE_MS) : 0;
      const lit = f.lit ? easeOutCubic(clamp01((now - f.litAt) / 220)) : 0;
      if (touch > 0) {
        f.mat.emissive.copy(this.touchColor).multiplyScalar(0.55 * touch);
        f.haloMat.color.copy(this.touchColor);
      } else if (lit > 0) {
        f.mat.emissive.copy(f.litColor).multiplyScalar(0.28 * lit);
        f.haloMat.color.copy(f.litColor);
      } else {
        f.mat.emissive.setRGB(0, 0, 0);
      }
      const glow = Math.max(touch, lit) * alpha;
      f.haloMat.opacity = 0.85 * glow;
      f.halo.visible = glow > 0.01;
    }
    this.figs = keep;

    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  private updateHover(now: number): void {
    if (!this.touchEnabled || !this.pointerActive) {
      if (this.hovered) this.hovered.touchedAt = now;
      this.hovered = null;
      return;
    }
    if (!this.pointerMoved && this.hovered) {
      this.hovered.touchedAt = now;
      return;
    }
    this.pointerMoved = false;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const candidates = this.figs.filter(
      (f) => f.leaving < 0 && f.mesh.visible && Math.hypot(f.x - this.eye.x, f.z - this.eye.z) < TOUCH_REACH_CM,
    );
    const hit = this.raycaster.intersectObjects(
      candidates.map((f) => f.mesh),
      false,
    )[0];
    const fig = hit ? candidates.find((f) => f.mesh === hit.object) ?? null : null;
    if (this.hovered && this.hovered !== fig) this.hovered.touchedAt = now;
    if (fig && fig !== this.hovered) this.onTouch?.();
    this.hovered = fig;
    if (fig) fig.touchedAt = now;
  }

  private placeLabels(): void {
    if (this.labels.length === 0) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const v = new THREE.Vector3();
    for (const l of this.labels) {
      v.set(l.fig.x + l.dx, l.fig.height + HEAD_COUNT_ABOVE_CM + l.lift, -(l.fig.z + l.dz));
      v.project(this.camera);
      if (v.z > 1 || l.fig.leaving >= 0) {
        l.el.style.visibility = "hidden";
        continue;
      }
      l.el.style.visibility = "visible";
      l.el.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0) translate(-50%, -50%)`;
    }
  }

  // ---------------------------------------------------------------- building blocks

  private makeFig(body: Body, height: number, nearRank: number, delay: number, now: number): Fig {
    // Same look for the same spot as the Lens (BreathingRoomCrowdController's lookFor).
    const look =
      Math.floor(hash01(Math.round(body.x) * 0.37 + Math.round(body.z) * 1.91 + 11) * FIGURE_LOOKS.length) %
      FIGURE_LOOKS.length;
    const geo = this.geometry(look, lodForRank(nearRank));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(1, height / FIGURE.baseHeightCm, 1);
    const haloMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const halo = new THREE.Mesh(this.haloGeometry, haloMat);
    halo.position.set(0, FIGURE.baseHeightCm - HEAD_RADIUS_CM, 0);
    halo.visible = false;
    mesh.add(halo);
    this.scene.add(mesh);

    const phase = hash01(Math.round(body.x * 3.1) + Math.round(body.z * 7.7) * 131);
    const dx = body.x - this.eye.x;
    const dz = body.z - this.eye.z;
    const d = Math.hypot(dx, dz) || 1;
    const rest = figureClearanceCm(this.eye, body, height);
    return {
      mesh,
      mat,
      halo,
      haloMat,
      body,
      height,
      phase,
      driftSec: 9 + 6 * phase,
      swaySec: 3 + 2 * phase,
      dirX: dx / d,
      dirZ: dz / d,
      delay,
      born: now,
      leaving: -1,
      leanMax: leanLimitRad(rest, CLEARANCE_MIN_CM, height),
      touchedAt: 0,
      lit: false,
      litAt: 0,
      litColor: new THREE.Color("#FFFFFF"),
      x: body.x,
      z: body.z,
    };
  }

  private geometry(look: number, lod: number): THREE.BufferGeometry {
    const key = `${look}:${lod}`;
    const cached = this.geometries.get(key);
    if (cached) return cached;
    const g = buildFigureGeometry(FIGURE_LOOKS[look], lod);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(g.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(g.normals, 3));
    const n = g.positions.length / 3;
    const colors = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      c.setRGB(g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2], THREE.SRGBColorSpace);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setIndex(g.indices);
    geo.computeBoundingSphere();
    this.geometries.set(key, geo);
    return geo;
  }

  private disposeFig(f: Fig): void {
    this.scene.remove(f.mesh);
    f.mat.dispose();
    f.haloMat.dispose();
    if (this.hovered === f) this.hovered = null;
  }

  private makeGrid(halfCm: number): THREE.LineSegments {
    const pts: number[] = [];
    for (let v = -halfCm; v <= halfCm; v += 100) {
      pts.push(v, 0.2, -halfCm, v, 0.2, halfCm, -halfCm, 0.2, v, halfCm, 0.2, v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: "#3A4E78", transparent: true, opacity: 0.5 }),
    );
  }

  private rect(x: number, z: number, w: number, d: number, color: THREE.Color, fill: number, edge: number, y: number): THREE.Group {
    const g = new THREE.Group();
    if (fill > 0) {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: fill, depthWrite: false }),
      );
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, y, -z);
      g.add(plane);
    }
    const hw = w / 2;
    const hd = d / 2;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x - hw, y + 0.1, -(z - hd)),
      new THREE.Vector3(x + hw, y + 0.1, -(z - hd)),
      new THREE.Vector3(x + hw, y + 0.1, -(z + hd)),
      new THREE.Vector3(x - hw, y + 0.1, -(z + hd)),
    ]);
    g.add(new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: edge })));
    return g;
  }

  private ellipse(x: number, z: number, rx: number, rz: number, color: THREE.Color, opacity: number): THREE.LineLoop {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push(new THREE.Vector3(x + rx * Math.cos(a), 0.6, -(z + rz * Math.sin(a))));
    }
    return new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
    );
  }

  private clearGroup(g: THREE.Group): void {
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat) mat.dispose();
    });
    g.clear();
  }
}
