# Breathing Room: build plan

**Learn to see a deadly crowd before you're inside one.**
A SPECS Lens for Learn AR with SPECS (Devpost). Deadline: 7 Dec 2026, 5:00 PM EST (8 Dec, 3:30 AM IST).

---

## 1. The pitch (first 10 seconds of the video)

> In a crowd crush, nobody has to panic and nobody has to fall. The crowd just gets too dense to breathe.
> Breathing Room puts you inside six people per square metre, then teaches you to spot it from the outside, before it happens.

Who it is for: festival volunteers, event marshals and anyone who goes to big crowds (melas, temple festivals, concerts, stadium exits, station platforms). Crowd density is a number on a page; this Lens makes it something you stand inside.

---

## 2. How each judging criterion is won

| Criterion | What judges will see |
|---|---|
| **Design** | Density only makes sense at real scale, so the crowd is life-size around you (draws in the world). Info sits on the thing it's about: the count square on the floor ahead, the card above it. Four big pinch targets, no menus. Everything at 0.6 to 1.6 m, a little below eye level, inside the narrow view. Bright outlines and light text, because the display is additive. Crowd sound tells you what is behind you. |
| **Technical Implementation** | `CrowdLayout.ts`: pure maths, exact density per square metre, no two bodies overlap, you take one of the slots. It is tested in Node over hundreds of seeds. Planned with the Devpost plan-lens skill, built with CLAD through the Lens Studio MCP, with a LEAF scenario for every done criterion. |
| **Innovation / Idea** | Nobody has used glasses to train the eye for crowd density. The "aha": at 6 per m², each person gets a tile 50 cm wide and 33 cm deep (0.17 m²), and you see those tiles on the floor in front of you. |
| **Presentation** | The hook above, then the 1→2→4→6 fill in the first 40 seconds, then the eye test. Every number has a source on screen and in the README. |

---

## 3. My answers for the plan-lens interview

plan-lens asks these one at a time. These are our decisions; answer in your own words.

1. **The idea.** A trainer that lets you stand inside a crowd at real density and then learn to judge density by eye, so volunteers and marshals can spot a dangerous crowd before a crush.
2. **The spatial moment.** I stand in an empty square. Each pinch fills people in around me at real size: 1, 2, 4, then 6 per square metre. A glowing 1 m square on the floor in front of me shows exactly that many people inside it. At 6, the square is split into six tiles, each 50 cm wide and 33 cm deep, and the card says "Jammed so tight you can no longer choose where you go."
   - Why glasses: on a phone, 6 per m² is a number. Here people stand around me at real size, and I can turn my head and see there is nowhere to step.
3. **Product or overlay.** A product: a trainer. The crowd is virtual. It never senses, counts or records real people. No stand-in is needed.
4. **Where things live.**
   - Crowd: a 6 m × 6 m patch around me, people 140 to 190 cm tall, facing the same way (towards a stage).
   - Count square: 100 × 100 cm outline on the floor, its centre 70 to 100 cm in front of me. At each level it glides (400 ms) to line up with the new crowd's grid, so it always holds exactly that many people.
   - Level card: 36 × 20 cm, 100 cm ahead, 20 cm below eye level, facing me, just above the count square.
   - Buttons: on the card's lower edge.
   - Eye test: a crowd patch 3 × 3 m whose near edge is 3 m ahead, behind a glowing barrier line at my feet. The answer buttons sit 80 cm ahead, 25 cm below eye level.
5. **Hands.** Pinch only. Big buttons: `More people`, `Fewer`, `Test my eye`, then `Safe` / `Rising` / `Danger`, `Next`, `Start again`. No custom gestures, no voice.
6. **When it shows.**
   - The card shows the density number all the time. The meaning line shows for 6 s after each change, then fades to the number.
   - Crowd sound (a soft murmur) gets louder with density, so you notice the people behind you.
   - In the eye test, feedback appears only after you answer.
7. **Done criteria.** See section 6.

---

## 4. Visual design system

The display is additive: black is transparent, so dark plates vanish. Everything is built from light.

