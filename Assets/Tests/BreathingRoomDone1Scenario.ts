// Done criterion 1: at start I stand in an empty square with a 1 m square outlined on the floor ahead
// and a card reading "1 / m²". Pinching More people steps to 2, 4 and 6, and the number of people
// inside the square always equals the number on the card.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {enabled, press, text, waitSettled} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone1Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)

    let s = await press(it, "StartAgainButton")
    expect(s.mode).toBe("feel")
    expect(s.density).toBe(1)
    expect(text("LevelNumberText")).toBe("1 / m²")
    expect(enabled("CountSquare")).toBe(true)
    expect(s.countSquareExpected).toBe(1)
    expect(s.countSquareMeasured).toBe(1)
    print("[LEAF] Done1 level 1: " + JSON.stringify(s))

    for (const d of [2, 4, 6]) {
      s = await press(it, "MorePeopleButton")
      print("[LEAF] Done1 level " + d + ": " + JSON.stringify(s))
      expect(s.density).toBe(d)
      expect(s.numberText).toBe(d + " / m²")
      expect(text("LevelNumberText")).toBe(d + " / m²")
      expect(s.countSquareExpected).toBe(d)
      expect(s.countSquareMeasured).toBe(d)
    }
    await waitSettled()
  }
}
