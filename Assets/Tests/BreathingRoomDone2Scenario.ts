// Done criterion 2: at 6 per m² the card turns danger colour and reads "Jammed so tight you can no
// longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm
// to my eyes (snapshot, plus an independent pass over the live Figure_* transforms).
// Also checks the veil: the card window passes through some figures, never all, so the card in
// front stays readable. Then the crowd wave: a push runs across the crowd, the card names it with
// its source, and the leaning people (measured from their live tilt) stay 25 cm from the eyes.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {CLEARANCE_MIN_CM} from "../Scripts/BreathingRoomGeometry"
import {LEVELS} from "../Scripts/CrowdLayout"
import {WAVE_LINE, WAVE_SOURCE} from "../Scripts/BreathingRoomState"
import {
  begin,
  enabledChildren,
  enabledFigures,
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
  }
}
