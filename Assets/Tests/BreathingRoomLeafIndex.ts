// BreathingRoomLeafIndex.ts - registers one LEAF scenario per done criterion in devpost/design-brief.md.

import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {BreathingRoomDone1Scenario} from "./BreathingRoomDone1Scenario"
import {BreathingRoomDone2Scenario} from "./BreathingRoomDone2Scenario"
import {BreathingRoomDone3Scenario} from "./BreathingRoomDone3Scenario"
import {BreathingRoomDone4Scenario} from "./BreathingRoomDone4Scenario"
import {BreathingRoomDone5Scenario} from "./BreathingRoomDone5Scenario"

@component
export class BreathingRoomLeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "done-1-levels-and-count-square", typename: BreathingRoomDone1Scenario.getTypeName()},
    {id: "done-2-danger-at-6", typename: BreathingRoomDone2Scenario.getTypeName()},
    {id: "done-3-eye-test-reveal", typename: BreathingRoomDone3Scenario.getTypeName()},
    {id: "done-4-summary", typename: BreathingRoomDone4Scenario.getTypeName()},
    {id: "done-5-start-again", typename: BreathingRoomDone5Scenario.getTypeName()}
  ]
}
