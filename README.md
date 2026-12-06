<div align="center">

# Breathing Room

### See a dangerous crowd before you're inside one.

A Snap Spectacles Lens that puts you inside a **life-size virtual crowd** at 1, 2, 4 and 6 people per
square metre, then **trains your eye** to judge crowd density from the outside.

[![Lens Studio 5.25.1](https://img.shields.io/badge/Lens%20Studio-5.25.1-FFFC00?style=flat-square&logo=snapchat&logoColor=black)](https://ar.snap.com/lens-studio)
[![Snap Spectacles](https://img.shields.io/badge/Snap-Spectacles-000000?style=flat-square&logo=snapchat&logoColor=FFFC00)](https://www.spectacles.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Lens%20scripts-3178C6?style=flat-square&logo=typescript&logoColor=white)](Assets/Scripts)
[![Node tests](https://img.shields.io/badge/Node%20tests-55%20passing-2EA44F?style=flat-square&logo=nodedotjs&logoColor=white)](tests)
[![LEAF tests](https://img.shields.io/badge/LEAF%20tests-5%20of%205%20pass-2EA44F?style=flat-square)](Assets/Tests)
[![Web version](https://img.shields.io/badge/Web-three.js%20%C2%B7%20Vite-000000?style=flat-square&logo=vercel&logoColor=white)](https://breathing-room-web.vercel.app)
[![Learn AR with SPECS](https://img.shields.io/badge/Devpost-Learn%20AR%20with%20SPECS-003E54?style=flat-square&logo=devpost&logoColor=white)](https://devpost.com/)

<img src="docs/screenshots/feel-6-per-m2.webp" alt="Standing inside a crowd at 6 people per square metre; the level card reads 6 per m² in red" width="640">

**[Demo video](#demo-video)** · **[Try it](#try-it-in-3-minutes)** · **[In your browser](#try-it-in-your-browser)** ·
**[What you see](#what-you-see)** · **[How it works](#how-it-works)** · **[Tests](#tests)** ·
**[Sources](#where-every-number-comes-from)**

</div>

---

## Contents

- [Why this exists](#why-this-exists)
- [The experience](#the-experience)
- [Try it in 3 minutes](#try-it-in-3-minutes)
- [Try it in your browser](#try-it-in-your-browser)
- [What you see](#what-you-see)
- [The four levels](#the-four-levels)
- [The eye test](#the-eye-test)
- [Designing for an additive display](#designing-for-an-additive-display)
- [How it works](#how-it-works)
- [Safety by construction: the 25 cm rule](#safety-by-construction-the-25-cm-rule)
- [Tests](#tests)
- [How it was built](#how-it-was-built)
- [Where every number comes from](#where-every-number-comes-from)
- [Privacy and safety](#privacy-and-safety)
- [Known limitations](#known-limitations)
- [Repository map](#repository-map)

---

## Why this exists

Think of a festival night: a mela, a concert, a stadium exit, a station platform at rush hour. People
keep coming in. At first there is room to move. Then, slowly, there isn't.

Crowd crushes happen when density rises past a point that is **hard to see from inside**. Crowd-safety
experts measure it in **people per square metre**, but "4 per m²" is just a number on a page. You
can't feel a number.

Breathing Room does two things:

1. **Feel it.** You stand still while a crowd fills in around you at real size, level by level, until
   there is nowhere to step.
2. **Read it.** You then judge crowds from 3 m away, and the Lens shows you the one trick that works:
   *count the heads in one square metre*.

**Who it is for:** festival volunteers, event stewards, and anyone who goes to big crowds.

---

## The experience

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Intro: Lens starts
    Intro --> Feel: Begin

    state Feel {
        direction LR
        D1: 1 per m²
        D2: 2 per m²
        D4: 4 per m²
        D6: 6 per m²
        D1 --> D2: More people
        D2 --> D4: More people
        D4 --> D6: More people
        D6 --> D4: Fewer
        D4 --> D2: Fewer
        D2 --> D1: Fewer
    }

    Feel --> EyeTest: Test my eye (at 6 per m²)

    state EyeTest {
        direction LR
        Asking --> Revealing: Safe, Rising or Danger
        Revealing --> Revealed: heads counted
        Revealed --> Asking: Next
    }

    EyeTest --> Summary: after round 5
    Summary --> Feel: Start again
```

**Start again** is on every screen. It clears every figure and takes you back to 1 per m², around
wherever you are standing.

| Stage | What happens |
|---|---|
| **Intro** | An empty room, one line about what the Lens does, and one rule: *stay put, the crowd comes to you.* |
| **Feel** | Each pinch on **More people** fills in the next level, from far to near. People step in towards you, so the crowd closes in. A 1 m square on the floor always holds exactly as many people as the card says. |
| **6 per m²** | The card turns red and pulses. A sideways push runs through the crowd. Turn your head: there is nowhere to step. Reach out: whoever your hand goes into lights up. |
| **Eye test** | Five rounds. A crowd stands 3 m ahead. You answer **Safe**, **Rising** or **Danger**, and the Lens lights one square metre and counts its heads for you. |
| **Summary** | Your score, one chip per round, your best score on this device, and the rule to take home: *above 4 per m², stop people coming in.* |

---

## Try it in 3 minutes

**You need:** [Lens Studio 5.25.1](https://ar.snap.com/lens-studio). Node.js is optional and only needed
to run the Node tests.

1. Clone the repository and open `BreathingRoom.esproj` in Lens Studio.
2. In the **Preview** panel, choose the Spectacles device and Interactive mode.
3. Pinch **Begin**. You are standing in a crowd at 1 per m².
4. Pinch **More people** three times: 2, 4, then 6 per m².
   - At 6, wait about 7 seconds for the push to run through the crowd.
   - Reach out with an open hand. Anyone your hand goes into lights up.
5. Pinch **Test my eye** and answer five rounds.
6. Read your summary, then pinch **Start again**.

> [!TIP]
> Wait about 1.5 s between pinches. The Lens ignores a second press within 0.75 s, so one pinch never
> counts twice. Look around with the mouse, but don't walk: the Lens is built for standing still.

| Button | Where | What it does |
|---|---|---|
| **Begin** | Intro card | Brings in the 1 per m² crowd |
| **More people** / **Fewer** | Level card | Moves up or down a level: 1, 2, 4, 6 |
| **Test my eye** | Level card, at 6 per m² | Starts the five-round eye test |
| **Safe** / **Rising** / **Danger** | Answer row | Your judgement of the crowd ahead |
| **Next** | Answer row | Next round, or the summary after round 5 |
| **Start again** | Every card | Back to 1 per m², with no figures left behind |

### Demo video

[![Breathing Room demo video](https://img.youtube.com/vi/5QwdzfxbmLs/maxresdefault.jpg)](https://youtu.be/5QwdzfxbmLs)

**[Watch the 2:55 demo on YouTube](https://youtu.be/5QwdzfxbmLs)**. It was recorded in the Lens Studio preview (Snap Spectacles, SPECS 27 simulation).

---

## Try it in your browser

**Live: [breathing-room-web.vercel.app](https://breathing-room-web.vercel.app)**

No Spectacles? The repository also holds a **website** ([`web/`](web)) with a browser version of the
Lens. It does not copy the Lens's logic: it **imports the same TypeScript** from
[`Assets/Scripts`](Assets/Scripts), so the crowd you see in the browser is built by the same layout,
clearance, motion, mesh and state code that runs on Spectacles and that the Node tests check.

```mermaid
flowchart LR
    subgraph Shared["Assets/Scripts: pure TypeScript, no Lens Studio imports"]
        direction TB
        L["CrowdLayout"]
        G["BreathingRoomGeometry"]
        M["BreathingRoomCrowdMotion"]
        F["BreathingRoomFigureMesh"]
        S["BreathingRoomState"]
    end
    SFX[("Assets/GeneratedSFX<br/>murmur · heartbeat · tones")]

    Shared --> Lens["<b>The Lens</b><br/>Lens Studio · UIKit · InteractionKit"]
    Shared --> Web["<b>web/</b><br/>three.js · Vite · Web Audio"]
    Shared --> Tests["<b>tests/</b><br/>55 Node tests"]
    SFX --> Lens
    SFX --> Web
    Web -->|vercel.json| Vercel(["Vercel"])
```

| | On Spectacles | In the browser |
|---|---|---|
| **The crowd** | Life-size, all around you | The same layouts and people, seen from 160 cm eye height |
| **Buttons** | Pinch | Click or tap |
| **Looking around** | Turn your head | Drag, or use the arrow keys |
| **Reaching out** | Your tracked hand lights whoever it goes into | Point at someone with the mouse, or tap them on a phone |
| **Sound** | Spatial murmur, heartbeat and tones | The same sound files, off until you switch them on |
| **Best score** | Persistent storage on the device | `localStorage` in the browser |
| **Extra** | | A *From above* map with the 1 m grid, the count square and where you are looking |

The page around it explains the four levels, shows the Lens captures, and lists every source.

### Run it locally

**You need:** Node.js 20.19 or newer.

```bash
cd web
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in web/dist
npm run typecheck  # type-checks the site and the shared Lens modules
```

### Deploy on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Harshraj9142/BreathingRoom)

1. On [vercel.com/new](https://vercel.com/new), import this repository.
2. Leave **Root Directory** as the repository root and press **Deploy**.
   [`vercel.json`](vercel.json) already sets the install command, the build command and the output
   folder (`web/dist`).
3. Done. Every push to `main` deploys again.

From the command line instead: `npx vercel` for a preview, `npx vercel --prod` for production, both
from the repository root.

> [!NOTE]
> The site imports files from outside `web/`, which is why the root directory stays at the repository
> root. [`.vercelignore`](.vercelignore) keeps the upload small: Vercel gets `web/`, `Assets/Scripts`,
> `Assets/GeneratedSFX` and `docs/screenshots`, and skips the packages, materials and tests.
> Social previews use the production domain automatically. On another host, set `SITE_URL` when you
> build. To embed the demo video, put its YouTube id in [`web/src/config.ts`](web/src/config.ts).

---

## What you see

| Intro | Feel mode at 6 per m² |
|:---:|:---:|
| <img src="docs/screenshots/intro.webp" alt="Intro card over an empty room: Breathing Room, Learn to judge crowd density by eye, a 1 to 6 per m² scale and a Begin button" width="400"> | <img src="docs/screenshots/feel-6-per-m2.webp" alt="Glass level card at 6 per m², marked Danger in red, with the line Jammed so tight you can no longer choose where you go" width="400"> |
| An empty room and one rule: stay put. | The card turns red. Each person's breathing room is down to 0.17 m². |

| Reach out | The question |
|:---:|:---:|
| <img src="docs/screenshots/touch-6-per-m2.webp" alt="At 6 per m², the head of the person just in front is lit pink where the hand reached into them" width="400"> | <img src="docs/screenshots/eye-test-round-1.webp" alt="Eye test round 1 of 5: How dense is the crowd ahead? with Safe, Rising and Danger buttons" width="400"> |
| At 6 per m², reach out and your hand goes straight into the person in front. Their head lights up. | A crowd stands 3 m ahead. Safe (up to 2), Rising (3 to 4) or Danger (5 or more)? |

| The count | The verdict |
|:---:|:---:|
| <img src="docs/screenshots/eye-test-count.webp" alt="Eye-test reveal: Right, that was 4 per m²: Rising. Four heads in one square metre are lit and numbered 1 to 4" width="400"> | <img src="docs/screenshots/eye-test-verdict.webp" alt="Verdict card for round 1: Not quite. That was 1 per m²: Safe." width="400"> |
| One square metre lights up and its heads are numbered: 1, 2, 3, 4. | A wrong answer shows the real density, so you see how far off you were. |

<div align="center">
<img src="docs/screenshots/summary.webp" alt="Summary card: 3 of 5 right, best so far 3 of 5, one chip per round marked right or missed, and the rule Above 4 per m²: stop people coming in" width="480">
<br><sub>Summary: score, one chip per round, best score on this device, and the rule to take home.</sub>
</div>

---

## The four levels

The **breathing room** on the card is the floor space each person has: 1 m² divided by the density.

| Density | Breathing room | Card colour | Card line | Sound |
|:---:|:---:|:---:|---|---|
| **1 per m²** | 1 m² | Calm | "Room to move." | Quiet murmur |
| **2 per m²** | 0.5 m² | Calm | "Busy. Events are typically assessed at 2 per m²." | The murmur grows |
| **4 per m²** | 0.25 m² | Rising | "Above 4 per m²: significant risk of crushes and falls." | A louder murmur, and a heartbeat comes in |
| **6 per m²** | 0.17 m² | Danger | "Jammed so tight you can no longer choose where you go." | The loudest murmur, with the heartbeat |

The people react too. At 1 per m² they sway and look around freely, turning up to 35°. At 6 per m²
there is no room left to turn: 3° at most.

**The push at 6 per m².** About 7 s after the crowd settles, a smooth sideways push travels through the
crowd at 140 cm/s. Each person leans as it passes (5° at most), and the card says why it matters:
*"Packed this tight, one slight push moves everyone."* The push comes again after every 12-second pause.

---

## The eye test

Feeling a crowd is half the skill. The other half is reading a crowd **from the outside, before you're
in it**.

| Answer | Density | Why |
|:---:|:---:|---|
| **Safe** | up to 2 per m² | Events are typically assessed at 2 per m² |
| **Rising** | 3 to 4 per m² | Above 4, the risk of crushes and falls is significant |
| **Danger** | 5 or more per m² | 5 per m² "should be the upper limit for standing/viewing spaces" |

Every set of five rounds includes at least one Safe, one Rising and one Danger crowd, and no density
comes up twice.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Answers as Answer row
    participant Main as BreathingRoomMain
    participant Test as EyeTestController
    participant Card as Level card
    participant Audio

    Note over You,Audio: A crowd stands 3 m ahead, behind a line on the floor. The murmur stays at one volume and the heartbeat is silent, so sound gives nothing away.
    You->>Answers: Pinch Safe, Rising or Danger
    Answers->>Main: onAnswer(answer)
    Main->>Answers: lock the answers
    Main->>Test: reveal(tone colour)
    loop each head in one square metre, 0.35 s apart
        Test-->>You: light the head and show its number (1, 2, 3 ...)
    end
    Test->>Main: reveal finished
    Main->>Card: "Right" or "Not quite", plus "That was N per m²"
    Main->>Audio: chime or soft tone
    Main->>Answers: show Next
```

When the rows in the lit square stand almost behind each other, a new number **steps aside** (up to
three 3.15° steps left or right) instead of landing on top of one already shown. Every number stays
readable at head height.

---

## Designing for an additive display

Spectacles add light to the world. Anything dark turns see-through, so the usual UI habits don't work.

| Problem | Design choice |
|---|---|
| Dark panels disappear | No dark plates. Light text sits on faint glass: a 6 % plate with normal blending. |
| At 6 per m², people stand between you and the card | The figure shader cuts a soft **card window** through anyone covering the card, feathered at the edge, so the card stays readable without a backing plate. |
| One pinch could land twice | A press is ignored within 0.5 s of a button appearing, or within 0.75 s of the last press. **Fewer** always keeps its slot, so **More people** never slides under your hand. |
| Sound would give the eye-test answer away | The heartbeat goes silent and the murmur stays at one volume during the test. |
| The people should be nobody in particular | The people are **faceless on purpose**: 16 looks, 140 to 190 cm tall, with different builds, clothes (trousers, skirt or kurta), hair lengths and at least four skin tones. |
| A crowd is felt, not just seen | The murmur comes from three spatial emitters (two beside and behind you, one ahead), so you notice the people you can't see. |

---

## How it works

### Architecture

`BreathingRoomMain` owns the flow. All the crowd maths lives in **pure TypeScript modules** with no Lens
Studio imports, so Node can unit-test it. The controllers and UI modules only draw what they are told.

```mermaid
flowchart TB
    subgraph Input["Spectacles input"]
        Pinch["Pinch on a button<br/>(InteractionKit)"]
        Hands["Tracked hands<br/>(HandInputData)"]
        Camera["Camera pose"]
    end

    Main["<b>BreathingRoomMain</b><br/>mode flow · stage anchor · UI wiring · LEAF snapshot"]

    subgraph Pure["Pure modules: no Lens Studio imports, tested in Node"]
        Layout["CrowdLayout<br/>exact density per 1 m cell"]
        Geo["BreathingRoomGeometry<br/>clearance · height caps · touch test"]
        Motion["BreathingRoomCrowdMotion<br/>step-in · idle turns · push · number spacing"]
        State["BreathingRoomState<br/>levels · rounds · every on-screen string"]
        Mesh["BreathingRoomFigureMesh<br/>16 looks · 3 levels of detail"]
    end

    subgraph Ctrl["Scene controllers"]
        Crowd["BreathingRoomCrowdController<br/>figure pool · motion · veil · touch light"]
        Floor["BreathingRoomFloorGuides<br/>count square · tiles · footprint oval · barrier line"]
        Audio["BreathingRoomAudioController<br/>murmur · heartbeat · tick · chime"]
        Eye["BreathingRoomEyeTestController<br/>judged crowd · head reveal"]
    end

    subgraph UI["UIKit panels"]
        Card["LevelCard UI<br/>Tree · Animator"]
        Answers["EyeTestAnswers UI"]
        Summary["SummaryCard UI"]
    end

    Shader[["BreathingRoomFigure.graphShader<br/>vertex colour · rim · card window"]]
    Store[("Persistent storage<br/>best score only")]

    Pinch --> Card & Answers & Summary
    Card & Answers & Summary -- events --> Main
    Camera --> Main
    Hands --> Crowd
    Main --> State
    Main --> Layout
    Main --> Geo
    Main --> Crowd & Floor & Audio & Eye
    Main --> Card & Answers & Summary
    Main --> Store
    Crowd --> Motion
    Crowd --> Mesh
    Eye --> Layout
    Crowd -.-> Shader
```

### One pinch, end to end

What happens when you pinch **More people**:

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Card as Level card
    participant Main as BreathingRoomMain
    participant State as BreathingRoomState
    participant Pure as CrowdLayout + Geometry
    participant Crowd as CrowdController
    participant Floor as FloorGuides
    participant Audio as AudioController

    You->>Card: Pinch "More people"
    Card->>Main: onMorePeople
    Main->>State: more()
    State-->>Main: next level (for example 4 per m²)
    Main->>Pure: buildLayout(density, your floor point)
    Pure-->>Main: bodies, with one slot kept for you
    Main->>Pure: capHeights(bodies, eye)
    Pure-->>Main: heights that keep everyone at least 25 cm from your eyes
    Main->>Crowd: showCrowd(layout, heights)
    Crowd-->>You: people step in, from far to near
    Main->>Floor: showCountSquare(cell, one tile per person)
    Main->>Audio: setMurmurDensity(4)
    Main->>Card: showLevel("4 / m²", line, source, colour)
    Main->>Crowd: setTouch(on) and setCardVeil(window)
```

### Module guide

| Module | Responsibility |
|---|---|
| [`CrowdLayout.ts`](Assets/Scripts/CrowdLayout.ts) | A grid per density with one slot kept for you, so your own square metre holds the density minus one other people. Footprints never overlap. The count square is placed on the grid so it always holds exactly the density. |
| [`BreathingRoomGeometry.ts`](Assets/Scripts/BreathingRoomGeometry.ts) | Height caps for the 25 cm clearance, the floor tiles, the count cell, the card veil and the hand-touch test. |
| [`BreathingRoomCrowdMotion.ts`](Assets/Scripts/BreathingRoomCrowdMotion.ts) | Step-ins from 40 cm further away (never nearer) with two footfalls, idle drift and glances aside, the push with its lean limit, and where the count-along numbers go. |
| [`BreathingRoomFigureMesh.ts`](Assets/Scripts/BreathingRoomFigureMesh.ts) | Builds the people in code with MeshBuilder: 16 looks and three levels of detail (at most 1500, 760 and 320 triangles), so the roughly 215 people at 6 per m² stay under about 160k triangles. |
| [`BreathingRoomState.ts`](Assets/Scripts/BreathingRoomState.ts) | The state machine for feel, eye test and summary, plus every string shown on screen. |
| [`BreathingRoomMain.ts`](Assets/Scripts/BreathingRoomMain.ts) | Anchors the stage under you, runs the flow, pushes view state into the UI, and exposes `getTestSnapshot()` for LEAF. |
| [`BreathingRoomCrowdController.ts`](Assets/Scripts/BreathingRoomCrowdController.ts) | The pool of up to 500 figures, levels of detail by distance, motion, the card veil and the touch light. |
| [`BreathingRoomFloorGuides.ts`](Assets/Scripts/BreathingRoomFloorGuides.ts) | The 1 m count square, one tile per person, a 60 × 30 cm oval as a rough outline of one standing person (a drawing aid, not a measured figure) and the eye-test barrier line. |
| [`BreathingRoomEyeTestController.ts`](Assets/Scripts/BreathingRoomEyeTestController.ts) | Places the judged crowd 3 m ahead and lights one square metre's heads one by one. |
| [`BreathingRoomAudioController.ts`](Assets/Scripts/BreathingRoomAudioController.ts) | The spatial murmur ramped by density, the heartbeat at 4 and 6 per m², and the tick, chime and wrong-answer tone. |
| `*UI.ts`, [`UIKitHelpers.ts`](Assets/Scripts/UIKitHelpers.ts) | The level card, answer row and summary card, built in TypeScript on UIKit 4.0 and InteractionKit 4.0. |
| [`BreathingRoomFigure.graphShader`](Assets/Materials/BreathingRoomFigure.graphShader) | Vertex colours, a soft rim and the card window. |
| [`tools/heartbeat.py`](tools/heartbeat.py) | Synthesises the heartbeat loop, with no samples and no dependencies. |

---

## Safety by construction: the 25 cm rule

No virtual person ever comes within **25 cm of your eyes**, even during the push. The maths guarantees
it, and LEAF measures it on the live scene.

```mermaid
flowchart LR
    A["Layout grid<br/>one slot kept for you"] --> B["capHeights<br/>a figure that would come within<br/>25 cm + 4 cm margin of the eyes<br/>is made shorter"]
    B --> C["Push lean limit<br/>each lean is held to the slack<br/>left in that person's clearance"]
    C --> D["Turning in place<br/>clearance is round about each<br/>person's axis, so turning<br/>never changes it"]
    D --> E{{"LEAF Done2 measures<br/>live transforms:<br/>nearest 28.7 cm at worst"}}
```

- A step-in always starts **further away** than the final spot, never nearer.
- The 4 cm margin covers sway and mesh tolerance.
- Eye height is a setting (160 cm by default), because the floor is not sensed.

---

## Tests

### Node tests: the maths

```bash
npm test
```

**55 tests** of the pure modules, run with Node's built-in test runner, with nothing to install. They
cover layout counts, the 25 cm clearance, the lean limit, the mesh triangle budget, winding and
footprint, step-in and idle-turn motion, the touch test, where the count-along numbers go, the state
machine and every on-screen string.

### LEAF tests: the live Lens

Five scenarios in [`Assets/Tests/`](Assets/Tests), one for each done criterion in
[`devpost/design-brief.md`](devpost/design-brief.md). They **pinch the real buttons** in the Lens Studio
preview and read the live scene through `BreathingRoomMain.getTestSnapshot()` and the `Figure_*`
transforms.

| # | Scenario | What it checks | Result |
|:---:|---|---|:---:|
| 1 | Levels and the count square | The intro, then 1 → 2 → 4 → 6: the square holds exactly the card's number each time, and the breathing room is right | ✅ |
| 2 | Danger at 6 per m² | Danger colour, the exact line, 6 tiles, the veil, the push, the heartbeat, and a simulated hand that lights someone up and lets go. Nearest figure 28.7 cm from the eyes at worst | ✅ |
| 3 | Eye test and reveal | Judged crowd more than 3 m ahead, barrier on, heads light one at a time and are numbered 1 to n, the right verdict, heartbeat silent | ✅ |
| 4 | Summary | Five rounds (3 right, 2 wrong) → "3 of 5 right", one chip per round, the best-score line and the exact rule | ✅ |
| 5 | Start again | From feel mode, mid eye test and the summary: back to 1 per m², with no figure left behind | ✅ |

To run them, open the **LEAF** panel in Lens Studio and run the scenarios registered by
`BreathingRoomLeafIndex` (on the `LeafIndex` scene object).

---

## How it was built

Built for the Devpost hackathon **Learn AR with SPECS** with Lens Studio 5.25.1, the **Lens Studio MCP
server** and **CLAD** (Claude Code with the `ls-clad` plugin).

```mermaid
flowchart LR
    A["My answers<br/>docs/planning-answers.md"] -->|plan-lens| B["Design brief<br/>devpost/design-brief.md<br/>with 5 done criteria"]
    B -->|CLAD via the<br/>Lens Studio MCP server| C["Scene · scripts<br/>UI · LEAF tests"]
    C --> D

    subgraph D["Every change after that"]
        direction LR
        R["Recompile"] --> P["Run the preview"]
        P --> I["Pinch the buttons"]
        I --> S["Capture the screen"]
        S --> F["Fix"]
        F --> R
    end

    D --> T["npm test 55/55<br/>LEAF 5/5"]
```

1. **Plan.** `plan-lens` turned my answers into a design brief: the experience, the levels, a UI system
   for an additive display, and five testable done criteria. The full plan, including the UI palette
   and the sources, is in [`docs/project-plan.md`](docs/project-plan.md).
2. **Build.** CLAD built the first version from the brief through the Lens Studio MCP server: scene,
   scripts, UI and LEAF tests.
3. **Iterate.** Each later pass (the people built in code, the push, the intro, the review chips, the
   heartbeat, touch) ran the same loop through the MCP tools: recompile, run the preview, pinch the
   buttons, capture the screen, run LEAF, fix. Every pass ended with both test suites passing.
4. **Share.** The website in `web/` reuses the Lens's pure modules as they are, so anyone can try the
   crowd in a browser.

---

## Where every number comes from

Every number on screen has a source line under it. All thresholds come from crowd scientist
**G. Keith Still**. Other researchers draw the lines differently (John Fruin's level-of-service scheme,
for example). This Lens uses Still's figures throughout, so the cards agree with each other.

| On screen | Source |
|---|---|
| 2 per m²: "Busy. Events are typically assessed at 2 per m²." | G. Keith Still, [Static crowd density (UK event guidance)](https://gkstill.com/Support/crowd-density/CrowdDensity-1.html) |
| 4 per m²: "Above 4 per m²: significant risk of crushes and falls." | G. Keith Still, [PhD chapter 2 (2011 update)](https://gkstill.com/CV/PhD/Chapter2.html) |
| 6 per m²: "Jammed so tight you can no longer choose where you go." | Guardian graphic ["Risk of accidents in a moving crowd"](https://interactive.guim.co.uk/uploader/embed/2015/10/hajj_risk-zip/giv-31114SO37WRcmf93V/), credited to Keith Still and the Fire Safety Engineering Group, University of Greenwich |
| 6 per m² push: "Packed this tight, one slight push moves everyone." | G. Keith Still, [interviewed by NPR, 10 Nov 2021](https://www.npr.org/2021/11/10/1054428087/after-astroworld-a-crowd-scientist-explains-the-deadly-dynamics-of-crowd-surges) |
| Eye-test bands: Safe up to 2, Rising 3 to 4, Danger 5 or more | G. Keith Still: 5 per m² ["should be the UPPER limit for standing/viewing spaces"](https://gkstill.com/Support/crowd-density/CrowdDensity-1.html) |
| Summary rule: "Above 4 per m²: stop people coming in." | G. Keith Still, as above |

---

## Privacy and safety

- **The crowd is virtual.** The Lens never uses the camera to sense, count, recognise or record real
  people.
- **Hands are only compared with the virtual people,** frame by frame, and never stored.
- **The only thing saved** is your best score for each round count, on this device. Nothing about you
  is stored.
- **No disaster images and no victims.** The wording stays sober, and every figure has a source.

---

## Known limitations

- The frame rate on Spectacles at 6 per m² has not been measured yet. If it drops, set the Main
  script's `patchSizeM` to 5.
- Eye height is assumed (160 cm, adjustable) and the floor is not sensed, so a life-size crowd passes
  through real furniture.
- On the additive display, dark hair reads as partly see-through, and a head behind the card can show
  above its top edge.

---

## Repository map

```text
BreathingRoom/
├── BreathingRoom.esproj        Lens Studio project (open this)
├── Assets/
│   ├── Scene.scene             the scene
│   ├── Scripts/                Lens TypeScript: flow, controllers, UI, pure maths modules
│   ├── Tests/                  LEAF scenarios and helpers
│   ├── Materials/              figure shader, figure and floor materials
│   ├── GeneratedSFX/           murmur, heartbeat, tick, chime, wrong tone (synthesised)
│   ├── Icons/                  white button icons
│   └── Render/                 camera texture, render target, environment map
├── Packages/                   UIKit, InteractionKit, Motion, Icons, LEAF (+ Bitmoji 3D for LEAF)
├── tests/                      Node tests for the pure modules (npm test)
├── tools/heartbeat.py          heartbeat synthesiser
├── web/                        the website: browser version of the Lens (Vite + three.js)
│   ├── index.html              the landing page
│   ├── src/main.ts             page sections: levels, gallery, links
│   ├── src/experience/         the crowd in three.js, flow, sound, From above map
│   └── public/                 favicon and social preview image
├── vercel.json                 Vercel build settings (install, build, output)
├── .vercelignore               what Vercel skips when it uploads
├── docs/
│   ├── project-plan.md         full plan: UI system, done criteria, sources
│   ├── planning-answers.md     answers given to plan-lens
│   └── screenshots/            Lens captures used in this README and on the site
└── devpost/
    └── design-brief.md         the design brief the Lens was built from
```

---

<div align="center">

**Next time the crowd keeps coming, you'll know what six looks like, before you're inside it.**

<sub>Breathing Room · built for Learn AR with SPECS · numbers from G. Keith Still</sub>

</div>
