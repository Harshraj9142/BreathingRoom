// The Lens's own synthesised sounds (Assets/GeneratedSFX), played with the Web Audio API.
// Volumes match BreathingRoomAudioController's defaults: the murmur grows with density, the
// heartbeat comes in at 4 and 6 per m², and both hold still during the eye test.

import murmurUrl from "@sfx/CrowdMurmurLoop.wav?url";
import heartbeatUrl from "@sfx/Heartbeat.wav?url";
import tickUrl from "@sfx/HeadTick.wav?url";
import rightUrl from "@sfx/RightChime.wav?url";
import wrongUrl from "@sfx/WrongTone.wav?url";

const MURMUR: Record<number, number> = { 1: 0.1, 2: 0.25, 4: 0.55, 6: 0.85 };
const HEARTBEAT: Record<number, number> = { 4: 0.25, 6: 0.55 };
const EYE_TEST_MURMUR = 0.2;
const RAMP_SEC = 0.4;

type OneShot = "tick" | "right" | "wrong";

export class CrowdAudio {
  enabled = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private murmurGain: GainNode | null = null;
  private heartGain: GainNode | null = null;
  private shots = new Map<OneShot, AudioBuffer>();
  private murmurTarget = 0;
  private heartTarget = 0;
  private loading: Promise<void> | null = null;

  async enable(): Promise<void> {
    this.enabled = true;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
      this.loading = this.load();
    }
    await this.ctx.resume();
    await this.loading;
    this.apply();
  }

  disable(): void {
    this.enabled = false;
    void this.ctx?.suspend();
  }

  /** Feel mode at a density; 0 means silent (intro and summary). */
  setDensity(density: number): void {
    this.murmurTarget = MURMUR[density] ?? 0;
    this.heartTarget = HEARTBEAT[density] ?? 0;
    this.apply();
  }

  /** Eye test: one fixed murmur and no heartbeat, so the sound never gives the answer away. */
  setEyeTest(): void {
    this.murmurTarget = EYE_TEST_MURMUR;
    this.heartTarget = 0;
    this.apply();
  }

  play(name: OneShot): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const buffer = this.shots.get(name);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.master);
    src.start();
  }

  private apply(): void {
    if (!this.ctx || !this.murmurGain || !this.heartGain) return;
    const t = this.ctx.currentTime;
    for (const [gain, target] of [
      [this.murmurGain, this.murmurTarget],
      [this.heartGain, this.heartTarget],
    ] as const) {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(target, t + RAMP_SEC);
    }
  }

  private async load(): Promise<void> {
    const ctx = this.ctx!;
    const decode = async (url: string) => ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const [murmur, heart, tick, right, wrong] = await Promise.all(
      [murmurUrl, heartbeatUrl, tickUrl, rightUrl, wrongUrl].map(decode),
    );
    this.murmurGain = this.loop(murmur);
    this.heartGain = this.loop(heart);
    this.shots.set("tick", tick);
    this.shots.set("right", right);
    this.shots.set("wrong", wrong);
  }

  private loop(buffer: AudioBuffer): GainNode {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.master!);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start();
    return gain;
  }
}
