// BreathingRoomLevelCardAnimator.ts - the level card's timed visuals (part of
// BreathingRoomLevelCardUI, split out to keep each file under the size limit).
//
// Non-component module. It owns every animated property of the card, one cancel
// handle each: the number / accent-bar / verdict colour tweens, the single slow accent
// pulse, and the meaning-line hold (DelayedCallbackEvent) + fade. Every tween finishes
// exactly on its target, and every cancel restores exact resting values.

import type {CancelFunction} from "./UIKitHelpers"
import {lerpColor, PLATE_EDGE, setTextColor, TEXT_PRIMARY, TEXT_SECONDARY, tween01, tweenColor, withAlpha} from "./UIKitHelpers"
import type {CardTree} from "./BreathingRoomLevelCardTree"

// ─── Look ───────────────────────────────────────────────────────────────────

/** Resting alpha of the accent bar; the pulse lifts it to 1 and back. */
const ACCENT_BAR_ALPHA = 0.85
/** Pulse peak: number scale 1 -> 1.05, backing edge towards the accent at 45 %. */
const PULSE_SCALE_GAIN = 0.05
const PULSE_EDGE_ALPHA = 0.45

/** A fresh copy of `c` (or of `fallback` when `c` is missing). */
export function copyColor(c: vec4 | null | undefined, fallback: vec4): vec4 {
  const s = c ? c : fallback
  return new vec4(s.x, s.y, s.z, s.w)
}

/** The accent bar's resting colour for an accent. */
export function restingBarColor(accent: vec4): vec4 {
  return withAlpha(accent, ACCENT_BAR_ALPHA)
}

export class LevelCardAnimator {
  private numberColorCancel: CancelFunction | null = null
  private barColorCancel: CancelFunction | null = null
  private verdictColorCancel: CancelFunction | null = null
  private meaningFadeCancel: CancelFunction | null = null
  private pulseCancel: CancelFunction | null = null

  private meaningHoldArmed = false
  private meaningFadeSec = 0

  /** Accent bar colour channel (tweened); alpha comes from barPulse. */
  private barColor: vec4
  /** 0..1 pulse lift on the accent bar alpha (0.85 -> 1). */
  private barPulse = 0
  /** Backing edge colour at the pulse peak. */
  private pulseEdgeTarget: vec4 = withAlpha(PLATE_EDGE, PLATE_EDGE.w)

  /**
   * @param ui the built card tree
   * @param holdEvent a DelayedCallbackEvent created by the owning component
   * @param fadeAllowed checked when the hold elapses (the fade runs in feel mode only)
   * @param initialBarColor the colour the accent bar was built with
   */
  constructor(
    private readonly ui: CardTree,
    private readonly holdEvent: DelayedCallbackEvent,
    private readonly fadeAllowed: () => boolean,
    initialBarColor: vec4
  ) {
    this.barColor = copyColor(initialBarColor, restingBarColor(TEXT_PRIMARY))
    this.holdEvent.bind(() => this.onMeaningHoldElapsed())
  }

  // ─── Colour tweens (finish exactly on the target) ─────────────────────────

