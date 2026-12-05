// Done criterion 5: Start again from anywhere returns to the empty square with no figures left over.
// Checked from feel mode at 4 per m², from the middle of the eye test, and from the summary card.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {answerRound, begin, expectFreshStart, goToEyeTest, press, ROUNDS, waitSettled} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone5Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)
    await begin(it)

    // 1. Feel mode at 4 per m².
    let s = await waitSettled()
    let guard = 0
    while (s.density < 4 && guard++ < 3) s = await press(it, "MorePeopleButton")
    expect(s.density).toBe(4)
    await press(it, "StartAgainButton")
    await expectFreshStart("feel at 4")

    // 2. Mid eye test: round 2, before answering.
    s = await goToEyeTest(it)
    await answerRound(it, true)
    s = await press(it, "NextButton")
    expect(s.eyeRound).toBe(2)
    await press(it, "StartAgainButton")
    await expectFreshStart("mid eye test")

    // 3. The summary card.
    s = await goToEyeTest(it)
    for (let round = 1; round <= ROUNDS; round++) {
      await answerRound(it, true)
      s = await press(it, "NextButton")
    }
    expect(s.mode).toBe("summary")
    await press(it, "SummaryStartAgainButton")
    await expectFreshStart("summary")
  }
}
