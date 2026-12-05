/**
 * BreathingRoomAudioController — on SceneObject "BreathingRoomAudio", a child of
 * "BreathingRoomStage" at local identity (so a child's local position IS stage-local cm).
 *
 * OWNS
 *   - Three spatial crowd-murmur loop emitters (MurmurEmitter_0..2) placed at
 *     MURMUR_EMITTERS_STAGE_LOCAL, two beside/behind the user and one ahead, so the
 *     virtual people behind the user are heard. Volume follows density with a 400 ms
 *     linear ramp; in the eye test it sits at a fixed low level that never hints at
 *     the answer.
 *   - One non-spatial "SfxEmitter" with three AudioComponents (tick / right / wrong)
 *     so one-shots can overlap each other.
 *
 * @INPUTS
 *   murmurTrack, tickTrack, rightTrack, wrongTrack : AudioTrackAsset (optional; a
 *     module-level requireAsset fallback from Assets/GeneratedSFX is used when unwired)
 *   murmurAt1, murmurAt2, murmurAt4, murmurAt6, eyeTestMurmur, sfxVolume : number 0..1
 *   spatialMurmur : boolean
 *
 * PUBLIC API
 *   setMurmurDensity(density) · setMurmurEyeTest() · stopMurmur()
 *   playTick() · playRight() · playWrong() · murmurVolume()
 *
 * MUST NOT
 *   - record, read or analyse microphone audio (no AudioTrackAsset from a mic, ever);
 *   - play music, or let murmur volume vary with density during the eye test;
 *   - call into any sibling ScriptComponent (this file consumes only constants);
 *   - set playbackMode in onAwake (OnStartEvent only).
 */
import {
  MURMUR_EMITTERS_STAGE_LOCAL,
  MURMUR_EMITTER_PREFIX,
  SFX_EMITTER_NAME,
} from "./BreathingRoomSceneContracts";

const MURMUR_FALLBACK = requireAsset("../GeneratedSFX/CrowdMurmurLoop.wav") as AudioTrackAsset;
const TICK_FALLBACK = requireAsset("../GeneratedSFX/HeadTick.wav") as AudioTrackAsset;
const RIGHT_FALLBACK = requireAsset("../GeneratedSFX/RightChime.wav") as AudioTrackAsset;
const WRONG_FALLBACK = requireAsset("../GeneratedSFX/WrongTone.wav") as AudioTrackAsset;

/** Murmur volume ramp length, seconds (400 ms). */
const RAMP_SECONDS = 0.4;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