  public tweenNumberColor(target: vec4, sec: number): void {
    if (this.numberColorCancel) {
      this.numberColorCancel()
      this.numberColorCancel = null
    }
    const text = this.ui.number.text
    if (sec <= 0) {
      setTextColor(text, target)
      return
    }
    const from = copyColor(text.textFill.color, target)
    this.numberColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => setTextColor(text, c),
      () => {
        this.numberColorCancel = null
        setTextColor(text, target)
      }
    )
  }

  /** Tween the accent bar to `accent` at its resting alpha. */
  public tweenBarAccent(accent: vec4, sec: number): void {
    const target = restingBarColor(accent)
    if (this.barColorCancel) {
      this.barColorCancel()
      this.barColorCancel = null
    }
    if (sec <= 0) {
      this.barColor = copyColor(target, target)
      this.applyBar()
      return
    }
    const from = copyColor(this.barColor, target)
    this.barColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => {
        this.barColor = c
        this.applyBar()
      },
      () => {
        this.barColorCancel = null
        this.barColor = copyColor(target, target)
        this.applyBar()
      }
    )
  }

  public tweenVerdictColor(target: vec4, sec: number): void {
    this.cancelVerdictColor()
    const text = this.ui.verdict.text
    if (sec <= 0) {
      setTextColor(text, target)
      return
    }
    const from = copyColor(text.textFill.color, target)
    this.verdictColorCancel = tweenColor(
      from,
      target,
      sec,
      (c: vec4) => setTextColor(text, c),
      () => {
        this.verdictColorCancel = null
        setTextColor(text, target)
      }
    )
  }

  /** Stop a running verdict colour tween where it is. */
  public cancelVerdictColor(): void {
    if (this.verdictColorCancel) {
      this.verdictColorCancel()
      this.verdictColorCancel = null
    }
  }

  /** Accent bar = tweened colour channel + pulse-lifted alpha (0.85 at rest). */
  private applyBar(): void {
    const alpha = ACCENT_BAR_ALPHA + (1 - ACCENT_BAR_ALPHA) * this.barPulse
    this.ui.accentBar.rect.backgroundColor = withAlpha(this.barColor, alpha)
  }

  // ─── Pulse ────────────────────────────────────────────────────────────────

  /** One slow pulse towards `accent` (number scale, bar alpha, backing edge). */
  public pulse(accent: vec4, sec: number): void {
    this.cancelPulse()
    this.pulseEdgeTarget = withAlpha(accent, PULSE_EDGE_ALPHA)
    this.pulseCancel = tween01(
      sec,
      (t: number) => this.applyPulse(Math.sin(Math.PI * t)),
      () => {
        this.pulseCancel = null
        this.applyPulse(0)
      },
      "linear"
    )
  }

  /** Stop a running pulse and restore the exact resting values. */
  public cancelPulse(): void {
    if (this.pulseCancel) {
      this.pulseCancel()
      this.pulseCancel = null
    }
    this.applyPulse(0)
  }

  /** s in 0..1 (0 = exact resting values). */
  private applyPulse(s: number): void {
    const k = s > 0 ? 1 + PULSE_SCALE_GAIN * s : 1
    this.ui.number.so.getTransform().setLocalScale(new vec3(k, k, k))
    this.barPulse = s > 0 ? s : 0
    this.applyBar()
    this.ui.shell.backing.borderColor =
      s > 0 ? lerpColor(PLATE_EDGE, this.pulseEdgeTarget, s) : withAlpha(PLATE_EDGE, PLATE_EDGE.w)
  }

  // ─── Meaning line hold + fade ─────────────────────────────────────────────

  /** Meaning line back to full opacity; fade it over fadeSec after holdSec. */
  public restartMeaningHold(holdSec: number, fadeSec: number): void {
    this.cancelMeaningFade()
    setTextColor(this.ui.meaning.text, TEXT_SECONDARY)
    this.meaningFadeSec = fadeSec
    this.meaningHoldArmed = true
    this.holdEvent.reset(holdSec)
  }

  /** Disarm the pending hold and stop a running fade (text string is kept). */
  public cancelMeaningFade(): void {
    this.meaningHoldArmed = false
    if (this.meaningFadeCancel) {
      this.meaningFadeCancel()
      this.meaningFadeCancel = null
    }
  }

  private onMeaningHoldElapsed(): void {
    if (!this.meaningHoldArmed || !this.fadeAllowed()) return
    this.meaningHoldArmed = false
    if (this.meaningFadeCancel) {
      this.meaningFadeCancel()
      this.meaningFadeCancel = null
    }
    const text = this.ui.meaning.text
    this.meaningFadeCancel = tween01(
      this.meaningFadeSec,
      (t: number) => setTextColor(text, withAlpha(TEXT_SECONDARY, 1 - t)),
      () => {
        this.meaningFadeCancel = null
        setTextColor(text, withAlpha(TEXT_SECONDARY, 0))
      }
    )
  }
}
