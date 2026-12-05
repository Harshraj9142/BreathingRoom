# Breathing Room

A Snap Spectacles Lens that lets you stand inside a life-size virtual crowd at 1, 2, 4 and 6 people
per square metre, then tests whether you can judge crowd density by eye.

Built for the Devpost hackathon "Learn AR with SPECS" with Lens Studio 5.25.1, the Lens Studio MCP
server and CLAD (Claude Code with the `ls-clad` plugin).

![6 people per square metre, seen from inside the crowd](devpost/captures/feel-6-per-m2.png)

## For judges

**The idea.** Crowd crushes happen when density rises past a point that is hard to see from inside.
Crowd-safety guidance uses people per square metre, but "5 per m²" means little as a number. On
glasses you can stand in it: people fill in around you at real size, a 1 m square on the floor
always holds exactly as many people as the card says, and at 6 per m² you turn your head and there
is nowhere to step. Then a five-round eye test asks you to judge a crowd 3 m away.

**Who it is for.** Festival volunteers, event stewards and anyone who goes to big crowds.

**Try it (about 3 minutes).**

1. Open `BreathingRoom.esproj` in Lens Studio 5.25.1 and use the Preview panel (Spectacles).
2. Pinch **Begin**. You stand in a crowd at 1 per m².
3. Pinch **More people** three times: 2, 4, then 6 per m². Wait about 7 seconds at 6 to see a slight
   push run through the crowd. Reach out with an open hand: anyone your hand goes into lights up.
4. Pinch **Test my eye** and answer five rounds with **Safe**, **Rising** or **Danger**.
5. The summary shows your score, each round, and your best score on this device.

**Video:** _link added at submission._

## What you see

| Intro | Feel mode at 6 per m² |
|---|---|
| ![Intro card](devpost/captures/intro.png) | ![Level card at 6 per m²](devpost/captures/feel-6-per-m2.png) |

| Eye test | Summary |
|---|---|
| ![Eye-test reveal: the lit heads counted 1 to 4](devpost/captures/eye-test-count.png) | ![Summary card](devpost/captures/summary.png) |

- **Intro.** An empty room, what the Lens does, and one rule: stay put, the crowd comes to you.
- **Feel mode.** Each pinch fills in people, far to near: each one steps in towards you, so the
  crowd closes in. The card shows the density, what it means and its source, a `1 2 4 6` scale with
  your level lit, and your breathing room, the floor space each person has, which runs down from
  1 m² to 0.17 m². The floor square splits into one tile per person, with an oval for the space one
  standing adult takes. A crowd murmur gets louder with density, so you notice the people behind
  you.
- **People who seem alive.** They sway, drift and now and then look aside. At 1 per m² they look
  around freely; at 6 per m² there is no room left to turn.
- **6 per m².** The card turns red and pulses once. After a few seconds a sideways push crosses the
  crowd, each person leaning as it passes, and it comes again after every 12-second pause.
- **Reach out.** Put your hand out in the crowd and whoever it goes into lights up in the level
  colour with a soft tick, then fades back a moment after your hand leaves. At 6 per m² an arm
  stretched to the second row passes through the person in front too, so two people light at once.

![Reaching into the crowd at 6 per m²: the two people the arm passes through light up](devpost/captures/touch-6-per-m2.png)

- **Eye test.** You stand behind a line on the floor; a crowd stands 3 m ahead. After you answer,
  one square metre lights up and its heads light one by one, each with a number over it (1, 2,
  3 ...), so you see how to count. A number that would land on one already shown steps to the
  side, so they stay readable even when the rows stand right behind each other. Then the card
  gives the true density.
- **Summary.** Score, one chip per round (density, right or missed, popping in one by one), your
  best score, and the rule "Above 4 per m²: stop people coming in."

## Where every number comes from

Every number on screen has a source line under it. All thresholds come from crowd scientist
G. Keith Still. Other researchers draw the lines differently (John Fruin's level-of-service scheme,
for example); this Lens uses Still's figures throughout so that the cards agree with each other.

| On screen | Source |
|---|---|
| 2 per m²: "Busy. Events are typically assessed at 2 per m²." | G. Keith Still, Static crowd density (UK event guidance): https://gkstill.com/Support/crowd-density/CrowdDensity-1.html |
| 4 per m²: "Above 4 per m²: significant risk of crushes and falls." | G. Keith Still, PhD chapter 2 (2011 update): https://gkstill.com/CV/PhD/Chapter2.html |
| 6 per m²: "Jammed so tight you can no longer choose where you go." | Guardian graphic "Risk of accidents in a moving crowd", credited to Keith Still and the Fire Safety Engineering Group, University of Greenwich: https://interactive.guim.co.uk/uploader/embed/2015/10/hajj_risk-zip/giv-31114SO37WRcmf93V/ |
| 6 per m² push: "Packed this tight, one slight push moves everyone." | G. Keith Still interviewed by NPR, 10 Nov 2021: https://www.npr.org/2021/11/10/1054428087/after-astroworld-a-crowd-scientist-explains-the-deadly-dynamics-of-crowd-surges |
| Eye-test bands: Safe up to 2, Rising 3 to 4, Danger 5 or more | G. Keith Still: 5 per m² "should be the UPPER limit for standing/viewing spaces": https://gkstill.com/Support/crowd-density/CrowdDensity-1.html |
| Summary rule: "Above 4 per m²: stop people coming in." | G. Keith Still, as above |

