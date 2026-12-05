# Breathing Room: demo video script

Target length **2:50** (the limit is 3:00). Recorded from Lens Studio's Preview panel, voice-over in
English. About 340 words of voice-over (about 2:25 of speech), read calmly (about 140 words a minute), with pauses where
the Lens itself does the talking.

The order follows the judging criteria: the idea in the first 20 seconds, the design while you
stand in the crowd, then how it was built (CLAD, Lens Studio, the MCP server, LEAF), then the
sources.

---

## Before you record

- **Preview:** Spectacles device, Interactive mode, panel as large as the screen allows. Reset the
  preview before every take, so the intro card comes first and nothing is left over.
- **Pinch gaps:** wait at least 1.5 s between pinches. The Lens ignores a second press within
  0.75 s.
- **Timings the Lens sets:**
  - The meaning line on the card fades 6 s after each level change, so say its line straight away.
  - At 6 per m² the first push comes about 7 s after the crowd settles, then again after each
    12 s pause.
  - In the eye test, the heads light 0.35 s apart.
- **Stay put.** Look around with the mouse but don't walk (WASD): the Lens is built for standing
  still, and walking takes you through people.
- **Sound:** the murmur and the heartbeat are part of the story. macOS's own screen recording
  (Cmd+Shift+5) records the microphone, not app sound. If your recording has no Lens sound, record
  with OBS (macOS Screen Capture source, with app audio) instead.
- **Voice:** record the voice-over separately, in a quiet room with soft furnishings, phone or
  headset mic about 15 cm away. Your own voice is better than a synthetic one.
- **Nothing private on screen:** no email, and never `.mcp.json`, `ls-live-instance.json` or
  `spk_debug_key.pem` (they hold keys or tokens). Close other tabs and notifications.
- **Takes:** record each shot 2 or 3 times; you pick the best in the edit.

---

## Shot list

### 1. Cold open (0:00–0:12)

- **On screen:** already at 6 per m². The card is red; turn slowly to the left, then back.
  Heartbeat audible.
- **Do:** reset, Begin, More people ×3, wait for the crowd to settle, then start recording this
  shot.
- **Say** (start after a one-second beat): "Six people per square metre: jammed so tight you can
  no longer choose where you go. From inside, it's hard to see coming."
- **Text on screen:** none. The card says it.

### 2. Title (0:12–0:22)

- **On screen:** title card over a blurred frame of the crowd:
  **Breathing Room**, then underneath "See a dangerous crowd before you're inside one."
  Small line: "A Snap Spectacles Lens · Learn AR with SPECS".
- **Say:** "Breathing Room is a Spectacles Lens for festival volunteers, stewards and anyone at
  big crowds. Stand inside one, then train your eye."

### 3. Intro (0:22–0:30)

- **On screen:** the intro card in the empty room. Pinch **Begin**.
- **Say:** "The crowd is virtual and life-size. You stay put; the people come to you."

### 4. The crowd builds (0:30–1:05)

- **Do and say, in order:**
  1. **1 per m²** (just after Begin). Point the view down at the floor square.
     "One person per square metre: room to move. The square on the floor always holds exactly as
     many people as the card says."
  2. Pinch **More people** → 2.
     "Two: busy. Events are typically assessed at this level."
  3. Pinch **More people** → 4.
     "Four. Above this, the risk of crushes and falls is significant. The murmur grows, and a
     heartbeat comes in."
  4. Pinch **More people** → 6. Let the card turn red and pulse. Hold 2 s in silence.
     "Six. Your breathing room: zero point one seven square metres each."
  5. Wait for the push to cross the crowd.
     "Then a push runs through. Packed this tight, one slight push moves everyone."
- **Text on screen:** none needed; the card shows the number, the scale and the source each time.

### 5. Reach out (1:05–1:17)

- **On screen:** a simulated hand reaching into the crowd at 6 per m²; the two people it passes
  through light up.
- **How to film it:** open the LEAF panel, record the preview while the scenario
  **done-2-danger-at-6** runs (about 35 s), and use its last few seconds, where LEAF's hand reaches
  in. If the hand doesn't show in the recording, use `devpost/captures/touch-6-per-m2.png` with a
  slow zoom instead.
