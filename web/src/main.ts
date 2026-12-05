import "./styles.css";
import { LEVELS, patternFor } from "@lens/CrowdLayout";
import { numberText, spacePerPersonM2 } from "@lens/BreathingRoomState";
import { GITHUB_URL, YOUTUBE_ID } from "./config";
import { Experience } from "./experience/flow";

import feel6 from "@shots/feel-6-per-m2.webp";
import intro from "@shots/intro.webp";
import touch6 from "@shots/touch-6-per-m2.webp";
import round1 from "@shots/eye-test-round-1.webp";
import count from "@shots/eye-test-count.webp";
import verdict from "@shots/eye-test-verdict.webp";
import summary from "@shots/summary.webp";

const TONE_VAR = { calm: "var(--calm)", rising: "var(--rising)", danger: "var(--danger)" } as const;
const LEVEL_LABEL = { calm: "Calm", rising: "Rising", danger: "Danger" } as const;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

// Links
document.querySelectorAll<HTMLAnchorElement>("[data-github]").forEach((a) => (a.href = GITHUB_URL));

// Hero
const hero = $<HTMLImageElement>("#hero-img");
hero.src = feel6;

// Levels: one square metre per level, people placed by CrowdLayout's own pattern.
$("#level-grid").innerHTML = LEVELS.map((level) => {
  const dots = patternFor(level.density)
    .map(([x, z]) => `<ellipse cx="${50 + x}" cy="${50 - z}" rx="${45 / 2 - 1}" ry="${28 / 2 - 1}" />`)
    .join("");
  const tiles =
    level.density > 1
      ? patternFor(level.density)
          .map(([x, z], _i, all) => {
            const cols = new Set(all.map((p) => p[0])).size;
            const rows = new Set(all.map((p) => p[1])).size;
            const w = 100 / cols;
            const d = 100 / rows;
            return `<rect x="${50 + x - w / 2}" y="${50 - z - d / 2}" width="${w}" height="${d}" />`;
          })
          .join("")
      : "";
  return `
    <article class="level" style="--tone:${TONE_VAR[level.tone]}">
      <svg viewBox="-6 -6 112 112" role="img" aria-label="${level.density} people in one square metre">
        <rect class="sq" x="0" y="0" width="100" height="100" rx="3" />
        <g class="tiles">${tiles}</g>
        <g class="people">${dots}</g>
      </svg>
      <div class="level-body">
        <p class="level-tag">${LEVEL_LABEL[level.tone]}</p>
        <h3>${numberText(level.density)}</h3>
        <p class="level-line">${level.line}</p>
        <p class="level-space"><b>${spacePerPersonM2(level.density)} m²</b> each</p>
        ${level.source ? `<p class="level-source">${level.source}</p>` : ""}
      </div>
    </article>`;
}).join("");

// Gallery
const shots: Array<[string, string, string]> = [
  [intro, "Intro", "An empty room and one rule: stay put, the crowd comes to you."],
  [feel6, "6 per m²", "The card turns red. Each person's breathing room is down to 0.17 m²."],
  [touch6, "Reach out", "At 6 per m², an arm stretched to the second row goes through the person in front."],
  [round1, "The question", "A crowd stands 3 m ahead. Safe, Rising or Danger?"],
  [count, "The count", "One square metre lights up and its heads are numbered: 1, 2, 3, 4."],
  [verdict, "The verdict", "A wrong answer shows the real density, so you see how far off you were."],
  [summary, "Summary", "Your score, every round, your best so far, and the rule to take home."],
];
$("#gallery").innerHTML = shots
  .map(
    ([src, title, text]) => `
    <figure class="shot">
      <img src="${src}" alt="${title}: ${text}" loading="lazy" decoding="async" width="1400" height="1400" />
      <figcaption><b>${title}</b>${text}</figcaption>
    </figure>`,
  )
  .join("");

// Video (only when a YouTube id is set in config.ts)
if (YOUTUBE_ID) {
  $("#video").hidden = false;
  $("#video-frame").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(YOUTUBE_ID)}" title="Breathing Room demo video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
}

// Navigation
const nav = $("#nav");
const menu = $<HTMLButtonElement>(".menu");
menu.addEventListener("click", () => {
  const open = menu.getAttribute("aria-expanded") !== "true";
  menu.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("open", open);
});
nav.querySelectorAll("#nav-links a").forEach((a) =>
  a.addEventListener("click", () => {
    menu.setAttribute("aria-expanded", "false");
    nav.classList.remove("open");
  }),
);
const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 12);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Reveal sections as they scroll in
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
  { threshold: 0.12 },
);
document.querySelectorAll("main > section").forEach((s) => io.observe(s));

// The experience
const stage = $("#stage");
new Experience(
  stage,
  $("#card"),
  $("#mode-pill"),
  $<HTMLCanvasElement>("#crowd"),
  $("#labels"),
  $<HTMLCanvasElement>("#minimap"),
  $<HTMLButtonElement>("#sound"),
);
$<HTMLButtonElement>("#fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void stage.requestFullscreen?.();
});