### Palette
| Token | Hex | Use |
|---|---|---|
| `person-rim` | `#BFEFFF` | Outline / fresnel glow of each figure. Fill alpha ≤ 0.15. |
| `person-head` | `#E6F8FF` | Heads, slightly brighter, so counting heads is easy. |
| `calm` | `#6CFFC4` | 1 to 2 per m²: count square, number, tiles. |
| `rising` | `#FFC857` | 3 to 4 per m². |
| `danger` | `#FF4D6D` | 5 to 6 per m². A coral-pink red, because pure red reads dim on additive displays. |
| `text-primary` | `#FFFFFF` | Numbers and headlines. |
| `text-secondary` | `#CFE8FF` | Meaning line and sources. |
| `ui-plate` | `#FFFFFF` at 6 to 10 % | Card body: a faint frosted edge, never a dark plate. |

### Type (at about 100 cm)
- Density number: about 7 cm cap height, bold (`4 / m²`).
- Meaning line: about 2.4 cm, 1 to 2 lines, maximum 60 characters.
- Source line: about 1.4 cm, `text-secondary`, always visible (e.g. "Source: G. Keith Still").
- Button labels: about 2.4 cm on targets at least 10 × 6 cm.

### Components
- **Count square**: 100 cm floor outline, 1.2 cm line, glow in the level colour. It glides 400 ms to the crowd's grid at each level. At each level it splits into N faint tiles ("the space each person gets"), and a 60 × 30 cm oval, a rough outline of one standing person, shows how little fits (a drawing aid, not a claim). Figure meshes use a 45 × 28 cm footprint so they never intersect (a modelling choice, not a claim).
- **Level card**: number, meaning line, source, buttons. The colour accent animates between levels in 400 ms.
- **Figures**: one simple low-poly body (capsule torso plus sphere head), rim-lit, no faces. Nearer figures are slightly brighter; farther ones fade a little (depth cue). Gentle idle sway (±1 cm, 3 to 5 s period, random phase) so the crowd feels alive.
- **Barrier line** (eye test): glowing line on the floor at the user's toes.
- **Head counter** (eye-test feedback): the 1 m square inside the far crowd lights up, its heads light one by one (350 ms each) with a soft tick, then the true number lands on the card.

### Motion
- Fill-in: new figures fade in and rise 10 cm, ordered from far to near, over about 900 ms, so the crowd closes in on you.
- Leaving: reversed, near to far.
- Danger (6 per m²): the card's accent pulses once, slowly. No flashing.

### Sound (spatial)
- Crowd murmur loop: volume by density (1: 0.1, 2: 0.25, 4: 0.55, 6: 0.85).
- Soft tick for each head counted; a low tone on a wrong answer and a light chime on a right one.

---

## 5. Flow

**A. Feel it (start)**
1. Empty square, card reads `1 / m²`, one person in the count square. `More people` is highlighted.
2. Pinch → 2 → 4 → 6. The crowd closes in, the colour shifts calm → rising → danger, and the murmur rises.
3. At 6: the tiles appear, and the card reads "Jammed so tight you can no longer choose where you go."
4. `Test my eye` button appears.

**B. Train your eye (5 rounds)**
1. The crowd around you leaves; you stand behind a barrier line. A crowd patch appears 3 m ahead at a random density (1 to 6).
2. Answer: `Safe` (up to 2) / `Rising` (3 to 4) / `Danger` (5 or more).
3. Feedback: one 1 m square in that crowd lights up, its heads are counted one by one, then "That was 5 per m²: Danger." Then `Next`.

**C. Summary**
- "4 of 5 right." The rule: "Count the heads in one square metre. Above 4: stop people coming in." Plus `Start again`.

---

## 6. Done criteria (each one checkable in Interactive Preview)

1. At start I stand in an empty square with a 1 m square outlined on the floor ahead and a card reading "1 / m²". Pinching `More people` steps to 2, 4 and 6, and the number of people inside the square always equals the number on the card.
2. At 6 per m² the card turns danger colour and reads "Jammed so tight you can no longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm to my eyes.
3. Pinching `Test my eye` clears the crowd around me and shows a crowd 3 m ahead. Pinching `Safe`, `Rising` or `Danger` says whether I was right, and lights up the heads in one 1 m square one by one.
4. After five answers a summary card shows my score and the rule "Above 4 per m²: stop people coming in."
5. `Start again` from anywhere returns to the empty square with no figures left over.

---

## 7. Out of scope
- Counting, recognising or recording real people: never. The crowd is virtual.
- Moving-crowd physics, crowd surges and turbulence (stretch only).
- Running on real SPECS (none available). Real-scale comfort is "feel unproven".

