// Done criterion 3: pinching Test my eye clears the crowd around me and shows a crowd 3 m ahead.
// Pinching Safe, Rising or Danger says whether I was right, and lights up the heads in one 1 m
// square one by one.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {correctAnswer} from "../Scripts/CrowdLayout"
import {begin, enabled, enabledChildren, enabledFigures, goToEyeTest, press, snap, text, waitSettled} from "./BreathingRoomLeafHelpers"

const EYE_TEST_NEAR_EDGE_CM = 300

@component
export class BreathingRoomDone3Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)
    await begin(it)

    let s = await goToEyeTest(it)
    print("[LEAF] Done3 round 1: " + JSON.stringify(s))
    const d = s.eyeDensity
    expect(d >= 1 && d <= 6).toBe(true)

    // The crowd around me is gone; only the eye-test crowd remains, all of it 3 m or more ahead.
    expect(s.leavingFigures).toBe(0)
    expect(s.activeFigures).toBe(9 * d)
    expect(s.expectedFigures).toBe(9 * d)
    const figs = enabledFigures()
    expect(figs.length).toBe(9 * d)
    let nearest = 99999
    for (const f of figs) nearest = Math.min(nearest, f.z)
    print("[LEAF] Done3 nearest eye-test figure: " + nearest.toFixed(1) + " cm ahead, " + figs.length + " figures")
    expect(nearest >= EYE_TEST_NEAR_EDGE_CM).toBe(true)
    expect(enabled("BarrierLine")).toBe(true)
    expect(s.answersVisible).toBe(true)

    // Answer (correctly), then sample the reveal: heads light one at a time.
    const answer = correctAnswer(d)
    await press(it, answer + "Button", false)
    const seen: number[] = []
    const start = getTime()
    for (;;) {
      const r = snap()
      if (seen.length === 0 || seen[seen.length - 1] !== r.headsLit) seen.push(r.headsLit)
      if (r.settled && r.eyePhase === "revealed") break
      if (getTime() - start > 10) throw new Error("reveal did not finish in 10 s; heads seen " + JSON.stringify(seen))
      await sleep(40)
    }
    const revealSec = getTime() - start
    s = await waitSettled()
    print("[LEAF] Done3 heads lit sequence " + JSON.stringify(seen) + " over " + revealSec.toFixed(2) + " s; " + JSON.stringify(s))

    expect(s.headsTotal).toBe(d)
    expect(s.heartbeat).toBe(0) // no heartbeat in the eye test: it would give the answer away
    expect(seen[seen.length - 1]).toBe(d)
    for (let i = 1; i < seen.length; i++) expect(seen[i] - seen[i - 1]).toBe(1)
    // Every head from the first observed one to d was seen on its own.
    expect(seen.length >= d).toBe(true)

    // Count-along: one number over each lit head, 1 to d.
    const counts = enabledChildren("CrowdFigures", "HeadCount_")
    const labels = counts.map((c) => (c.getComponent("Component.Text") as Text).text).sort((a, b) => Number(a) - Number(b))
    print("[LEAF] Done3 count-along numbers " + JSON.stringify(labels))
    expect(labels.length).toBe(d)
    for (let i = 0; i < labels.length; i++) expect(labels[i]).toBe(String(i + 1))

    // The verdict matches correctAnswer(d).
    expect(s.lastCorrect).toBe(true)
    expect(text("EyeTestVerdictText")).toBe("Right")
    expect(text("EyeTestDetailText")).toBe("That was " + d + " per m²: " + answer + ".")
    expect(enabled("NextButton")).toBe(true)
  }
}
