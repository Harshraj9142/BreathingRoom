// BreathingRoomLevelCardAnimator.ts - the level card's timed visuals (part of
// BreathingRoomLevelCardUI, split out to keep each file under the size limit).
//
// Non-component module. It owns every animated property of the card, one cancel
// handle each: the accent colour tween (density digit, breathing-room line, status pill,
// "your share" square, intro accent bar and the glass edge all follow ONE accent), the
// verdict colour tween, the single slow accent pulse, and the meaning-line hold
// (DelayedCallbackEvent) + fade. Every tween finishes exactly on its target, and every
// cancel restores exact resting values.

import type {CancelFunction} from "./UIKitHelpers"
import {setFadeRight, setGlassAccent, setTextColor, TEXT_PRIMARY, TEXT_SECONDARY, tween01, tweenColor, withAlpha} from "./UIKitHelpers"
import type {CardTree} from "./BreathingRoomLevelCardTree"

// ─── Look ───────────────────────────────────────────────────────────────────

/** Resting alpha of the intro accent bar. */
const ACCENT_BAR_ALPHA = 0.95
/** Status pill: accent-tinted fill and edge. */
const PILL_FILL_ALPHA = 0.14
const PILL_EDGE_ALPHA = 0.75
/** "Your share" square fill. */
const SQUARE_FILL_ALPHA = 0.5
/** Pulse peak: digit scale 1 -> 1.06, glass edge strength 1 -> 1.8, square fill up to 0.8. */
const PULSE_SCALE_GAIN = 0.06
const PULSE_EDGE_GAIN = 0.8
const PULSE_SQUARE_GAIN = 0.3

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
  private accentCancel: CancelFunction | null = null
  private verdictColorCancel: CancelFunction | null = null
  private meaningFadeCancel: CancelFunction | null = null
  private pulseCancel: CancelFunction | null = null

  private meaningHoldArmed = false
  private meaningFadeSec = 0

  /** The accent every accent-driven cell shows now (tweened). */
  private accent: vec4
  /** 0..1 pulse (0 = rest). */
  private pulseS = 0

  /**
   * @param ui the built card tree
   * @param holdEvent a DelayedCallbackEvent created by the owning component
   * @param fadeAllowed checked when the hold elapses (the fade runs in feel mode only)
   * @param initialAccent the accent the card was built with
   */
  constructor(
    private readonly ui: CardTree,
    private readonly holdEvent: DelayedCallbackEvent,
    private readonly fadeAllowed: () => boolean,
    initialAccent: vec4
  ) {
    this.accent = copyColor(initialAccent, TEXT_PRIMARY)
    this.holdEvent.bind(() => this.onMeaningHoldElapsed())
    this.applyAccent()
  }

  /** The accent shown now (mid-tween included). */
  public currentAccent(): vec4 {
    return copyColor(this.accent, TEXT_PRIMARY)
  }

  // ─── Accent (one colour for the whole card) ───────────────────────────────

  /** Tween the card accent to `target` (sec <= 0 jumps). Finishes exactly on the target. */
  public tweenAccent(target: vec4, sec: number): void {
    if (this.accentCancel) {
      this.accentCancel()
      this.accentCancel = null
    }
    const to = copyColor(target, TEXT_PRIMARY)
    if (sec <= 0) {
      this.accent = to
      this.applyAccent()
      return
    }
    this.accentCancel = tweenColor(
      copyColor(this.accent, to),
      to,
      sec,
      (c: vec4) => {
        this.accent = c
        this.applyAccent()
      },
      () => {
        this.accentCancel = null
        this.accent = copyColor(to, to)
        this.applyAccent()
      }
    )
  }

  /** Paint every accent-driven cell from (accent, pulse). */
  private applyAccent(): void {
    const ui = this.ui
    const a = this.accent
    const s = this.pulseS
    setTextColor(ui.number.text, a)
    setTextColor(ui.space.text, a)
    setTextColor(ui.status.text.text, a)
    if (ui.status.dot) ui.status.dot.rect.backgroundColor = withAlpha(a, 1)
    ui.status.rect.rect.backgroundColor = withAlpha(a, PILL_FILL_ALPHA * (1 + s))
    ui.status.rect.rect.borderColor = withAlpha(a, PILL_EDGE_ALPHA)
    ui.squareFill.rect.backgroundColor = withAlpha(a, SQUARE_FILL_ALPHA + PULSE_SQUARE_GAIN * s)
    setFadeRight(ui.accentBar.rect, withAlpha(a, ACCENT_BAR_ALPHA))
    setGlassAccent(ui.shell.backing, a, 1 + PULSE_EDGE_GAIN * s)
    const k = s > 0 ? 1 + PULSE_SCALE_GAIN * s : 1
    ui.number.so.getTransform().setLocalScale(new vec3(k, k, k))
  }

  // ─── Verdict colour ───────────────────────────────────────────────────────

  public tweenVerdictColor(target: vec4, sec: number): void {
    this.cancelVerdictColor()
    const text = this.ui.verdict.text.text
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

  // ─── Pulse ────────────────────────────────────────────────────────────────

  /** One slow pulse of the accent (digit scale, glass edge, pill and square brighten). */
  public pulse(sec: number): void {
    this.cancelPulse()
    this.pulseCancel = tween01(
      sec,
      (t: number) => {
        this.pulseS = Math.sin(Math.PI * t)
        this.applyAccent()
      },
      () => {
        this.pulseCancel = null
        this.pulseS = 0
        this.applyAccent()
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
    if (this.pulseS !== 0) {
      this.pulseS = 0
      this.applyAccent()
    }
  }

  // ─── Meaning line hold + fade ─────────────────────────────────────────────

  /** Meaning line back to full opacity; fade it over fadeSec after holdSec. */
  public restartMeaningHold(holdSec: number, fadeSec: number): void {
    this.cancelMeaningFade()
    setTextColor(this.ui.meaning.text.text, TEXT_SECONDARY)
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
    const text = this.ui.meaning.text.text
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
