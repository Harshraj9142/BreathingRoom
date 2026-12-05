// The web version of BreathingRoomMain: intro -> feel (1, 2, 4, 6 per m²) -> eye test (5 rounds)
// -> summary, with Start again from anywhere. Every rule, number and line of text comes from the
// Lens's own modules (BreathingRoomState, CrowdLayout, BreathingRoomGeometry); this file only wires
// them to the page.

import { BreathingRoomState, EYE_BANDS_SOURCE, EYE_PROMPT, INTRO_LINE, INTRO_SOURCE, INTRO_STAY, INTRO_TITLE, SUMMARY_RULE, SUMMARY_SOURCE, SUMMARY_TIP, WAVE_LINE, WAVE_SOURCE, bestText, numberText, reviewChip, roundText, scoreText, sourceForTone, spacePerPersonM2, spaceText, verdictDetail, verdictHeadline } from "@lens/BreathingRoomState";
import { LEVELS, bodiesInCell, buildLayout, nearestCell, toneFor, type Answer, type Body, type Layout, type Tone } from "@lens/CrowdLayout";
import { capHeights, countCell, eyeTestLayoutOptions, feelLayoutOptions, nearestTile, tileRects, type Eye, type Pt } from "@lens/BreathingRoomGeometry";
import { CrowdScene } from "./scene";
import { CrowdAudio } from "./audio";
import { Minimap } from "./minimap";