## 8. Risks
- **Performance**: 6 m × 6 m at 6 per m² is about 216 figures. Keep the mesh very low-poly; if the preview drops, use a 5 m patch.
- **Sensitive topic**: no disaster images, no victims, sober wording, every number sourced.
- **Sources disagree**: Still and Fruin give different thresholds. Show the source on every label and say so in the README.
- **Real floor space**: a life-size crowd would pass through real furniture on glasses. Recorded as a known limitation.

---

## 9. Sources: verify the exact wording before submitting

| Claim used on screen | Source |
|---|---|
| "The safety limits for events are typically assessed at 2 people per square metre (UK Event Guidance)" | G. Keith Still, Static crowd density: https://gkstill.com/Support/crowd-density/CrowdDensity-1.html |
| Above 4 per m², "significant risk" of crowd crushing, trips/slips and falls and shockwaves | G. Keith Still, PhD chapter 2 (Update 2011): https://gkstill.com/CV/PhD/Chapter2.html |
| 5 per m² "should be the UPPER limit for standing/viewing spaces" | G. Keith Still: https://gkstill.com/Support/crowd-density/CrowdDensity-1.html |
| About 6 per m², "bodies are jammed together so tightly that they can no longer choose where they go"; up to 4 is safe for moving crowds | Guardian graphic "Risk of accidents in a moving crowd", source credited: Keith Still; Fire Safety Engineering Group, University of Greenwich: https://interactive.guim.co.uk/uploader/embed/2015/10/hajj_risk-zip/giv-31114SO37WRcmf93V/ |
| Approaching 10 per m², people can't breathe | Wikipedia, Crowd collapses and crushes (citing Still) |
| Itaewon 2022: "density was over five people per square metre" | John Drury (University of Sussex), quoted in the Guardian, republished: https://uk.news.yahoo.com/crowd-crushes-disasters-itaewon-happen-043058758.html/ |
| People don't die because they panic | Still, podcast episode on buzzsprout |
| Footprint oval 60 × 30 cm | Drawing aid, not shown as a fact. Checked on 6 Dec: Wikipedia's "approximately 30 by 60 centimetres" cites Tchechne (2022), "Nine per square meter" (Max Planck Society), which does not give that figure. Fruin's "The Causes and Prevention of Crowd Disasters" gives no body size either. Neither is used as a source. |
| Mesh footprint 45 × 28 cm | Modelling choice so figures never intersect; not shown as a fact |

---

## 10. Video (under 3 minutes, public on YouTube)

| Time | Shot |
|---|---|
| 0:00–0:12 | Black screen, the hook line as voice-over. Cut to the empty square. |
| 0:12–0:45 | Pinch 1 → 2 → 4 → 6; the crowd closes in, the murmur rises; the tiles appear; the card turns red. Turn the head: no gap anywhere. |
| 0:45–1:00 | Hold on "Jammed so tight you can no longer choose where you go." Silence for 2 s. |
| 1:00–1:45 | Eye test: two rounds, one right and one wrong, with the heads lighting up one by one. |
| 1:45–2:00 | Summary card. |
| 2:00–2:35 | How it was built: the plan-lens brief, CLAD with the MCP, the LEAF results table, the CrowdLayout tests. |
| 2:35–2:50 | Sources and "not proven" in one card. End on the tagline. |

---

## 11. README outline (public repo)
1. Name, tagline, video link, three GIFs (fill-in, tiles at 6, head count).
2. A "Real / Stand-in / Not built" table (like the strong entries).
3. **For judges, by criterion**: Design / Technical / Innovation / Presentation.
4. Try it in the preview: keys and steps.
5. How it was planned and built (plan-lens → CLAD skills → MCP tools).
6. Tests: the LEAF table and the Node maths tests.
7. Where the numbers come from (sources table).
8. Not proven.

---

## 12. Timeline
- **4 Dec**: install Lens Studio, CLAD and the skill pack; run plan-lens; approve the brief; the CrowdLayout module and tests are in the project.
- **5 Dec**: CLAD builds Feel mode (crowd, count square, card, levels, sound). Walk it, then send design notes.
- **6 Dec**: eye test plus summary, visual polish, LEAF tests, performance pass.
- **7 Dec**: freeze by 11 PM IST, record the video, write the README, make the repo public, submit by 2 AM IST (8 Dec).
