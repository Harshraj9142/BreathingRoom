# plan-lens: paste-ready answers

plan-lens asks one question at a time. Paste the matching answer below, and change any words you like: these are your decisions.

---

**1. The idea** ("What would you like to make for glasses?")

A crowd-safety trainer called Breathing Room. In a crowd crush people die because the crowd gets too dense to breathe, not because they panic. Volunteers and marshals are rarely trained to judge density by eye. I want people to stand inside a life-size crowd at 1, 2, 4 and 6 people per square metre, and then practise judging density from the outside.

**2. The spatial moment** ("Picture the moment your Lens is at its best")

I'm standing in an empty square. Each pinch fills in life-size people around me: 1, 2, 4, then 6 per square metre. A glowing 1 m square on the floor just ahead always holds exactly that many people. At 6, that square splits into six tiles, each 41 cm wide, and the card turns red: "Jammed so tight you can no longer choose where you go." I turn my head and there is nowhere to step.
- Why glasses: it draws in the world (the crowd is around my own body at real size) and it leaves my body free (I turn and look over shoulders).
- On a phone it would be just a number or a top-down diagram.

**3. Product or overlay**

A product: a trainer. The crowd is virtual. It never senses, counts, recognises or records real people, so no stand-in is needed.

**4. Where things live**

- The crowd stands on the floor around me in a 6 × 6 m patch. People are 140 to 190 cm tall and all face the same way, as if towards a stage. Figure meshes use a 45 × 28 cm footprint so they never intersect.
- The count square is a 100 × 100 cm outline on the floor, its centre 70 to 100 cm in front of me. It lines up with the crowd's grid at each level.
- The level card is about 36 × 20 cm, 100 cm ahead and 20 cm below eye level, just above the count square, facing me. It shows the big number, one meaning line and a small source line.
- In the eye test I stand behind a glowing barrier line at my feet. A 3 × 3 m crowd starts 3 m ahead. The three answer buttons sit 80 cm ahead and 25 cm below eye level.

**5. Hands**

Pinch only, on big buttons: More people, Fewer, Test my eye, Safe, Rising, Danger, Next and Start again. No custom gestures and no voice.

**6. When it shows**

- The density number is always on the card. The meaning line shows for 6 seconds after each change, then fades.
- A soft crowd murmur gets louder with density, so I notice the people behind me.
- In the eye test, feedback appears only after I answer: the heads in one square metre of that crowd light up one by one with a tick, then the true number shows.
- After 5 rounds a summary card shows my score and the rule: "Count the heads in one square metre. Above 4 per m², stop people coming in."

**7. Done criteria**

1. At start I stand in an empty square with a 1 m square outlined on the floor ahead and a card reading "1 / m²". Pinching More people steps to 2, 4 and 6, and the number of people inside the square always equals the number on the card.
2. At 6 per m² the card turns red and reads "Jammed so tight you can no longer choose where you go", the square splits into six tiles, and no figure is closer than 25 cm to my eyes.
3. Pinching Test my eye clears the crowd around me and shows a crowd 3 m ahead. Pinching Safe, Rising or Danger says whether I was right and lights up the heads in one 1 m square one by one.
4. After five answers, a summary card shows my score and the rule "Above 4 per m²: stop people coming in."
5. Start again from anywhere returns to the empty square with no figures left over.

**Extra, for the brief's build notes** (say this when it asks if anything should change)

- Use `Assets/Scripts/CrowdLayout.ts` for all crowd placement, levels and eye-test rounds. It is already tested (`npm test`).
- Visual style:
  - figures with light cyan rim outlines (#BFEFFF) and brighter heads (#E6F8FF)
  - level colours calm #6CFFC4, rising #FFC857, danger #FF4D6D
  - white text, no dark plates
  - new figures fade in from far to near over about 0.9 s
- Every on-screen number has its source line, exactly as in `docs/project-plan.md`.
