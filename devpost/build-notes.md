# Build notes: where the first CLAD build stopped

Written 5 Dec 2026, when Lens Studio came back after the restart. Updated the same afternoon: see "Done on 5 Dec (afternoon)" and "Design pass on 5 Dec" below.

## State right now

- **Committed and working:** icons (`777dc4e`), sounds (`9dfd2db`), scripts (`09a8a7c`), UI modules (`3ef676d`), scene roots (`af464ec`), scripts attached and wired plus the two materials (`9014cb7`). The startup log was clean, and `npm test` passed 38/38 (the 11 CrowdLayout tests unchanged, plus 27 new).
- **Not committed: the UI fix pass.** It has not been seen running yet; only an offline `tsc` check passed, with 0 errors.
  - `Assets/Scripts/UIKitHelpers.ts`: the panel plates now use Normal blend with depth write off, and every button has a 0.3 s per-button debounce.
  - `Assets/Scripts/BreathingRoomLevelCardUI.ts`: split from 790 to 359 lines.
  - New `Assets/Scripts/BreathingRoomLevelCardTree.ts` and `Assets/Scripts/BreathingRoomLevelCardAnimator.ts`. They have no `.meta` files until Lens Studio compiles them.
- **Untracked, needs a decision before committing:** `Packages/Leaf.lspkg` (needed for the LEAF tests), `Packages/AiPreviewAgentInspect.lspkg` and `Packages/AiPreviewAgentInteract.lspkg` (preview-tool helpers), `Packages/Bitmoji 3D.lsc`, `Plugins/`, `.virtual-scene.json`, and `tempAssetGen/` (the sound generator scripts).
- The step-by-step build records are in `.clad/steps/*.json`. This folder is git-ignored. `plan.json` holds the LEAF `test_contract`.

## Two design calls for Harsh

Decide these after the plate fix is visible, from preview captures.

1. **The card sits inside the person in the count square (feel mode).** The brief puts the card 100 cm ahead and 20 cm below eye level, and the count square's centre is also 100 cm ahead. At 1 per m², the one figure in the square spans z −117 to −87 cm and y −160 to −1 cm. The card spans z −103 to −97 cm and y −35 to −5 cm, so it sits in that figure's head and shoulders. At 6 per m², the person directly ahead stands about 33 cm away and fills the view. Figures don't write depth and the UI renders last, so the card always draws on top. With a faint plate, though, rim lines will run behind the number and the buttons.
   - Options: keep it as is; move the card nearer (aheadCm 70 to 80); or give it a small sideways or vertical offset. The card's position settings are already exposed in the Inspector. Don't change CrowdLayout.
2. **In the eye test, the card and the answer row cover the crowd you are judging.** The crowd stands 3 to 6 m ahead: feet at about −28° below the eye line, heads at about −3° to +4°. The card covers about −3° to −20°, and the answer row (80 cm ahead, 25 cm below eye level) covers about −14° to −21°, right in front of the crowd's middle and the lit 1 m square. The opaque plate made this much worse. A faint plate may be enough on its own.
   - If it isn't, options: shrink the card in eye-test mode to a small prompt strip; move the card or the answer row lower or to one side; or hide the card body and show only the round and prompt text. The brief fixes only the answer-row position, not the card's position in the eye test.

Other places the build departs from the brief (accepted by the plan; change with a design note if wanted):
- The card is 40 × 31 cm, not about 36 × 20.
- **Start again** sits in the card's top-right corner in every state.
- From 2 per m² up, the count square is 25 cm right of straight ahead, where the grid falls; its centre is 75 to 100 cm ahead.
- Rising shows the warning-triangle icon and Danger shows the error-circle icon.
- In the eye test, "6 / m²" is smaller than the planned 7 cm.

## Done on 5 Dec (afternoon), from the Hackathon chat

