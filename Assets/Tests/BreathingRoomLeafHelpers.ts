// BreathingRoomLeafHelpers.ts - shared reads and presses for the Breathing Room LEAF scenarios.
//
// State comes from BreathingRoomMain.current.getTestSnapshot(); on-screen text from Component.Text
// by SceneObject name; figure checks from the live Figure_* transforms (independent of the snapshot).
// Every press waits for snapshot.settled, then PRESS_GAP_MS, because UIKitHelpers ignores a press
// that starts within REPEAT_GAP_SEC (0.75 s) of the last one or REVEAL_ARM_SEC (0.5 s) of a button
// appearing.

import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {correctAnswer} from "../Scripts/CrowdLayout"
import type {Answer} from "../Scripts/CrowdLayout"
import {FIGURE, figureClearanceCm, fromStageLocal} from "../Scripts/BreathingRoomGeometry"
import {leanReachCm} from "../Scripts/BreathingRoomCrowdMotion"
import type {Eye} from "../Scripts/BreathingRoomGeometry"
import {BreathingRoomMain} from "../Scripts/BreathingRoomMain"
import type {BreathingRoomSnapshot} from "../Scripts/BreathingRoomSceneContracts"

export const PRESS_GAP_MS = 900
export const SETTLE_TIMEOUT_MS = 12000
export const ROUNDS = 5

export function main(): BreathingRoomMain {
  const m = BreathingRoomMain.current
  if (!m) throw new Error("BreathingRoomMain.current is not set")
  return m
}

export function snap(): BreathingRoomSnapshot {
  return main().getTestSnapshot()
}

export async function waitFor(
  pred: (s: BreathingRoomSnapshot) => boolean,
  what: string,
  timeoutMs: number = SETTLE_TIMEOUT_MS
): Promise<BreathingRoomSnapshot> {
  const start = getTime()
  for (;;) {
    const s = snap()
    if (pred(s)) return s
    if ((getTime() - start) * 1000 > timeoutMs) {
      throw new Error("Timed out after " + timeoutMs + " ms waiting for " + what + "; last snapshot " + JSON.stringify(s))
    }
    await sleep(50)
  }
}

export function waitSettled(): Promise<BreathingRoomSnapshot> {
  return waitFor((s) => s.settled, "snapshot.settled")
}

/** Wait until settled and quiet, pinch `name`, then (unless settle is false) wait until settled again. */
export async function press(
  interactor: DefaultLeafInteractor,
  name: string,
  settle: boolean = true
): Promise<BreathingRoomSnapshot> {
  await waitSettled()
  await sleep(PRESS_GAP_MS)
  const target = findInteractableByName(name, undefined, true)
  if (!target) throw new Error('Button "' + name + '" not found or not enabled')
  await interactor.trigger(target)
  await sleep(100)
  return settle ? waitSettled() : snap()
}

export function textComponent(name: string): Text {
  const so = findSceneObjectByName(name)
  if (!so) throw new Error('Scene object "' + name + '" not found')
  const t = so.getComponent("Component.Text") as Text
  if (!t) throw new Error('"' + name + '" has no Component.Text')
  return t
}

export function text(name: string): string {
  return textComponent(name).text
}

export function enabled(name: string): boolean {
  const so = findSceneObjectByName(name)
  return !!so && so.isEnabledInHierarchy
}

/** Enabled children of `parentName` whose names start with `prefix`. */
export function enabledChildren(parentName: string, prefix: string): SceneObject[] {
  const parent = findSceneObjectByName(parentName)
  if (!parent) throw new Error('Scene object "' + parentName + '" not found')
  const out: SceneObject[] = []
  for (let i = 0; i < parent.getChildrenCount(); i++) {
    const c = parent.getChild(i)
    if (c.enabled && c.name.indexOf(prefix) === 0) out.push(c)
  }
  return out
}

export interface FigureReading {
  name: string
  x: number // layout frame, cm (x right, z ahead of the user)
  z: number
  heightCm: number
  leanRad: number // tilt of the figure's up axis from the stage's up (the crowd wave)
}

function stageInverse(): mat4 {
  const stage = findSceneObjectByName("BreathingRoomStage")
  if (!stage) throw new Error('Scene object "BreathingRoomStage" not found')
  return stage.getTransform().getInvertedWorldTransform()
}

