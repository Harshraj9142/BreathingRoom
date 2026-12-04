@AGENTS.md

# Breathing Room: SPECS Lens for Learn AR with SPECS (Devpost)

**Learn to see a deadly crowd before you're inside one.** You stand inside a life-size virtual crowd at 1, 2, 4 and 6 people per square metre, then train your eye to judge crowd density from the outside.

- Deadline: **7 Dec 2026, 5:00 PM EST (8 Dec, 3:30 AM IST)**. Plan to freeze the code by 7 Dec, 11 PM IST.
- The full plan, UI design system, done criteria, sources and video script are in `devpost/PLAN.md`. Read it before changing anything.
- Judging: Design, Technical Implementation (CLAD + Lens Studio + Lens Studio MCP), Innovation/Idea, Presentation.

## Workflow
1. `plan-lens` (Devpost Learn skill pack) writes `devpost/design-brief.md`. It is learner-led: Harsh answers the questions himself. His prepared decisions are in `devpost/PLAN.md`, section 3, and his paste-ready answers are in `devpost/plan-lens-answers.md`. Show each answer to Harsh and let him confirm or change it before writing the brief.
2. In a fresh chat, CLAD builds from the brief:
   > Read devpost/design-brief.md and build it for SPECS. Follow the brief closely. Get the basic flow working first, then add detail. Write and run LEAF tests for each done criterion, and tell me which pass.
3. Iterate with design notes, then do the video, README and submission.

## Code that already exists
- `Assets/Scripts/CrowdLayout.ts`: pure maths, no Lens Studio imports, units in cm. It handles exact density per 1 m cell, footprint non-overlap, the user taking one slot, the count-square cell, fill order, levels and eye-test rounds. Use it for every crowd placement instead of writing new placement code.
- `tests/crowdLayout.test.ts`: Node tests for it (`npm test`, 11 tests). Keep them passing after any change to CrowdLayout.

## Rules
- Every number shown on screen needs a source listed in `devpost/PLAN.md` section 9. Don't invent figures.
- The crowd is virtual. Never count, recognise, record or follow real people.
- The display is additive: no dark plates and no reliance on black. Use the light palette in PLAN.md section 4.
- Commit to git after each working step, so a broken build can be rolled back.