## How it is built

- **Crowd layout** (`Assets/Scripts/CrowdLayout.ts`, `BreathingRoomGeometry.ts`): a grid per
  density with one slot kept for you, so the people in your own square metre are the density minus
  one. The floor square is placed on the grid so it always holds exactly that many people. Heights
  are capped so that no figure comes closer than 25 cm to your eyes (plus a 4 cm margin for sway
  and mesh tolerance).
- **People** (`BreathingRoomFigureMesh.ts`): built in code with MeshBuilder, not imported models.
  16 looks (two builds, trousers, skirt or kurta, three hair lengths, at least four skin tones),
  140 to 190 cm tall, faceless on purpose. Three levels of detail (at most 1500, 760 and 320
  triangles) by nearness, so the about 215 people at 6 per m² stay under about 160k triangles.
- **Figure shader** (`Assets/Materials/BreathingRoomFigure.graphShader`): vertex colours, a soft
  rim, and a "card window": a person standing between your eyes and the card is cut away where they
  cover it and feathered back in at its edge, so the card stays readable on an additive display
  without a dark backing plate.
- **Motion** (`BreathingRoomCrowdMotion.ts`): people step in from 40 cm further away (never
  nearer), with two small footfalls. Idle turning is a slow drift plus an occasional look aside,
  up to 35° at 1 per m² and 3° at 6 per m². Turning about their own axis never changes anyone's
  clearance, because the clearance model is round about that axis.
- **The push at 6 per m²** (`BreathingRoomCrowdMotion.ts`): a smooth bump travels at 140 cm/s; each
  person leans at most 5°, and less if a lean would bring them inside the 25 cm clearance (the lean
  is held to the chord the slack allows).
- **Touch** (`BreathingRoomCrowdController.ts`, `touchesFigure` in `BreathingRoomGeometry.ts`): the
  index and middle fingertips and the middle knuckle of each tracked hand (InteractionKit
  `HandInputData`) are tested against the people within 130 cm: inside a 20 cm radius of their
  axis, between half and full height. A pinching hand is pressing a button, so it is skipped.
- **UI**: UIKit 4.0 and InteractionKit 4.0, built in TypeScript (`*UI.ts`, `UIKitHelpers.ts`).
  Light text on faint plates, because dark colours are see-through on Spectacles.
- **Best score**: one number per round count in persistent storage. Nothing about the user is
  stored.

## Tests

- `npm test`: 54 Node tests of the pure modules (layout counts, clearance, the lean limit, the mesh
  budget, winding and footprint, the step-in and idle-turn motion, the touch test, where the count-along numbers go, the state machine and every
  on-screen string).
- LEAF, in Lens Studio's LEAF panel: five scenarios, one per done criterion in
  `devpost/design-brief.md`. They pinch the real buttons and read the live scene: the count square
  holds the right number at every level, no figure comes inside 25 cm of the eyes (28.7 cm measured
  at worst, during the push), a simulated hand reaching into someone lights them and they go dark
  when it leaves, the eye test lights the right heads and numbers them 1 to n, the summary shows
  every round, and Start again leaves no figure behind.

## How it was made with Claude

1. `plan-lens` turned the answers in `devpost/plan-lens-answers.md` into `devpost/design-brief.md`.
2. CLAD built the Lens from that brief through the Lens Studio MCP server: scene, scripts, UI and
   LEAF tests.
3. Later passes (realistic people, the push, the intro, the review chips, the heartbeat, touch) were driven from Claude
   Code through the same MCP tools: recompile, run the preview, pinch buttons, capture the screen,
   run LEAF. `devpost/build-notes.md` is the log of each pass and what it fixed.

## Privacy and safety

- The crowd is virtual. The Lens never uses the camera to sense, count, recognise or record real
  people. Hand positions are only compared with the virtual people, frame by frame, and never
  stored.
- No disaster images, no victims. The wording stays sober and every figure is sourced.

## Known limitations

- Frame rate on Spectacles at 6 per m² has not been measured yet. If it drops, set the Main
  script's `patchSizeM` to 5.
- Eye height is assumed (160 cm, adjustable); the floor is not sensed. A life-size crowd passes
  through real furniture.
- On the additive display, dark hair reads as partly see-through, and a head behind the card can
  show above its top edge.

## Repository map

| Path | What |
|---|---|
| `Assets/Scripts/` | Lens TypeScript: `BreathingRoomMain.ts` (flow), crowd, floor guides, eye test, audio, the three UI modules, pure maths modules |
| `Assets/Tests/` | LEAF scenarios and helpers |
| `Assets/Materials/` | Figure shader and materials |
| `tests/` | Node tests (`npm test`) |
| `devpost/` | Plan, design brief, build notes and captures |