/** Every enabled Figure_* read straight from its transform, in the layout frame. */
export function enabledFigures(): FigureReading[] {
  const stage = findSceneObjectByName("BreathingRoomStage")
  if (!stage) throw new Error('Scene object "BreathingRoomStage" not found')
  const inv = stageInverse()
  const stageScaleY = stage.getTransform().getWorldScale().y
  const stageUp = stage.getTransform().getWorldRotation().multiplyVec3(vec3.up())
  return enabledChildren("CrowdFigures", "Figure_").map((so) => {
    const tr = so.getTransform()
    const p = inv.multiplyPoint(tr.getWorldPosition())
    const l = fromStageLocal(p.x, p.z)
    const up = tr.getWorldRotation().multiplyVec3(vec3.up())
    const leanRad = Math.acos(Math.max(-1, Math.min(1, up.dot(stageUp))))
    return {name: so.name, x: l.x, z: l.z, heightCm: (tr.getWorldScale().y / stageScaleY) * FIGURE.baseHeightCm, leanRad}
  })
}

/** The camera in the layout frame, read from the Camera Object's transform. */
export function eyeInLayout(): Eye {
  const cam = findSceneObjectByName("Camera Object")
  if (!cam) throw new Error('Scene object "Camera Object" not found')
  const p = stageInverse().multiplyPoint(cam.getTransform().getWorldPosition())
  const l = fromStageLocal(p.x, p.z)
  return {x: l.x, y: p.y, z: l.z}
}

/**
 * Smallest eye-to-figure clearance over the live transforms (Geometry.figureClearanceCm), with a
 * leaning figure taken at its worst: the lean's full reach straight towards the eye.
 */
export function measuredMinClearanceCm(): {cm: number; name: string} {
  const eye = eyeInLayout()
  let best = {cm: 9999, name: ""}
  for (const f of enabledFigures()) {
    const c = figureClearanceCm(eye, {x: f.x, z: f.z}, f.heightCm) - leanReachCm(f.leanRad, f.heightCm)
    if (c < best.cm) best = {cm: c, name: f.name}
  }
  return best
}

export function wrongAnswer(a: Answer): Answer {
  return a === "Safe" ? "Danger" : "Safe"
}

/** First start shows the intro card: pinch Begin for the 1 per m² crowd. Returns the settled feel state. */
export async function begin(it: DefaultLeafInteractor): Promise<BreathingRoomSnapshot> {
  const s = await waitSettled()
  if (!s.intro) return s
  const after = await press(it, "BeginButton")
  expect(after.intro).toBe(false)
  expect(after.mode).toBe("feel")
  expect(after.density).toBe(1)
  return after
}

/** From feel mode at any level: More people up to 6, then Test my eye. Returns the settled round 1. */
export async function goToEyeTest(it: DefaultLeafInteractor): Promise<BreathingRoomSnapshot> {
  let s = await waitSettled()
  let guard = 0
  while (s.density < 6 && guard++ < 4) s = await press(it, "MorePeopleButton")
  expect(s.density).toBe(6)
  s = await press(it, "TestMyEyeButton")
  expect(s.mode).toBe("eyeTest")
  expect(s.eyeRound).toBe(1)
  return s
}

/** Answer the current round (right or deliberately wrong) and check the verdict. Returns the settled state. */
export async function answerRound(it: DefaultLeafInteractor, beRight: boolean): Promise<BreathingRoomSnapshot> {
  const before = await waitSettled()
  expect(before.eyePhase).toBe("asking")
  const right = correctAnswer(before.eyeDensity)
  const pick = beRight ? right : wrongAnswer(right)
  const s = await press(it, pick + "Button")
  expect(s.eyePhase).toBe("revealed")
  expect(s.lastCorrect).toBe(beRight)
  expect(s.score).toBe(before.score + (beRight ? 1 : 0))
  expect(text("EyeTestVerdictText")).toBe(beRight ? "Right" : "Not quite")
  expect(text("EyeTestDetailText")).toBe("That was " + before.eyeDensity + " per m²: " + right + ".")
  return s
}

/** The state Start again must leave behind, from anywhere. */
export async function expectFreshStart(where: string): Promise<void> {
  const s = await waitSettled()
  print("[LEAF] after Start again from " + where + ": " + JSON.stringify(s))
  expect(s.intro).toBe(false) // the intro shows on the first start only
  expect(s.mode).toBe("feel")
  expect(s.density).toBe(1)
  expect(text("LevelNumberText")).toBe("1") // the v2 card's density digit ("people per m²" beside it)
  expect(s.activeFigures).toBe(s.expectedFigures)
  expect(s.leavingFigures).toBe(0)
  expect(enabledFigures().length).toBe(s.expectedFigures)
  expect(s.answersVisible).toBe(false)
  expect(s.summaryVisible).toBe(false)
  expect(s.cardVisible).toBe(true)
  expect(s.countSquareMeasured).toBe(1)
  expect(enabled("BarrierLine")).toBe(false)
}
