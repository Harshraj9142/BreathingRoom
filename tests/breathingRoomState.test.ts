// Node tests for BreathingRoomState: the pure Feel -> eye test -> summary state machine and its
// on-screen text helpers. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Answer } from "../Assets/Scripts/CrowdLayout.ts";
import { LEVELS, correctAnswer, quizRounds } from "../Assets/Scripts/CrowdLayout.ts";
import {
  INTRO_LINE,
  spacePerPersonM2,
  spaceText,
  INTRO_SOURCE,
  BreathingRoomState,
  EYE_PROMPT,
  EYE_BANDS_SOURCE,
  SUMMARY_TIP,
  SUMMARY_RULE,
  SUMMARY_SOURCE,
  numberText,
  densityDigit,
  statusText,
  DENSITY_UNIT,
  INTRO_TAGLINE,
  roundText,
  verdictHeadline,
  verdictDetail,
  scoreText,
  sourceForTone,
  clampRoundCount,
  reviewChip,
  bestText,
} from "../Assets/Scripts/BreathingRoomState.ts";

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

test("initial state: Feel mode at 1 per m², nothing answered", () => {
  const s = new BreathingRoomState(5);
  assert.equal(s.mode, "feel");
  assert.equal(s.levelIndex, 0);
  assert.equal(s.level().density, 1);
  assert.equal(s.canMore(), true);
  assert.equal(s.canFewer(), false);
  assert.equal(s.canTestEye(), false);
  assert.equal(s.score, 0);
  assert.equal(s.lastCorrect, null);
  assert.equal(s.roundDensity(), 0);
});

test("More steps 1 -> 2 -> 4 -> 6 and stops; Test my eye only at 6; Fewer steps back", () => {
  const s = new BreathingRoomState(5);
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    assert.equal(s.canTestEye(), false, `Test my eye offered at ${s.level().density} per m²`);
    assert.equal(s.more(), true);
    seen.push(s.level().density);
  }
  assert.deepEqual(seen, [2, 4, 6]);
  assert.equal(s.levelIndex, 3);
  assert.equal(s.canMore(), false);
  assert.equal(s.more(), false, "More at 6 must refuse");
  assert.equal(s.level().density, 6, "More at 6 must not change the level");
  assert.equal(s.canTestEye(), true);
  assert.equal(s.canFewer(), true);
  assert.equal(s.level().line, LEVELS[3].line);
  assert.equal(s.fewer(), true);
  assert.equal(s.level().density, 4);
  assert.equal(s.canTestEye(), false);
});

test("Fewer at 1 per m² refuses and changes nothing", () => {
  const s = new BreathingRoomState(5);
  assert.equal(s.fewer(), false);
  assert.equal(s.levelIndex, 0);
  assert.equal(s.level().density, 1);
});

test("startEyeTest(seed): 5 seeded rounds, round 0 asking, Feel controls locked", () => {
  for (const seed of SEEDS) {
    const s = new BreathingRoomState(5);
    s.startEyeTest(seed);
    assert.equal(s.mode, "eyeTest");
    assert.equal(s.roundCount, 5);
    assert.deepEqual(s.rounds, quizRounds(seed, 5), `seed ${seed}`);
    assert.equal(s.round, 0);
    assert.equal(s.phase, "asking");
    assert.equal(s.score, 0);
    assert.equal(s.lastCorrect, null);
    assert.equal(s.roundDensity(), s.rounds[0]);
    assert.equal(s.canMore(), false);
    assert.equal(s.canFewer(), false);
    assert.equal(s.canTestEye(), false);
    const before = s.levelIndex;
    assert.equal(s.more(), false);
    assert.equal(s.fewer(), false);
    assert.equal(s.levelIndex, before, "More/Fewer must not move the level during the test");
  }
});

test("rounds is a copy: mutating it does not change the test", () => {
  const s = new BreathingRoomState(5);
  s.startEyeTest(7);
  const first = s.roundDensity();
  const copy = s.rounds;
  copy[0] = 99;
  assert.equal(s.roundDensity(), first);
  assert.deepEqual(s.rounds, quizRounds(7, 5));
});