- **UI fixes verified and committed** (`e50a9de`): faint plates, readable text, one level per pinch.
- **Ghost presses fixed** (`f2d40f6`). Logs showed one pinch landing twice: a short second press
  70 to 600 ms after the release, on whatever button was then under the hand. It answered eye-test
  rounds by itself, started the eye test at 6, and jumped levels (2 to 6, or 1 to 2 to 1).
  - `UIKitHelpers.ts` now ignores a press that starts within 0.5 s of a button appearing
    (`REVEAL_ARM_SEC`) or within 0.75 s of the last accepted press (`REPEAT_GAP_SEC`), and logs
    `BreathingRoom: ignored a press on ...`.
  - Fewer now always holds its slot (dimmed at 1 per m²), so More people never slides under the hand.
- **Flow check passed** in the Headless Preview: 1 to 2 to 4 to 6; Test my eye; five rounds with the
  head reveal, "Right" / "Not quite" and "That was N per m²: ..."; summary text exact; Fewer 6 to 4
  to 2 to 1; Start again from feel at 4, mid eye test and the summary. Barrier line on in the eye
  test; murmur volumes 0.1 / 0.25 / 0.55 / 0.85 and fixed in the eye test (from code).
- **LEAF: 5 of 5 pass** (`b5bbd36`). `Assets/Tests/BreathingRoomDone1..5Scenario.ts`, registered by
  `BreathingRoomLeafIndex` on the `LeafIndex` scene object. Every done criterion has a test.

  | Criterion | Result | Measured |
  |---|---|---|
  | 1. Levels and count square | pass | square holds 1, 2, 4, 6 = the card |
  | 2. Danger at 6 | pass | danger colour, exact line, 6 tiles, nearest figure 28.5 cm (snapshot and transforms agree), 215 figures |
  | 3. Eye test and reveal | pass | 27 figures at 3 per m², nearest 323 cm ahead, heads lit 0, 1, 2, 3 over 1.26 s, "Right" |
  | 4. Summary | pass | 3 right + 2 wrong gives "3 of 5 right", rule and tip exact |
  | 5. Start again | pass | from feel at 4, mid eye test and summary: 1 per m², 35 of 35 figures, none leaving |

