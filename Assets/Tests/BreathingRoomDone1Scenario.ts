// Done criterion 1: at start an intro card ("Breathing Room", Begin) in an empty room; Begin brings
// the 1 per m² crowd, a 1 m square outlined on the floor ahead and a card reading "1 / m²". Pinching More people steps to 2, 4 and 6, and the number of people
// inside the square always equals the number on the card.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {spacePerPersonM2, spaceText, statusText} from "../Scripts/BreathingRoomState"
import {begin, enabled, press, text, waitSettled} from "./BreathingRoomLeafHelpers"

@component
export class BreathingRoomDone1Scenario extends Scenario {
  async run(): Promise<void> {
    const it = new DefaultLeafInteractor()
    await sleep(1500)

    // Intro: title, line, stay-put line and Begin; no crowd, no count square, no Start again yet.
    let s = await waitSettled()
    print("[LEAF] Done1 intro: " + JSON.stringify(s))
    expect(s.intro).toBe(true)
    expect(text("IntroTitleText")).toBe("Breathing Room")
    expect(text("LevelMeaningText")).toBe("Feel a crowd build from 1 to 6 people per m², then test your eye.")
    expect(text("EyeTestDetailText")).toBe("Stay put: the crowd comes to you.")
    expect(text("LevelSourceText")).toBe("Source: G. Keith Still")
    expect(enabled("BeginButton")).toBe(true)
    expect(enabled("StartAgainButton")).toBe(false)
    expect(enabled("MorePeopleButton")).toBe(false)
    expect(enabled("CountSquare")).toBe(false)
    expect(s.activeFigures).toBe(0)

    s = await begin(it)
    expect(enabled("IntroTitleText")).toBe(false)
    expect(enabled("BeginButton")).toBe(false)
    expect(s.activeFigures).toBe(s.expectedFigures)

    // Start again never brings the intro back.
    s = await press(it, "StartAgainButton")
    expect(s.intro).toBe(false)
    expect(s.mode).toBe("feel")
    expect(s.density).toBe(1)
    // v2 card: the density is a big digit with its unit beside it, under the status pill.
    expect(text("LevelNumberText")).toBe("1")
    expect(text("LevelUnitText")).toBe("people\nper m²")
    expect(text("LevelStatusText")).toBe("SAFE")
    expect(text("LevelSpaceText")).toBe("Breathing room: 1 m²")
    expect(enabled("CountSquare")).toBe(true)
    expect(s.countSquareExpected).toBe(1)
    expect(s.countSquareMeasured).toBe(1)
    print("[LEAF] Done1 level 1: " + JSON.stringify(s))

    for (const d of [2, 4, 6]) {
      s = await press(it, "MorePeopleButton")
      print("[LEAF] Done1 level " + d + ": " + JSON.stringify(s))
      expect(s.density).toBe(d)
      expect(s.numberText).toBe(d + " / m²")
      expect(text("LevelNumberText")).toBe(String(d))
      expect(text("LevelStatusText")).toBe(statusText(d))
      expect(s.countSquareExpected).toBe(d)
      expect(s.countSquareMeasured).toBe(d)
      await sleep(800) // the breathing-room number runs to its new value over 0.7 s
      expect(text("LevelSpaceText")).toBe(spaceText(spacePerPersonM2(d)))
    }
    await waitSettled()
  }
}