test("answer flow: one answer per round, reveal before next", () => {
  const s = new BreathingRoomState(5);
  s.startEyeTest(3);
  const d = s.roundDensity();
  const right: Answer = correctAnswer(d);

  assert.deepEqual(s.answer(right), { correct: true, density: d });
  assert.equal(s.score, 1);
  assert.equal(s.lastCorrect, true);
  assert.equal(s.phase, "revealing");

  assert.equal(s.answer(right), null, "a second answer in the same round is ignored");
  assert.equal(s.score, 1);

  assert.equal(s.next(), "eyeTest", "next() before the reveal finishes does nothing");
  assert.equal(s.round, 0);
  assert.equal(s.phase, "revealing");

  s.finishReveal();
  assert.equal(s.phase, "revealed");

  assert.equal(s.next(), "eyeTest");
  assert.equal(s.round, 1);
  assert.equal(s.phase, "asking");
  assert.equal(s.roundDensity(), s.rounds[1]);
});

test("a wrong answer scores nothing and records lastCorrect false", () => {
  const s = new BreathingRoomState(5);
  s.startEyeTest(11);
  const d = s.roundDensity();
  const wrong: Answer = correctAnswer(d) === "Danger" ? "Safe" : "Danger";
  assert.deepEqual(s.answer(wrong), { correct: false, density: d });
  assert.equal(s.score, 0);
  assert.equal(s.lastCorrect, false);
});

test("answer() outside the eye test is refused", () => {
  const s = new BreathingRoomState(5);
  assert.equal(s.answer("Safe"), null);
  assert.equal(s.score, 0);
  assert.equal(s.lastCorrect, null);
  assert.equal(s.mode, "feel");
});

test("full run answering Safe every time: score matches, ends in summary", () => {
  for (const seed of SEEDS.slice(0, 30)) {
    const s = new BreathingRoomState(5);
    s.startEyeTest(seed);
    const rounds = s.rounds;
    const expected = rounds.filter((d) => correctAnswer(d) === "Safe").length;
    for (let i = 0; i < rounds.length; i++) {
      assert.equal(s.round, i);
      assert.equal(s.roundDensity(), rounds[i]);
      const res = s.answer("Safe");
      assert.notEqual(res, null, `seed ${seed} round ${i}`);
      assert.equal(res?.correct, correctAnswer(rounds[i]) === "Safe");
      assert.equal(res?.density, rounds[i]);
      s.finishReveal();
      const mode = s.next();
      assert.equal(mode, i < rounds.length - 1 ? "eyeTest" : "summary", `seed ${seed} after round ${i}`);
    }
    assert.equal(s.mode, "summary");
    assert.equal(s.score, expected, `seed ${seed}: ${rounds}`);
    assert.equal(s.roundDensity(), rounds[rounds.length - 1]);
    assert.equal(s.answer("Safe"), null, "answer() in summary is refused");
    assert.equal(s.score, expected);
    assert.equal(s.next(), "summary", "next() in summary changes nothing");
  }
});

test("reset() from summary returns to Feel at 1 per m²", () => {
  const s = new BreathingRoomState(5);
  s.more();
  s.more();
  s.more();
  s.startEyeTest(5);
  for (let i = 0; i < s.roundCount; i++) {
    s.answer(correctAnswer(s.roundDensity()));
    s.finishReveal();
    s.next();
  }
  assert.equal(s.mode, "summary");
  assert.equal(s.score, 5);
  s.reset();
  assert.equal(s.mode, "feel");
  assert.equal(s.levelIndex, 0);
  assert.equal(s.level().density, 1);
  assert.equal(s.score, 0);
  assert.equal(s.lastCorrect, null);
  assert.equal(s.phase, "asking");
  assert.equal(s.roundDensity(), 0);
});

test("round count is rounded and clamped to 3..6", () => {
  assert.equal(new BreathingRoomState(10).roundCount, 6);
  assert.equal(new BreathingRoomState(1).roundCount, 3);
  assert.equal(new BreathingRoomState(5).roundCount, 5);
  assert.equal(clampRoundCount(10), 6);
  assert.equal(clampRoundCount(1), 3);
  assert.equal(clampRoundCount(4.6), 5);
  assert.equal(clampRoundCount(4.4), 4);
  const s = new BreathingRoomState(6);
  s.startEyeTest(9);
  assert.equal(s.rounds.length, 6);
  assert.deepEqual(s.rounds, quizRounds(9, 6));
});