- Committed `Leaf.lspkg` and its dependency `Bitmoji 3D.lsc` (LEAF's IK avatar). Ignored the
  AiPreviewAgent helpers, `Plugins/` (LEAF editor panel), `.virtual-scene.json` and `tempAssetGen/`.
- The scene was saved with the injected `AiPreviewAgent Handler` deleted first. The preview tools
  put it back when they run, so before any later save, delete it again and check that
  `grep -c AiPreviewAgent Assets/Scene.scene` prints 0.
- `devpost/PLAN.md` now says 50 x 33 cm tiles. `devpost/plan-lens-answers.md` still says 41 cm; it
  is the record of Harsh's own answers, so it was left as written.

### New design notes from the flow check
- The verdict headline takes the colour of the true density, so "Right" at 5 or 6 per m² shows in
  danger red and reads like a wrong answer. Option: keep the headline white and colour only the heads.
- Summary card: "metre." and "coming in." wrap onto their own lines. Widen the text or shorten the lines.
- "1 / m²" has no source line (`LEVELS[0].source` is empty). Fine if 1 per m² is only the baseline.

## Design pass on 5 Dec (Harsh: "teeno salah wala karo")

Harsh picked the recommended option for all three. Captures: `devpost/captures/` (before:
`feel-6-per-m2.png`, `eye-test-round-1.png`; after: `feel-6-per-m2-veiled.png`,
`eye-test-round-1-clear.png`, `eye-test-verdict.png`, `summary.png`). Later passes replaced
`feel-6-per-m2.png`, `eye-test-round-1.png`, `eye-test-verdict.png` and `summary.png` with current
captures; git history has the earlier ones.

1. **Card readable at 6 per m² (veil).** Every figure that stands between the eyes and the card,
   up to 2 m ahead, is drawn as a ghost at 20 % opacity (a fourth material band in
   `BreathingRoomCrowdController`). The test is a tangent overlap of the figure's 45 cm silhouette
   with the card's rectangle plus 3 cm, both seen from the eye. Positions never change, so the
   25 cm clearance and the count square are untouched. The veil is set after the card is posed, so
   it follows the card back from the eye test. The eye test never veils. Measured by LEAF Done2:
   8 of 215 figures ghosted.
2. **Eye test leaves the crowd clear.** The card hides its plate in the eye test, so only its text
   shows, and sits 22 cm below the eye at 100 cm (`EYE_TEST_BELOW_EYE_CM`). The text then fills
   about -3.7° to -14.6°: under the heads of the judged crowd (-3° and up) and above the answer
   row (from -14.7°). It covers bodies only. Raising the card above the heads was tried first and
   rejected: the preview camera looks about 12° down, so text above the heads left the view
   (only the source line showed). The answer row is unchanged (80 cm ahead, 25 cm below) and its
   buttons keep their size, because they are pinch targets.
3. **Small fixes.** The verdict headline is white; the tone colour stays on the lit heads. The
   summary card breaks the tip and the rule in two on purpose ("Count the heads in / one square
   metre.", "Above 4 per m²: / stop people coming in."); LEAF Done4 compares the words with the
   line breaks folded to spaces.

LEAF after the pass: 5 of 5 pass. Done2 now also checks that some, but not all, figures are
veiled. `npm test`: 38 of 38.

## Realistic people (5 Dec evening; Harsh: "insaan real lage")

This changes the brief: it asked for faint capsule figures (fill at most 0.15). Harsh asked for
people who look real, so the capsules are now procedural people. They stay faceless and virtual.

- **Meshes** (`BreathingRoomFigureMesh.ts`, built at runtime with MeshBuilder, cached per look and
  level of detail): 16 fixed looks with broad and slim builds, trousers / skirt / kurta, short and
  long sleeves, short / medium / long hair, 6 skin tones, coloured by vertex colour. Three levels
  of detail by nearness rank (nearest 40, next 100, the rest). Triangle budget per figure
  [1500, 760, 320]; at 6 per m² that is about 150k triangles (estimate, not yet measured on a
  device). Every vertex stays within 2.5 cm of the eye-clearance model, inside its 3 cm margin
  (Node test).
- **Shader** (`BreathingRoomFigure.graphShader`): vertex colour under a soft key light and sky
  fill, a cool rim at 0.35, and the same head reveal colour as before.
- **Card window** replaces the 20 % ghost band of the design pass. The shader draws nobody
  through the level card's rectangle (no colour, no depth), and fades people back in across the
  3 cm margin. LEAF Done2 still counts veiled figures with the same logic test.
- **Depth and order**: fully shown people write depth, so the people in front hide the people
  behind them. People draw at render order -10, before every UI panel, so a panel is never painted
  over by someone standing behind it.
- **Additive display**: dark hair and dark clothes show as see-through on Specs (and in the
  preview). Clothes are mostly mid and bright colours for that reason.
- **Gotcha, cost an hour**: a material keeps the parameter list it had when it was last imported.
  The graph was briefly invalid during an edit, the `.mat` was reimported at that moment, and the
  new parameters (`rimStrength`, `veil*`) were then silently ignored at runtime. Fix: list every
  graph parameter in the `.mat` `Properties`, then check with the Editor API
  (`passInfos[0].getPropertyNames()`).

`npm test`: 41 of 41. LEAF: 5 of 5.

## Crowd wave at 6 per m² (5 Dec evening)

Seven seconds after the 6 per m² crowd settles, a sideways push crosses it from left to right
(140 cm/s, a smooth lean bump 90 cm either side of the front, at most 5°), then again after each
12 s pause. Each person leans only as far as keeps them 25 cm plus the 4 cm margin from the eye:
a lean of θ moves no point more than the chord 2 r sin(θ/2), so θ is held to the slack
(`leanLimitRad` in `BreathingRoomCrowdMotion.ts`, Node tests). As the push starts the card's line
becomes "Packed this tight, one slight push moves everyone." with "Source: G. Keith Still (NPR,
2021)": Still told NPR (10 Nov 2021, after Astroworld) that "even a slight movement gets
amplified throughout the crowd". No number on that line. Helbing et al. (2007) put crowd
turbulence nearer 9 per m², so it is not cited here.

The clearance margin went from 3 to 4 cm: it now covers the 1 cm sway plus the figure mesh's
2.5 cm tolerance (Node test). LEAF Done2 now waits for the wave and checks the line, the source,
a real lean (5.0° measured) and the clearance from the live tilt (28.5 cm at worst).
`npm test`: 45 of 45. LEAF: 5 of 5.

## Round review, best score and density scale (5 Dec evening)

- **Summary review.** Under "3 of 5 right" the summary card now shows one chip per round: the
  density judged ("4 / m²") over "right", or over "missed" in a soft coral (#FFB4A8, not a
  warning red). `BreathingRoomState` keeps the round results (`results`, `reviewChip`); the chip
  gap is 1.6 cm for up to 5 rounds and 0.6 cm for 6. Card height 39 cm.
- **Best score.** The summary adds "New best: 3 of 5" or "Best so far: 4 of 5" (`bestText`),
  kept in `persistentStorageSystem` per round count (`breathingRoom.bestScore.5`). In the preview
  it sometimes survives a lens reset and sometimes not ("Best so far: 3 of 5" after a LEAF run, "New
  best" in other runs), so LEAF Done4 accepts either form.
- **Density scale.** Under the level card's accent bar, "1  2  4  6": the current level bold in
  the level colour, the others dim. Shows where you are on the ladder at a glance; hidden in the
  eye test (it would give the answer away). The card grew from 31 to 32 cm for it; the eye-test
  text still starts below the judged heads (-3.4°).
- LEAF Done4 checks every chip's text ("6 / m²\nmissed"), that the sixth chip is hidden and the
  best line's format. Captures: `devpost/captures/summary.png`, `feel-6-per-m2.png`.

`npm test`: 47 of 47. LEAF: 5 of 5.

## Intro card (5 Dec evening)

The first start now opens on an empty room and the level card in an "intro" state: "Breathing
Room" over the calm accent bar, "Feel a crowd build from 1 to 6 people per m², then test your
eye." (densities from LEVELS), "Stay put: the crowd comes to you." and "Source: G. Keith Still",
with one Begin button. Begin brings the 1 per m² crowd. Start again never shows the intro again.
It reuses the level card (new `IntroTitleText` and `BeginButton`; no scene change). The snapshot
has `intro`; every LEAF scenario pinches Begin first (`begin()` helper) and Done1 checks the
intro's text, that no crowd, count square or Start again shows before Begin, and that Start again
does not bring it back. Capture: `devpost/captures/intro.png`.

`npm test`: 48 of 48. LEAF: 5 of 5.

## Life and animation (5 Dec, late afternoon; Harsh: "full wow")

- **Stepping in.** Each person walks the last 40 cm to their spot, away from you at first (never
  nearer), with two small footfalls, while fading in and rising; leaving reverses it. One person's
  step takes 450 ms (it was 300); the whole crowd still arrives in the 0.9 s `fillInMs`.
- **Idle turning.** A slow ±3° drift plus, once every 18 to 36 s per person, a smooth look aside and
  back over 2.8 s: up to 35° at 1 per m², 25° at 2, 10° at 4 and 3° at 6, where there is no room to
  turn (`glanceDegFor`, `idleYawRad`; the layout checks footprints unturned, so big turns stay out
  of dense crowds). Turning about the figure's own axis keeps the clearance (the model is round).
- **Count-along.** During the eye-test reveal each lit head gets its number ("1", "2", ...) in the
  tone colour, popping up 16 cm over the head and facing you (`HeadCount_1..8` under
  CrowdFigures, no depth test, drawn over everything). LEAF Done3 checks the numbers are 1 to d.
- **Breathing room.** The scale row ends with "Breathing room: 0.17 m²" (1 / density, two decimals,
  `spacePerPersonM2`, `spaceText`) in the level colour; on a level change it runs from the old
  value to the new one over 0.7 s. LEAF Done1 checks it at every level.
- **Pop-in.** The level card (on appearing, the intro, and entering the eye test), the answers
  and the summary scale in from 0.9 over 0.32 s (`popIn` in UIKitHelpers); the summary's chips
  follow one by one, 0.12 s apart.
- LEAF Done2 after these: worst clearance 29.1 cm settled, 28.7 cm during the push (5.0° lean).

- **Heartbeat.** A soft synthesised heartbeat loop (`Assets/GeneratedSFX/Heartbeat.wav`, 88 bpm,
  made by `tools/heartbeat.py`, no samples) comes in with the crowd: silent at 1 and 2 per m²,
  `heartbeatAt4` 0.25, `heartbeatAt6` 0.55, ramped with the murmur; silent in the eye test (it
  would give the answer away) and the summary. Snapshot `heartbeat`; LEAF Done2 checks it plays at
  6, Done3 that it is silent in the eye test.

`npm test`: 51 of 51. LEAF: 5 of 5.

## Touch (5 Dec evening)

- In feel mode, anyone your hand goes into lights up in the level colour (the eye-test lit look)
  with the UI tick, and goes dark 0.6 s after the hand leaves (`TOUCH_HOLD_SEC`). Off in the
  intro and the eye test.
- Hand points: index tip, middle tip and middle knuckle of each tracked hand from InteractionKit's
  `HandInputData`, moved into the stage frame. A hit is within 20 cm of the person's axis and
  between half and full height (`touchesFigure`, Node-tested). Only settled people within 130 cm
  are checked. A pinching hand is skipped: it is pressing the card, not reaching into the crowd.
- Snapshot `touched` (lit now) and `touches` (since the crowd was shown). LEAF Done2 moves LEAF's
  simulated right hand to about 15° below the gaze, inside the nearest person whose half-to-full
  height band holds that point (Figure_348, 65 cm ahead), waits for `touched > 0`, hides the hand
  and waits for `touched === 0`.
- LEAF's simulated hand counts as tracked only while it is in the camera's view
  (`Hand.inFOV`). A hand put at the chest of the person 30 cm ahead is about 60° below the gaze, so
  it is not tracked there; that is why the test reaches just below the gaze. The PreviewInteract
  `Hover` tool behaves the same way.
- In the preview, an arm reaching the person 70 cm ahead also lights the one 30 cm ahead that it
  passes through: `devpost/captures/touch-6-per-m2.png`.

`npm test`: 52 of 52. LEAF: 5 of 5.

## Count-along numbers kept apart (5 Dec evening)

- At 4 and 6 per m² the lit square's rows stand almost behind each other as seen from the eye,
  so the numbers stacked into "1 5 3" heaps. Now each new number checks the ones already shown
  (`labelOffset` in `BreathingRoomCrowdMotion.ts`): if one is within 3° sideways and 2.6° in
  height, it steps 3.15° to the right, then left, up to three steps, and only if all are taken
  goes higher (`labelLiftCm`). Stepping aside keeps the numbers at head height; lifting them first
  pushed the third one out of the preview's view. Main hands the camera to the crowd
  (`setViewer`) for this.
- Capture: `devpost/captures/eye-test-count.png` (4 per m², numbers 1 to 4 apart).

`npm test`: 54 of 54. LEAF: 5 of 5.

## Still left
- [x] The two design calls and the three design notes: done in the design pass above. "1 / m²"
  still has no source line (baseline level, left as is).
- [ ] Soft items already accepted, with no fix planned: Main and AudioController each have 7 Inspector inputs (CLAD suggests at most 6). The answer range labels ("up to 2", "3 to 4", "5 or more") are typed in rather than derived from `toneFor`.
- [x] `devpost/PLAN.md` tile wording fixed to 50 x 33 cm.
- [ ] Not seen yet: performance at 6 per m², with about 215 figures (about 150k triangles with the realistic people) and up to about 358 for 0.9 s during the cross-fade between levels.
