---
status: approved
---

# Design brief: Breathing Room

<!-- Filled in from Harsh's plan-lens answers (docs/planning-answers.md) and his plan (docs/project-plan.md). Values he didn't choose are marked (default). -->

## The one spatial moment
I'm standing in an empty square. Each pinch fills in life-size people around me: 1, 2, 4, then 6 per square metre. A glowing 1 m square on the floor just ahead always holds exactly that many people. At 6, that square splits into six tiles, each 50 cm wide and 33 cm deep, narrower than the 60 cm a standing adult takes up, the card turns red and reads "Jammed so tight you can no longer choose where you go." I turn my head and there is nowhere to step.

## Why it belongs on glasses
- Uses: draws in the world (the crowd stands around my own body at real size) and leaves my body free (I turn and look over shoulders).
- Why it's better than the phone or laptop version: on a phone, 6 per m² is a number or a top-down diagram. Here people stand around me at real size, and I can turn my head and see there is nowhere to step.

## Product or overlay
- Type: product. A crowd-density trainer for festival volunteers, event marshals and anyone who goes to big crowds.
- What the real version would sense: nothing. The crowd is virtual. It never senses, counts, recognises or records real people.
- Stand-in for the preview: none needed.

## Where things live
- Where the user is looking during the main task: ahead and a little down, at the level card and the count square in front of them, then turning their head to see the crowd around them.
- Crowd (Feel mode): a 6 × 6 m patch on the floor around me. People are 140 to 190 cm tall and all face the same way, as if towards a stage. One slot of the grid is mine, so the people in my own square metre are density minus one. Figure meshes use a 45 × 28 cm footprint so they never intersect (a modelling choice, not a claim). No figure comes closer than 25 cm to my eyes.
- Count square: a 100 × 100 cm outline on the floor, line about 1.2 cm wide, glowing in the level colour. Its centre is 70 to 100 cm in front of me. At each level it glides (400 ms) to line up with the new crowd's grid, so it always holds exactly that many people. At each level it splits into N faint tiles (the space each person gets), with a 60 × 30 cm oval showing the floor space one standing adult takes up.
- Level card: about 36 × 20 cm, 100 cm ahead and 20 cm below eye level, just above the count square, facing me. It shows the big number (`4 / m²`), one meaning line and a small source line.
- Card buttons: on the card's lower edge, each at least 10 × 6 cm with labels about 2.4 cm tall.
- Eye test: I stand behind a glowing barrier line on the floor at my feet. A 3 × 3 m crowd starts 3 m ahead (its near edge at 3 m). The three answer buttons sit 80 cm ahead and 25 cm below eye level.
- Summary card: same place and size as the level card (default).

## Hands and input
- `More people` / `Fewer`: pinch, on the level card. Steps through 1, 2, 4, 6 per m².
- `Test my eye`: pinch, on the level card. Appears once I reach 6.
- `Safe` (up to 2) / `Rising` (3 to 4) / `Danger` (5 or more): pinch, on the eye-test answer buttons.
- `Next`: pinch, after the feedback for each round.
- `Start again`: pinch, on the summary card, and on the card in every other state (default) so I can reset from anywhere.
- Targets are big and highlight when aimed at.
- Voice: none. No custom gestures.

