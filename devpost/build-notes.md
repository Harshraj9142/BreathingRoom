# Build notes: where the first CLAD build stopped

Written 5 Dec 2026, when Lens Studio came back after the restart. Nothing after this point has been run or checked.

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

## Still left, in order

### 1. Verify the UI fixes
- [ ] Recompile (`RecompileTypeScriptTool`), then `RunAndCollectLogsTool`: no errors.
- [ ] Capture the preview at 1 per m² and in the eye test:
  - the plates are faint (6 % fill, 10 % edge), not white, with no checkerboard;
  - the white "Round 1 of 5" and "How dense is the crowd ahead?" text can be read;
  - the meaning line can be read;
  - the crowd shows through the card.
- [ ] One pinch on `MorePeopleButton` moves up exactly one level: 1→2→4→6, checking `LevelNumberText` after each pinch. Before the fix, one pinch jumped 2→6.
- [ ] Watch for the other symptom seen before the fix: one pinch did nothing until the next one. If it comes back, check the logs for UIKit input gating.
- [ ] The live scene has an injected `AiPreviewAgent Handler` root. Don't let a `project.save()` write it into `Scene.scene`.

### 2. Commit
- [ ] After the checks above pass and the `.meta` files exist, commit the four UI files and their metas.
- [ ] Decide which untracked packages to commit: `Leaf.lspkg` is needed for the tests. Probably leave out the AiPreviewAgent helpers, `Bitmoji 3D` and `Plugins/` (or add them to `.gitignore`), and either delete `tempAssetGen/` or ignore it.

### 3. Flow check (not yet driven: the preview froze here)
- [ ] Eye test: answer one round. One 1 m square inside the far crowd lights up, its heads light one by one (350 ms each, with a tick), the verdict reads "Right" or "Not quite" with "That was N per m²: …", the chime or low tone plays, and **Next** appears.
- [ ] Five rounds, then the summary card shows "N of 5 right", "Count the heads in one square metre." and "Above 4 per m²: stop people coming in."
- [ ] **Start again** from the summary, from mid eye test and from feel mode at 4: you return to 1 per m² with no figures left over.
- [ ] **Fewer** steps back down 6→4→2→1.
- [ ] Barrier line at your feet in the eye test; murmur volume rises with density and stays fixed in the eye test.
- [ ] Use one hidden preview at a time. Running two hidden previews alongside the audit's captures is when Lens Studio froze.

### 4. LEAF tests, one per done criterion
- [ ] Install or confirm the LEAF package, then write `Assets/Tests/BreathingRoomLeafIndex.ts` and `BreathingRoomDone1..5Scenario.ts`, following `test_contract` in `.clad/steps/plan.json`. Read state from `BreathingRoomMain.getTestSnapshot()` and wait for `snapshot.settled` after every press.
  1. Start shows "1 / m²" with 1 person in the square. **More people** ×3 reaches 2, 4 and 6, and the people in the square always equal the number on the card.
  2. At 6: danger colour, the "Jammed so tight…" line, 6 tiles, `minEyeClearanceCm` ≥ 25, plus an independent check over the figure transforms.
  3. **Test my eye** puts every figure at least 300 cm ahead, with 9 × density figures in the eye-test crowd. Answering lights the heads one by one, and the verdict matches `correctAnswer`.
  4. Five rounds lead to the summary, with the rule text exact and the score matching `^[0-5] of 5 right$`.
  5. **Start again** from the summary, mid eye test and feel mode returns to 1 per m², with no figures leaving, no answers or summary showing, and 1 person in the square.
- [ ] Run them in the preview and record which pass, and which criteria have no test.
- [ ] Commit the tests.

### 5. After that
- [ ] Bring this back to Harsh: the LEAF table, captures, and the two design calls above.
- [ ] Soft items already accepted, with no fix planned: Main and AudioController each have 7 Inspector inputs (CLAD suggests at most 6). The answer range labels ("up to 2", "3 to 4", "5 or more") are typed in rather than derived from `toneFor`.
- [ ] `devpost/PLAN.md` section 2 still says each person gets "a 41 × 41 cm tile" at 6 per m². The build and the brief now say 50 × 33 cm tiles; fix the wording before the video and README.
- [ ] Not seen yet: performance at 6 per m², with about 215 figures and up to about 358 for 0.9 s during the cross-fade between levels.