- **Say:** "Reach out, and whoever your hand goes into lights up. To reach the second row, your arm
  goes through the person in front."
- **Text on screen:** "Simulated hand (LEAF test)". Say it honestly: the preview's mouse can't
  move a real hand.

### 6. The eye test (1:17–1:57)

- **Do:** from 6 per m², pinch **Test my eye**.
  - Round 1: answer **right**. Let the heads light and the numbers count up.
  - Round 2: answer **wrong** on purpose.
  - Rounds 3 to 5: answer any way; speed this part up 4× in the edit.
  - Stop on the summary card.
- **Say:**
  - At the prompt: "Now the test. A crowd stands three metres ahead. Safe, rising, or danger?"
  - During the count: "After you answer, one square metre lights up and its heads are counted for
    you, one by one. That's the skill: count the heads in one square metre."
  - Round 2 verdict: "Get it wrong, and you see by how much."
  - On the summary: "Five rounds, then your score, every round, and one rule to take home: above
    four per square metre, stop people coming in."
- **Text on screen:** over the sped-up part, "Rounds 3–5 (4× speed)".

### 7. How it was built (1:57–2:35)

- **On screen,** quick cuts of 4 to 6 seconds each:
  1. `devpost/design-brief.md` scrolling.
  2. The Claude Code chat with lens-studio MCP tool calls: run the preview, pinch a button,
     capture the screen, run LEAF.
  3. The LEAF panel: all five scenarios green.
  4. A terminal: `npm test` ending in `# pass 54`.
  5. A close-up of the people at 6 per m² (different heights, clothes and hair).
- **Say:** "I planned it with plan-lens, which turned my answers into a design brief. CLAD built
  it from that brief through the Lens Studio MCP server, and every change since ran the same
  loop: recompile, run, pinch, capture, fix. The people are built in code, two hundred and
  fifteen at six per square metre, and none comes closer than twenty-five centimetres to your
  eyes. Five LEAF tests press the real buttons and check it; fifty-four Node tests check the
  maths."
- **Text on screen,** one line per cut: "plan-lens → design brief", "CLAD + Lens Studio MCP",
  "LEAF: 5 of 5", "54 Node tests".

### 8. Sources and close (2:35–2:50)

- **On screen:** a card listing the sources (the table from the README, small type), then the end
  card: **Breathing Room**, "See a dangerous crowd before you're inside one.", the repo link.
- **Say:** "Every number shows its source: crowd scientist Keith Still. The crowd is virtual;
  nothing real is counted or recorded. Breathing Room: see a dangerous crowd before you're inside
  one."

---

## If it runs long

Cut these first, in this order (each saves 3 to 5 s):

1. Shot 6, "Get it wrong, and you see by how much." Keep the wrong-answer shot, without words.
2. Shot 4, the second sentence at 1 per m² (the floor square).
3. Shot 7, the close-up of the people (cut 5).

---

## Edit

- **Canvas:** 1920 × 1080. The preview is square, so put it in the middle on a blurred copy of
  itself. Put shot 7's lines in the side space.
- **Sound:** keep the Lens audio about 18 dB under the voice. Raise it for the 2 s of silence at
  6 per m² and during the push. No music is needed.
- **Captions:** burn in subtitles of the voice-over (YouTube's automatic ones can mishear "m²" and
  "LEAF").
- **Before uploading,** watch it once with the sound off, then once with your eyes closed. Each
  should still make sense.

## YouTube

- **Visibility:** Public (required). Audience: "No, it's not made for kids".
- **Title:** Breathing Room: stand inside 6 people per m² (Snap Spectacles Lens, Learn AR with
  SPECS)
- **Description:**

  ```
  Breathing Room is a Snap Spectacles Lens that puts you inside a life-size virtual crowd at 1, 2, 4
  and 6 people per square metre, then trains you to judge crowd density by eye.

  Built with Lens Studio 5.25.1, the Lens Studio MCP server and CLAD (Claude Code) for the Devpost
  hackathon Learn AR with SPECS.

  Code and README: <repo link>

  Every number on screen is sourced, from crowd scientist G. Keith Still (sources in the README).
  The crowd is virtual: the Lens never counts, recognises or records real people.
  ```

- **After upload:** put the link in the README's "Video:" line and on the Devpost form.