## When things show
- Density number: always on the card.
- Meaning line: shows for 6 s after each change, then fades, leaving the number.
- Source line: always visible under the meaning line, at about 1.4 cm.
- New figures: fade in and rise 10 cm, ordered from far to near, over about 0.9 s, so the crowd closes in on me. Leaving reverses it (near to far).
- Crowd murmur: a soft spatial loop that gets louder with density (1: 0.1, 2: 0.25, 4: 0.55, 6: 0.85), so I notice the people behind me.
- At 6 per m²: the card's accent pulses once, slowly. No flashing.
- Eye test: feedback appears only after I answer. One 1 m square inside that crowd lights up, its heads light one by one (350 ms each) with a soft tick, then the card shows the true number, e.g. "That was 5 per m²: Danger." A light chime for right, a low tone for wrong. Then `Next`.
- Summary: after 5 rounds, a card shows my score ("4 of 5 right"), "Count the heads in one square metre." and the rule "Above 4 per m²: stop people coming in.", with `Start again`.
- If something needs attention out of view: the crowd murmur tells me there are people behind me. Nothing else needs attention out of view.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. At start I stand in an empty square with a 1 m square outlined on the floor ahead and a card reading "1 / m²". Pinching `More people` steps to 2, 4 and 6, and the number of people inside the square always equals the number on the card.
2. At 6 per m² the card turns danger colour and reads "Jammed so tight you can no longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm to my eyes.
3. Pinching `Test my eye` clears the crowd around me and shows a crowd 3 m ahead. Pinching `Safe`, `Rising` or `Danger` says whether I was right, and lights up the heads in one 1 m square one by one.
4. After five answers, a summary card shows my score and the rule "Above 4 per m²: stop people coming in."
5. `Start again` from anywhere returns to the empty square with no figures left over.

## Out of scope
- Counting, recognising or recording real people: never. The crowd is virtual.
- Moving-crowd physics, crowd surges and turbulence.
- Running on real SPECS glasses (none available).

## Risks and open questions
- Performance: 6 × 6 m at 6 per m² is about 215 figures. Keep the figure mesh very low-poly. If the preview drops frames, shrink the patch to 5 × 5 m.
- Looking down: the count square sits on the floor 70 to 100 cm ahead, well below the narrow view of the glasses when I look straight ahead. I look down to count it and up to read the card. Check in the preview that this feels natural.
- Card inside the crowd (open): from 2 per m² up, people in the count square stand 35 to 135 cm ahead, where the card hangs at chest and head height, so figures may cut through the card and hide its text. Built as placed above; check in the preview and move it with a design note if needed.
- 25 cm clearance: at 6 per m² the person directly ahead stands about 33 cm away, centre to centre, so a tall figure's head can come within 25 cm of my eyes. The build must keep that clearance and the LEAF test must measure it.
- Real floor space: on real glasses a life-size crowd would pass through real furniture. Known limitation.
- Sensitive topic: no disaster images, no victims, sober wording, every number sourced (see `docs/project-plan.md` section 9).
- Feel unproven: how standing inside 6 per m² feels on real glasses can't be judged in the preview.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.
- Use `Assets/Scripts/CrowdLayout.ts` for all crowd placement, levels and eye-test rounds: `buildLayout` (pass the user's floor position so one slot is theirs), `nearestCell` and `bodiesInCell` for the count square, `fillOrder` for the fill-in animation, `LEVELS` for the card text and sources, `correctAnswer` and `quizRounds` for the eye test. It is already tested (`npm test`, 11 Node tests); keep those tests passing and don't write new placement code.
- Figures: one simple low-poly body (capsule torso plus sphere head), no faces, rim-lit outline `#BFEFFF` with fill alpha at most 0.15, heads brighter `#E6F8FF` so counting heads is easy. Nearer figures slightly brighter, farther ones fade a little. Gentle idle sway (±1 cm, 3 to 5 s period, random phase).
- Level colours: calm `#6CFFC4` (1 to 2 per m²), rising `#FFC857` (3 to 4), danger `#FF4D6D` (5 to 6). Text white `#FFFFFF`; meaning and source lines `#CFE8FF`. Card body is at most a faint white frosted edge (6 to 10 % white), never a dark plate. Colour changes animate over 400 ms.
- Type at about 100 cm: density number about 7 cm cap height, bold; meaning line about 2.4 cm, at most 60 characters; source line about 1.4 cm.
- Every on-screen number shows its source line exactly as in `LEVELS` and `docs/project-plan.md` section 9. Don't invent figures.
- Commit to git after each working step.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