test("the v2 level card's digit, unit, status and tagline", () => {
  assert.equal(densityDigit(6), "6");
  assert.equal(DENSITY_UNIT, "people per m²");
  // The status pill uses the eye-test band names, so the card teaches the answers' words.
  for (const l of LEVELS) assert.equal(statusText(l.density), correctAnswer(l.density).toUpperCase());
  assert.deepEqual(LEVELS.map((l) => statusText(l.density)), ["SAFE", "SAFE", "RISING", "DANGER"]);
  assert.ok(!/[0-9]/.test(INTRO_TAGLINE), "the tagline carries no number (every number needs a source)");
});

test("on-screen text helpers are exact", () => {
  assert.equal(numberText(6), "6 / m²");
  assert.equal(numberText(1), "1 / m²");
  assert.equal(roundText(5, 5), "Round 5 of 5");
  assert.equal(roundText(1, 5), "Round 1 of 5");
  assert.equal(verdictHeadline(true), "Right");
  assert.equal(verdictHeadline(false), "Not quite");
  assert.equal(verdictDetail(5), "That was 5 per m²: Danger.");
  assert.equal(verdictDetail(2), "That was 2 per m²: Safe.");
  assert.equal(verdictDetail(3), "That was 3 per m²: Rising.");
  assert.equal(scoreText(4, 5), "4 of 5 right");
  assert.equal(EYE_PROMPT, "How dense is the crowd ahead?");
  assert.equal(EYE_BANDS_SOURCE, "Source: G. Keith Still");
  assert.equal(SUMMARY_TIP, "Count the heads in one square metre.");
  assert.equal(SUMMARY_RULE, "Above 4 per m²: stop people coming in.");
  assert.equal(SUMMARY_SOURCE, "Source: G. Keith Still");
  assert.equal(sourceForTone("calm"), LEVELS[1].source);
  assert.equal(sourceForTone("rising"), LEVELS[2].source);
  assert.equal(sourceForTone("danger"), "Source: G. Keith Still");
});

test("results record every answered round in order, and reset with a new test", () => {
  const st = new BreathingRoomState(5);
  st.more(); st.more(); st.more();
  st.startEyeTest(7);
  const rounds = st.rounds;
  const expected: Array<{ density: number; correct: boolean }> = [];
  for (let i = 0; i < rounds.length; i++) {
    const right = correctAnswer(rounds[i]);
    const pick = i % 2 === 0 ? right : right === "Safe" ? "Danger" : "Safe";
    st.answer(pick);
    expected.push({ density: rounds[i], correct: i % 2 === 0 });
    st.finishReveal();
    st.next();
  }
  assert.deepEqual(st.results, expected);
  const copy = st.results;
  copy[0].correct = !copy[0].correct;
  assert.deepEqual(st.results, expected, "results is a copy");
  st.reset();
  assert.deepEqual(st.results, []);
});

test("summary review and best-score text", () => {
  assert.deepEqual(reviewChip({ density: 6, correct: true }), { top: "6 / m²", bottom: "right", missed: false });
  assert.deepEqual(reviewChip({ density: 2, correct: false }), { top: "2 / m²", bottom: "missed", missed: true });
  assert.equal(bestText(3, -1, 5), "Best so far: 3 of 5", "first run on this device");
  assert.equal(bestText(4, 3, 5), "New best: 4 of 5");
  assert.equal(bestText(3, 3, 5), "Best so far: 3 of 5", "a tie is not a new best");
  assert.equal(bestText(2, 4, 5), "Best so far: 4 of 5");
});

test("intro line names the first and last level densities and carries a source", () => {
  assert.equal(INTRO_LINE, "Feel a crowd build from 1 to 6 people per m², then test your eye.");
  assert.ok(INTRO_LINE.includes(`${LEVELS[0].density} to ${LEVELS[LEVELS.length - 1].density}`));
  assert.match(INTRO_SOURCE, /^Source: /);
});

test("breathing room per person: 1 / density m², two decimals", () => {
  assert.deepEqual(LEVELS.map((l) => spacePerPersonM2(l.density)), [1, 0.5, 0.25, 0.17]);
  assert.equal(spaceText(spacePerPersonM2(6)), "Breathing room: 0.17 m²");
  assert.equal(spaceText(1), "Breathing room: 1 m²");
  assert.equal(spaceText(0.3333), "Breathing room: 0.33 m²");
});
