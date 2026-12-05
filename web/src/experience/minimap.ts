// "From above": a small plan view of the same layout, so you can see the 1 m grid, the square
// whose people are counted, and where you are looking. Layout frame: x right, z forward (up on the map).

import type { Body } from "@lens/CrowdLayout";
import { CHEST_DEPTH_CM, SHOULDER_CM } from "@lens/CrowdLayout";
import type { Pt } from "@lens/BreathingRoomGeometry";

export interface MapState {
  bodies: Body[];
  user: Pt | null;
  center: Pt;
  spanCm: number;
  square: { center: Pt; color: string } | null;
  barrier: boolean;
  lit: Set<Body>;
}

export class Minimap {
  private ctx: CanvasRenderingContext2D | null;
  state: MapState = { bodies: [], user: null, center: { x: 0, z: 0 }, spanCm: 600, square: null, barrier: false, lit: new Set() };

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
  }

  draw(yaw: number, hfov: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    const size = this.canvas.clientWidth;
    if (this.canvas.width !== Math.round(size * dpr)) {
      this.canvas.width = Math.round(size * dpr);
      this.canvas.height = Math.round(size * dpr);
    }
    const s = this.state;
    const k = (size * dpr) / s.spanCm; // px per cm
    const toX = (x: number) => (x - s.center.x) * k + (size * dpr) / 2;
    const toY = (z: number) => (size * dpr) / 2 - (z - s.center.z) * k;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1 m grid
    ctx.strokeStyle = "rgba(207, 232, 255, 0.12)";
    ctx.lineWidth = 1 * dpr;
    const half = s.spanCm / 2;
    const x0 = Math.floor((s.center.x - half) / 100) * 100;
    const z0 = Math.floor((s.center.z - half) / 100) * 100;
    ctx.beginPath();
    for (let x = x0; x <= s.center.x + half; x += 100) {
      ctx.moveTo(toX(x), 0);
      ctx.lineTo(toX(x), this.canvas.height);
    }
    for (let z = z0; z <= s.center.z + half; z += 100) {
      ctx.moveTo(0, toY(z));
      ctx.lineTo(this.canvas.width, toY(z));
    }
    ctx.stroke();

    if (s.square) {
      ctx.fillStyle = s.square.color + "33";
      ctx.strokeStyle = s.square.color;
      ctx.lineWidth = 2 * dpr;
      const x = toX(s.square.center.x - 50);
      const y = toY(s.square.center.z + 50);
      ctx.fillRect(x, y, 100 * k, 100 * k);
      ctx.strokeRect(x, y, 100 * k, 100 * k);
    }

    if (s.barrier) {
      ctx.strokeStyle = "rgba(207, 232, 255, 0.9)";
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(toX(-150), toY(20));
      ctx.lineTo(toX(150), toY(20));
      ctx.stroke();
    }

    // People: their footprint ellipses (45 x 28 cm), the same ones CrowdLayout keeps apart.
    for (const b of s.bodies) {
      const lit = s.lit.has(b);
      ctx.fillStyle = lit && s.square ? s.square.color : "rgba(207, 232, 255, 0.55)";
      ctx.beginPath();
      ctx.ellipse(toX(b.x), toY(b.z), (SHOULDER_CM / 2) * k, (CHEST_DEPTH_CM / 2) * k, (b.yawDeg * Math.PI) / 180, 0, Math.PI * 2);
      ctx.fill();
    }

    // You, and where you are looking.
    const user = s.user ?? { x: 0, z: 0 };
    const ux = toX(user.x);
    const uy = toY(user.z);
    const dir = Math.atan2(-Math.sin(yaw), Math.cos(yaw)); // angle from forward (+z), clockwise positive = right
    const grad = ctx.createRadialGradient(ux, uy, 0, ux, uy, 260 * k);
    grad.addColorStop(0, "rgba(255,255,255,0.28)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ux, uy);
    const a0 = -Math.PI / 2 + dir - hfov / 2;
    const a1 = -Math.PI / 2 + dir + hfov / 2;
    ctx.arc(ux, uy, 260 * k, a0, a1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#0A1020";
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(ux, uy, Math.max(4 * dpr, 12 * k), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