@component
export class BreathingRoomAudioController extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Seamless mono crowd-murmur loop. Falls back to GeneratedSFX/CrowdMurmurLoop.wav.")
  murmurTrack: AudioTrackAsset;

  @input
  @allowUndefined
  @hint("Soft tick per lit head. Falls back to GeneratedSFX/HeadTick.wav.")
  tickTrack: AudioTrackAsset;

  @input
  @allowUndefined
  @hint("Light chime for a right answer. Falls back to GeneratedSFX/RightChime.wav.")
  rightTrack: AudioTrackAsset;

  @input
  @allowUndefined
  @hint("Low tone for a wrong answer. Falls back to GeneratedSFX/WrongTone.wav.")
  wrongTrack: AudioTrackAsset;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  murmurAt1: number = 0.1;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  murmurAt2: number = 0.25;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  murmurAt4: number = 0.55;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  murmurAt6: number = 0.85;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  eyeTestMurmur: number = 0.2;

  @input
  @widget(new SliderWidget(0, 1, 0.05))
  sfxVolume: number = 0.8;

  @input
  @hint("3D murmur emitters around the user. Needs an Audio Listener on the camera (BreathingRoomMain adds one). Turn off if the murmur is silent.")
  spatialMurmur: boolean = true;

  private murmurEmitters: AudioComponent[] = [];
  private tickAudio: AudioComponent | null = null;
  private rightAudio: AudioComponent | null = null;
  private wrongAudio: AudioComponent | null = null;

  private started = false;
  private murmurPlaying = false;
  private current = 0;
  private rampFrom = 0;
  private rampTarget = 0;
  private rampStart = 0;
  private ramping = false;
  private stopAfterRamp = false;
  private warned: { [key: string]: boolean } = {};

  onAwake(): void {
    const root = this.getSceneObject();
    const murmur = this.murmurTrack ? this.murmurTrack : MURMUR_FALLBACK;

    for (let i = 0; i < MURMUR_EMITTERS_STAGE_LOCAL.length; i++) {
      const p = MURMUR_EMITTERS_STAGE_LOCAL[i];
      const so = global.scene.createSceneObject(MURMUR_EMITTER_PREFIX + i);
      so.setParent(root);
      so.getTransform().setLocalPosition(new vec3(p[0], p[1], p[2]));
      const ac = so.createComponent("Component.AudioComponent") as AudioComponent;
      ac.audioTrack = murmur;
      ac.volume = 0;
      this.murmurEmitters.push(ac);
    }

    const sfx = global.scene.createSceneObject(SFX_EMITTER_NAME);
    sfx.setParent(root);
    this.tickAudio = this.makeOneShot(sfx, this.tickTrack ? this.tickTrack : TICK_FALLBACK);
    this.rightAudio = this.makeOneShot(sfx, this.rightTrack ? this.rightTrack : RIGHT_FALLBACK);
    this.wrongAudio = this.makeOneShot(sfx, this.wrongTrack ? this.wrongTrack : WRONG_FALLBACK);

    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  // ---- Public API ---------------------------------------------------------

  /** Murmur level for a crowd density (people per m²). 400 ms ramp; starts the loop. */
  setMurmurDensity(density: number): void {
    this.beginRamp(this.levelForDensity(density), false);
  }

  /** Fixed eye-test murmur level, independent of density. */
  setMurmurEyeTest(): void {
    this.beginRamp(this.eyeTestMurmur, false);
  }

  /** Ramp the murmur to 0 over 400 ms, then stop the emitters. */
  stopMurmur(): void {
    this.beginRamp(0, true);
  }

  playTick(): void {
    this.playOneShot(this.tickAudio, "tick");
  }

  playRight(): void {
    this.playOneShot(this.rightAudio, "right");
  }

  playWrong(): void {
    this.playOneShot(this.wrongAudio, "wrong");
  }

  /** Current ramped murmur volume (0..1). */
  murmurVolume(): number {
    return this.current;
  }

  // ---- Lifecycle ----------------------------------------------------------

  private onStart(): void {
    for (const ac of this.murmurEmitters) {
      try {
        ac.playbackMode = Audio.PlaybackMode.LowPower;
      } catch (e) {
        print("BreathingRoomAudio: murmur playbackMode not set: " + e);
      }
      if (this.spatialMurmur) {
        try {
          ac.spatialAudio.enabled = true;
        } catch (e) {
          print("BreathingRoomAudio: spatial audio unavailable, murmur stays 2D: " + e);
        }
      }
    }
    for (const ac of [this.tickAudio, this.rightAudio, this.wrongAudio]) {
      if (!ac) continue;
      try {
        ac.playbackMode = Audio.PlaybackMode.LowLatency;
      } catch (e) {
        print("BreathingRoomAudio: sfx playbackMode not set: " + e);
      }
    }
    this.started = true;
    this.applyVolume();
    // A target stored before OnStart ramps up from silence now.
    if (this.rampTarget > 0 || this.stopAfterRamp) {
      this.beginRamp(this.rampTarget, this.stopAfterRamp);
    }
  }

  private onUpdate(): void {
    if (!this.started || !this.ramping) return;
    const t = (getTime() - this.rampStart) / RAMP_SECONDS;
    if (t >= 1) {
      this.current = this.rampTarget;
      this.ramping = false;
    } else {
      this.current = this.rampFrom + (this.rampTarget - this.rampFrom) * Math.max(0, t);
    }
    this.applyVolume();
    if (!this.ramping && this.stopAfterRamp && this.current <= 0) {
      this.stopAfterRamp = false;
      if (this.murmurPlaying) {
        for (const ac of this.murmurEmitters) ac.stop(false);
        this.murmurPlaying = false;
      }
    }
  }

  // ---- Helpers ------------------------------------------------------------

  private makeOneShot(so: SceneObject, track: AudioTrackAsset | null): AudioComponent {
    const ac = so.createComponent("Component.AudioComponent") as AudioComponent;
    ac.audioTrack = track;
    ac.volume = 0;
    return ac;
  }

  /** Piecewise-linear over (1, 2, 4, 6); clamps outside 1..6. */
  private levelForDensity(density: number): number {
    if (!isFinite(density)) {
      print("BreathingRoomAudio: invalid density " + density + ", using 1");
      density = 1;
    }
    const d = Math.min(6, Math.max(1, density));
    const pts: Array<[number, number]> = [
      [1, this.murmurAt1],
      [2, this.murmurAt2],
      [4, this.murmurAt4],
      [6, this.murmurAt6],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (d <= b[0]) return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0]);
    }
    return this.murmurAt6;
  }

  private beginRamp(target: number, stopAfter: boolean): void {
    this.rampTarget = clamp01(target);
    this.stopAfterRamp = stopAfter;
    if (!this.started) return; // onStart picks up the stored target
    this.rampFrom = this.current;
    this.rampStart = getTime();
    this.ramping = true;
    if (this.rampTarget > 0 && !this.murmurPlaying) this.startLoop();
  }

  private startLoop(): void {
    if (this.murmurEmitters.length === 0 || !this.murmurEmitters[0].audioTrack) {
      this.warnOnce("murmur", "BreathingRoomAudio: no murmur track, loop skipped");
      return;
    }
    for (const ac of this.murmurEmitters) {
      ac.volume = this.current;
      ac.play(-1);
    }
    this.murmurPlaying = true;
  }

  private applyVolume(): void {
    for (const ac of this.murmurEmitters) ac.volume = this.current;
  }

  private playOneShot(ac: AudioComponent | null, name: string): void {
    if (!ac || !ac.audioTrack) {
      this.warnOnce(name, "BreathingRoomAudio: no " + name + " track, sound skipped");
      return;
    }
    if (ac.isPlaying()) ac.stop(false);
    ac.volume = clamp01(this.sfxVolume);
    ac.play(1);
  }

  private warnOnce(key: string, message: string): void {
    if (this.warned[key]) return;
    this.warned[key] = true;
    print(message);
  }
}
