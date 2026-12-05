// Done criterion 4: after five answers, a summary card shows my score and the rule
// "Above 4 per m²: stop people coming in."
// Rounds 1, 3 and 5 are answered right and 2 and 4 wrong, so the score must read "3 of 5 right",
// the review chips must read right / missed / right / missed / right under each round's density,
// and the best-score line must name this device's best (stored between runs).

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {answerRound, begin, enabled, goToEyeTest, press, ROUNDS, text} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone4Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)
    await begin(it)

    let s = await goToEyeTest(it)
    const score0 = s.score
    let right = 0
    const densities: number[] = []
    for (let round = 1; round <= ROUNDS; round++) {
      expect(s.eyeRound).toBe(round)
      expect(text("EyeTestRoundText")).toBe("Round " + round + " of " + ROUNDS)
      const beRight = round % 2 === 1
      s = await answerRound(it, beRight)
      densities.push(s.eyeDensity)
      if (beRight) right++
      print("[LEAF] Done4 round " + round + " density " + s.eyeDensity + " right=" + beRight + " score=" + s.score)
      s = await press(it, "NextButton")
    }

    print("[LEAF] Done4 summary: " + JSON.stringify(s))
    expect(s.mode).toBe("summary")
    expect(s.summaryVisible).toBe(true)
    expect(s.answersVisible).toBe(false)
    expect(s.cardVisible).toBe(false)
    expect(s.activeFigures).toBe(0)
    expect(enabled("SummaryStartAgainButton")).toBe(true)

    // The card breaks each line in two on purpose; the words must be exactly the rule.
    const oneLine = (t: string) => t.replace(/\s+/g, " ")
    expect(oneLine(text("SummaryRuleText"))).toBe("Above 4 per m²: stop people coming in.")
    expect(oneLine(text("SummaryTipText"))).toBe("Count the heads in one square metre.")
    const score = text("SummaryScoreText")
    expect(/^[0-5] of 5 right$/.test(score)).toBe(true)
    expect(s.score - score0).toBe(right)
    expect(score).toBe(s.score + " of 5 right")
    expect(score).toBe("3 of 5 right")

    // Review chips: one per round, in order; the sixth slot stays hidden.
    for (let round = 1; round <= ROUNDS; round++) {
      const word = round % 2 === 1 ? "right" : "missed"
      expect(text("SummaryRound" + round)).toBe(densities[round - 1] + " / m²\n" + word)
      expect(enabled("SummaryRound" + round)).toBe(true)
    }
    expect(enabled("SummaryRound6")).toBe(false)
    // Best score: the stored best may come from earlier runs, so only the form and the floor.
    const best = text("SummaryBestText")
    print("[LEAF] Done4 best line: " + best)
    const m = /^(New best|Best so far): ([0-5]) of 5$/.exec(best)
    expect(m !== null).toBe(true)
    if (m) expect(Number(m[2]) >= 3).toBe(true)
  }
}
