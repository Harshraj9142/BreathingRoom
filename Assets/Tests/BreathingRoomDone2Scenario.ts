// Done criterion 2: at 6 per m² the card turns danger colour and reads "Jammed so tight you can no
// longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm
// to my eyes (snapshot, plus an independent pass over the live Figure_* transforms).
// Also checks the veil: the card window passes through some figures, never all, so the card in
// front stays readable. Then the crowd wave: a push runs across the crowd, the card names it with
// its source, and the leaning people (measured from their live tilt) stay 25 cm from the eyes.
// Last, touch: the simulated right hand reaches into the nearest person ahead, who lights up, and
// goes dark again once the hand is gone.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {LeafHandInteractor} from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor"
import {HandInputData} from "InteractionKit.lspkg/Providers/HandInputData/HandInputData"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {CLEARANCE_MIN_CM} from "../Scripts/BreathingRoomGeometry"
import {LEVELS} from "../Scripts/CrowdLayout"
import {WAVE_LINE, WAVE_SOURCE} from "../Scripts/BreathingRoomState"
import {
  begin,
  enabledChildren,
  enabledFigures,
  eyeInLayout,
  main,
  measuredMinClearanceCm,
  press,
  snap,
  text,
  textComponent,
  waitFor,
  waitSettled
} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone2Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)
    await begin(it)

    let s = await waitSettled()
    let guard = 0
    while (s.density < 6 && guard++ < 4) s = await press(it, "MorePeopleButton")
    expect(s.density).toBe(6)
    await sleep(450) // colour changes animate over 400 ms
    s = await waitSettled()
    print("[LEAF] Done2 at 6: " + JSON.stringify(s))

    // The heartbeat has come in (it is silent below 3 per m²).
    expect(s.heartbeat > 0).toBe(true)

    // Danger colour on the number.
    expect(s.tone).toBe("danger")
    const c = textComponent("LevelNumberText").textFill.color
    const danger = main().dangerColor
    expect(Math.abs(c.x - danger.x) < 0.02).toBe(true)
    expect(Math.abs(c.y - danger.y) < 0.02).toBe(true)
    expect(Math.abs(c.z - danger.z) < 0.02).toBe(true)

    // The meaning line, shown (it fades only 6 s after the change).
    const meaning = textComponent("LevelMeaningText")
    expect(meaning.text).toBe(LEVELS[3].line)
    expect(meaning.text).toBe("Jammed so tight you can no longer choose where you go.")
    expect(meaning.textFill.color.w > 0.5).toBe(true)

    // Six tiles in the count square.
    expect(s.tilesShown).toBe(6)
    expect(enabledChildren("CountSquare", "CountTile_").length).toBe(6)

    // 25 cm clearance: the snapshot, then the live transforms.
    expect(s.minEyeClearanceCm >= CLEARANCE_MIN_CM).toBe(true)
    const figs = enabledFigures()
    expect(figs.length).toBe(s.activeFigures)
    const m = measuredMinClearanceCm()
    print(
      "[LEAF] Done2 clearance: snapshot " + s.minEyeClearanceCm.toFixed(1) + " cm, transforms " + m.cm.toFixed(1) +
        " cm (" + m.name + "), figures " + figs.length
    )
    expect(m.cm >= CLEARANCE_MIN_CM).toBe(true)

    // The card stays readable: the people standing between the eyes and the card are ghosted.
    print("[LEAF] Done2 veiled figures: " + s.veiledFigures + " of " + s.activeFigures)
    expect(s.veiledFigures > 0).toBe(true)
    expect(s.veiledFigures < s.activeFigures).toBe(true)

    // The crowd wave (first push 7 s after the crowd settles).
    expect(s.wavesStarted).toBe(0)
    s = await waitFor((x) => x.waving, "the crowd wave", 15000)
    expect(s.wavesStarted).toBe(1)
    expect(text("LevelMeaningText")).toBe(WAVE_LINE)
    expect(text("LevelSourceText")).toBe(WAVE_SOURCE)
    let worstSnap = 9999
    let worstLive = 9999
    let maxLean = 0
    for (let i = 0; i < 25 && snap().waving; i++) {
      worstSnap = Math.min(worstSnap, snap().minEyeClearanceCm)
      worstLive = Math.min(worstLive, measuredMinClearanceCm().cm)
      for (const f of enabledFigures()) maxLean = Math.max(maxLean, f.leanRad)
      await sleep(150)
    }
    print(
      "[LEAF] Done2 wave: max lean " + ((maxLean * 180) / Math.PI).toFixed(1) + " deg, clearance snapshot " +
        worstSnap.toFixed(1) + " cm, transforms " + worstLive.toFixed(1) + " cm"
    )
    expect(maxLean > (1 * Math.PI) / 180).toBe(true)
    expect(worstSnap >= CLEARANCE_MIN_CM).toBe(true)
    expect(worstLive >= CLEARANCE_MIN_CM).toBe(true)

    // Touch: reach forward into someone ahead, the way an arm goes out: just below the gaze (about
    // 15° down), where the simulated hand is in view and so tracked. The nearest person whose
    // touch zone (half to full height) holds that point.
    await waitFor((x) => !x.waving, "the wave to pass", 15000)
    const eye = eyeInLayout()
    const stage = findSceneObjectByName("BreathingRoomStage").getTransform()
    const scaleY = stage.getWorldScale().y
    let pick: {name: string; d: number; y: number} | null = null
    for (const f of enabledFigures()) {
      const ahead = f.z - eye.z
      if (ahead <= 0 || Math.abs(f.x - eye.x) > 0.25 * ahead) continue
      const d = Math.sqrt((f.x - eye.x) * (f.x - eye.x) + ahead * ahead)
      const y = eye.y - d * Math.tan((15 * Math.PI) / 180) // height in layout cm, feet at 0
      if (y < 0.6 * f.heightCm || y > 0.95 * f.heightCm) continue
      if (!pick || d < pick.d) pick = {name: f.name, d, y}
    }
    expect(pick !== null).toBe(true)
    const feet = findSceneObjectByName(pick.name).getTransform().getWorldPosition()
    const up = stage.getWorldRotation().multiplyVec3(vec3.up())
    const target = feet.add(up.uniformScale(pick.y * scaleY))
    const before = snap().touches
    const right = LeafHandInteractor.get("right")
    await right.hand.setPosition(target, 400)
    await sleep(300)
    const tracked = HandInputData.getInstance().getHand("right")
    print(
      "[LEAF] Done2 touch: " + pick.name + " at " + pick.d.toFixed(0) + " cm, hand at " + pick.y.toFixed(0) +
        " cm, hand tracked " + tracked.isTracked()
    )
    s = await waitFor((x) => x.touched > 0, "a touch", 3000)
    expect(s.touches > before).toBe(true)
    await right.hand.hide(400)
    s = await waitFor((x) => x.touched === 0, "the touch to end", 3000)
    expect(s.touched).toBe(0)
  }
}
