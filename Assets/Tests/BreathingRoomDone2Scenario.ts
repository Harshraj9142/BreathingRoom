// Done criterion 2: at 6 per m² the card turns danger colour and reads "Jammed so tight you can no
// longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm
// to my eyes (snapshot, plus an independent pass over the live Figure_* transforms).
// Also checks the veil: some figures, never all, are ghosted so the card in front stays readable.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {CLEARANCE_MIN_CM} from "../Scripts/BreathingRoomGeometry"
import {LEVELS} from "../Scripts/CrowdLayout"
import {
  enabledChildren,
  enabledFigures,
  main,
  measuredMinClearanceCm,
  press,
  textComponent,
  waitSettled
} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone2Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)

    let s = await waitSettled()
    let guard = 0
    while (s.density < 6 && guard++ < 4) s = await press(it, "MorePeopleButton")
    expect(s.density).toBe(6)
    await sleep(450) // colour changes animate over 400 ms
    s = await waitSettled()
    print("[LEAF] Done2 at 6: " + JSON.stringify(s))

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
  }
}