const EYE: Eye = { x: 0, y: 160, z: 0 };
const USER: Pt = { x: 0, z: 0 };
const PATCH_CM = 800;
const EYE_TEST_AHEAD_CM = 300;
const EYE_TEST_SIZE_CM = 300;
const HEAD_INTERVAL_MS = 350;
const ROW_TOLERANCE_CM = 12;
const BEST_KEY = "breathingRoom.best.";
// Like the Lens's ghost-press guard: a button that has just appeared under the pointer ignores
// presses for a moment, and a double-click counts once, so one click never lands twice.
const REVEAL_ARM_MS = 400;
const TONE: Record<Tone, string> = { calm: "#6CFFC4", rising: "#FFC857", danger: "#FF4D6D" };
const BANDS: Array<{ answer: Answer; band: string; tone: Tone }> = [
  { answer: "Safe", band: "up to 2", tone: "calm" },
  { answer: "Rising", band: "3 to 4", tone: "rising" },
  { answer: "Danger", band: "5 or more", tone: "danger" },
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class Experience {
  private state = new BreathingRoomState(5);
  private scene: CrowdScene;
  private audio = new CrowdAudio();
  private map: Minimap;
  private seed = makeSeed();
  private intro = true;
  private layout: Layout | null = null;
  private chosen: Answer | null = null;
  private generation = 0;
  private note: { line: string; source: string } | null = null;
  private previousBest = -1;
  private renderedAt = 0;

  constructor(
    private root: HTMLElement,
    private card: HTMLElement,
    private modePill: HTMLElement,
    canvas: HTMLCanvasElement,
    labels: HTMLElement,
    mapCanvas: HTMLCanvasElement,
    private soundButton: HTMLButtonElement,
  ) {
    this.scene = new CrowdScene(canvas, labels);
    this.map = new Minimap(mapCanvas);
    if (!this.scene.ok) {
      root.classList.add("no-webgl");
      return;
    }
    this.scene.onWave = () => {
      this.note = { line: WAVE_LINE, source: WAVE_SOURCE };
      this.render();
      this.root.classList.remove("pulse");
      void this.root.offsetWidth;
      this.root.classList.add("pulse");
    };
    this.scene.onTouch = () => this.audio.play("tick");

    this.card.addEventListener("click", (e) => this.onCardClick(e));
    this.soundButton.addEventListener("click", () => void this.toggleSound());
    this.bindLook(canvas);
    new ResizeObserver(() => this.scene.resize(canvas.clientWidth, canvas.clientHeight)).observe(canvas);
    this.scene.resize(canvas.clientWidth, canvas.clientHeight);

    // Draw only while the stage is on screen.
    new IntersectionObserver(([entry]) => (entry.isIntersecting ? this.scene.start() : this.scene.stop()), {
      rootMargin: "100px",
    }).observe(root);
    const tick = () => {
      this.map.draw(this.scene.yaw, this.scene.hfov());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    this.showIntro();
  }

  // ---------------------------------------------------------------- flow

  private showIntro(): void {
    this.intro = true;
    this.scene.setMode("intro", 1);
    this.scene.clearCrowd();
    this.scene.hideCountSquare();
    this.scene.showBarrier(false);
    this.audio.setDensity(0);
    this.setMap([], null, false);
    this.render();
  }

  private startAgain(): void {
    this.generation++;
    this.state.reset();
    this.seed = makeSeed();
    this.intro = false;
    this.scene.yaw = 0;
    this.scene.pitch = (-10 * Math.PI) / 180;
    this.scene.showBarrier(false);
    this.applyFeel();
  }

  private applyFeel(): void {
    const level = this.state.level();
    const d = level.density;
    const color = TONE[level.tone];
    this.note = null;
    this.scene.setMode("feel", d);
    this.scene.setTouchColor(color);

    const layout = buildLayout(feelLayoutOptions(d, USER, PATCH_CM, this.seed + d));
    const heights = capHeights(layout.bodies, EYE); // nobody within 25 cm (+4 cm margin) of the eyes
    this.scene.showCrowd(layout, heights, EYE);
    const cell = countCell(layout, USER);
    const center = { x: cell.centerX, z: cell.centerZ };
    const tiles = tileRects(d, cell.centerX, cell.centerZ);
    this.scene.showCountSquare(center, tiles, nearestTile(tiles, USER), color);
    this.audio.setDensity(d);
    this.layout = layout;
    this.setMap(layout.bodies, { center, color }, false, { x: 0, z: 0 }, 600);
    this.render();
  }

  private startEyeTest(): void {
    if (!this.state.canTestEye()) return;
    this.state.startEyeTest(makeSeed());
    this.note = null;
    this.scene.hideCountSquare();
    this.audio.setEyeTest();
    this.startRound();
  }

  private startRound(): void {
    const d = this.state.roundDensity();
    this.chosen = null;
    this.scene.setMode("eyeTest", d);
    this.scene.yaw = 0;
    this.scene.pitch = (-13 * Math.PI) / 180;
    const layout = buildLayout(eyeTestLayoutOptions(d, EYE_TEST_AHEAD_CM, EYE_TEST_SIZE_CM, this.seed + 101 * (this.state.round + 1)));
    this.scene.showCrowd(layout, layout.bodies.map((b) => b.heightCm), EYE); // uncapped: the crowd is 3 m away
    this.scene.showBarrier(true);
    this.layout = layout;
    this.setMap(layout.bodies, null, true, { x: 0, z: 300 }, 760);
    this.render();
  }

  private answer(a: Answer): void {
    const result = this.state.answer(a);
    if (!result || !this.layout) return;
    this.chosen = a;
    const color = TONE[toneFor(result.density)];
    const layout = this.layout;
    const cell = nearestCell(layout, 0, EYE_TEST_AHEAD_CM + EYE_TEST_SIZE_CM / 2);
    const center = { x: cell.centerX, z: cell.centerZ };
    // Reading order, as in the Lens: near to far rows, then left to right.
    const counted = bodiesInCell(layout, cell.i, cell.k).sort((p, q) =>
      Math.abs(p.z - q.z) > ROW_TOLERANCE_CM ? p.z - q.z : p.x - q.x,
    );
    this.scene.showHighlight(center, color);
    this.setMap(layout.bodies, { center, color }, true, { x: 0, z: 300 }, 760);
    this.render();

    const generation = this.generation;
    counted.forEach((body, i) => {
      window.setTimeout(() => {
        if (generation !== this.generation || this.state.mode !== "eyeTest") return;
        this.scene.lightHead(body, color, String(i + 1));
        this.map.state.lit.add(body);
        this.audio.play("tick");
      }, HEAD_INTERVAL_MS * (i + 1));
    });
    window.setTimeout(() => {
      if (generation !== this.generation || this.state.mode !== "eyeTest") return;
      this.state.finishReveal();
      this.audio.play(result.correct ? "right" : "wrong");
      this.render();
    }, HEAD_INTERVAL_MS * (counted.length + 1) + 250);
  }

  private next(): void {
    const mode = this.state.next();
    if (mode === "eyeTest") this.startRound();
    else if (mode === "summary") this.showSummary();
  }

  private showSummary(): void {
    this.scene.setMode("summary", 1);
    this.scene.clearCrowd();
    this.scene.showBarrier(false);
    this.audio.setDensity(0);
    this.setMap([], null, false);
    this.previousBest = this.recordBest(this.state.score, this.state.roundCount);
    this.render();
  }

  private recordBest(score: number, n: number): number {
    try {
      const key = BEST_KEY + n;
      const raw = localStorage.getItem(key);
      const previous = raw === null ? -1 : Number(raw);
      if (score > previous) localStorage.setItem(key, String(score));
      return previous;
    } catch {
      return -1;
    }
  }

  // ---------------------------------------------------------------- card

  private render(): void {
    const s = this.state;
    let mode = "Intro";
    let html = "";
    if (this.intro) {
      html = `
        <p class="eyebrow">${esc(INTRO_TITLE)}</p>
        <h3 class="card-title">${esc(INTRO_LINE)}</h3>
        <p class="card-line">${esc(INTRO_STAY)}</p>
        <p class="card-source">${esc(INTRO_SOURCE)}</p>
        <div class="card-actions"><button class="btn primary" data-act="begin">Begin</button></div>`;
    } else if (s.mode === "feel") {
      mode = "Feel";
      const level = s.level();
      const d = level.density;
      const color = TONE[level.tone];
      const scale = LEVELS.map(
        (l, i) => `<span class="${i === s.levelIndex ? "on" : ""}" style="${i === s.levelIndex ? `color:${color}` : ""}">${l.density}</span>`,
      ).join("");
      html = `
        <div class="card-top">
          <span class="density" style="color:${color}">${esc(numberText(d))}</span>
          <button class="btn ghost small" data-act="restart">Start again</button>
        </div>
        <div class="accent" style="background:${color}"></div>
        <div class="scale" aria-label="Density scale">${scale}</div>
        <p class="card-line">${esc(level.line)}</p>
        ${level.source ? `<p class="card-source">${esc(level.source)}</p>` : ""}
        <p class="space">${esc(spaceText(spacePerPersonM2(d)))} per person</p>
        ${this.note ? `<p class="note"><strong>${esc(this.note.line)}</strong><span>${esc(this.note.source)}</span></p>` : ""}
        <div class="card-actions">
          <button class="btn glass" data-act="fewer" ${s.canFewer() ? "" : "disabled"}>Fewer</button>
          ${
            s.canTestEye()
              ? `<button class="btn primary" data-act="test">Test my eye</button>`
              : `<button class="btn primary" data-act="more">More people</button>`
          }
        </div>`;
    } else if (s.mode === "eyeTest") {
      mode = "Eye test";
      const top = `
        <div class="card-top">
          <span class="eyebrow">${esc(roundText(s.round + 1, s.roundCount))}</span>
          <button class="btn ghost small" data-act="restart">Start again</button>
        </div>`;
      if (s.phase === "revealed") {
        const r = s.results[s.results.length - 1];
        html = `${top}
          <h3 class="verdict ${r.correct ? "right" : "wrong"}">${esc(verdictHeadline(r.correct))}</h3>
          <p class="card-line">${esc(verdictDetail(r.density))}</p>
          <p class="card-source">${esc(sourceForTone(toneFor(r.density)))}</p>
          <div class="card-actions"><button class="btn primary" data-act="next">${s.round + 1 < s.roundCount ? "Next" : "See my score"}</button></div>`;
      } else {
        const answers = BANDS.map(
          (b) => `
            <button class="answer ${this.chosen === b.answer ? "chosen" : ""}" data-act="answer" data-answer="${b.answer}"
              style="--tone:${TONE[b.tone]}" ${s.phase === "asking" ? "" : "disabled"}>
              <span class="dot"></span><strong>${b.answer}</strong><small>${b.band}</small>
            </button>`,
        ).join("");
        html = `${top}
          <h3 class="card-title">${esc(EYE_PROMPT)}</h3>
          <p class="card-source">${esc(EYE_BANDS_SOURCE)}</p>
          <div class="answers">${answers}</div>
          ${s.phase === "revealing" ? `<p class="counting">Counting the heads in one square metre…</p>` : ""}`;
      }
    } else {
      mode = "Summary";
      const n = s.roundCount;
      const previous = this.previousBest;
      const chips = s.results
        .map(reviewChip)
        .map((c) => `<span class="chip ${c.missed ? "missed" : ""}"><b>${esc(c.top)}</b>${esc(c.bottom)}</span>`)
        .join("");
      html = `
        <p class="eyebrow">Your eye test</p>
        <h3 class="score">${esc(scoreText(s.score, n))}</h3>
        <div class="chips">${chips}</div>
        <p class="best">${esc(bestText(s.score, previous, n))}</p>
        <p class="tip">${esc(SUMMARY_TIP)}</p>
        <p class="rule">${esc(SUMMARY_RULE)}</p>
        <p class="card-source">${esc(SUMMARY_SOURCE)}</p>
        <div class="card-actions"><button class="btn primary" data-act="restart">Start again</button></div>`;
    }
    this.card.innerHTML = html;
    this.renderedAt = performance.now();
    this.card.classList.remove("pop");
    void this.card.offsetWidth;
    this.card.classList.add("pop");
    this.modePill.textContent = mode;
    this.root.dataset.mode = this.intro ? "intro" : s.mode;
  }

  private onCardClick(e: Event): void {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
    if (!button || button.disabled) return;
    if ((e as MouseEvent).detail > 1 || performance.now() - this.renderedAt < REVEAL_ARM_MS) return;
    switch (button.dataset.act) {
      case "begin":
        this.intro = false;
        this.applyFeel();
        break;
      case "more":
        if (this.state.more()) this.applyFeel();
        break;
      case "fewer":
        if (this.state.fewer()) this.applyFeel();
        break;
      case "test":
        this.startEyeTest();
        break;
      case "answer":
        this.answer(button.dataset.answer as Answer);
        break;
      case "next":
        this.next();
        break;
      case "restart":
        this.startAgain();
        break;
    }
  }

  // ---------------------------------------------------------------- input, sound, map

  private bindLook(canvas: HTMLCanvasElement): void {
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      this.root.classList.add("looked");
    });
    canvas.addEventListener("pointermove", (e) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        lastX = e.clientX;
        lastY = e.clientY;
        const k = (this.scene.hfov() / canvas.clientWidth) * 1.1;
        this.scene.look(dx * k, dy * k);
      }
      // Reach out: with a mouse, whoever the pointer goes into lights up.
      if (e.pointerType === "mouse") this.scene.setPointer(e.clientX, e.clientY, !dragging || moved < 4);
    });
    canvas.addEventListener("pointerup", (e) => {
      dragging = false;
      // A tap (no drag) reaches out on touch screens.
      if (e.pointerType !== "mouse" && moved < 6) {
        this.scene.setPointer(e.clientX, e.clientY, true);
        window.setTimeout(() => this.scene.setPointer(e.clientX, e.clientY, false), 700);
      }
    });
    canvas.addEventListener("pointerleave", (e) => this.scene.setPointer(e.clientX, e.clientY, false));
    canvas.addEventListener("keydown", (e) => {
      const step = (6 * Math.PI) / 180;
      if (e.key === "ArrowLeft") this.scene.look(step, 0);
      else if (e.key === "ArrowRight") this.scene.look(-step, 0);
      else if (e.key === "ArrowUp") this.scene.look(0, step);
      else if (e.key === "ArrowDown") this.scene.look(0, -step);
      else return;
      e.preventDefault();
    });
  }

  private async toggleSound(): Promise<void> {
    if (this.audio.enabled) this.audio.disable();
    else await this.audio.enable();
    this.soundButton.setAttribute("aria-pressed", String(this.audio.enabled));
    this.soundButton.querySelector("span")!.textContent = this.audio.enabled ? "Sound on" : "Sound off";
  }

  private setMap(bodies: Body[], square: { center: Pt; color: string } | null, barrier: boolean, center: Pt = { x: 0, z: 0 }, span = 600): void {
    this.map.state = { bodies, user: USER, center, spanCm: span, square, barrier, lit: new Set() };
  }
}

function makeSeed(): number {
  return Math.floor(Math.random() * 1e9);
}
