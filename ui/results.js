// The results screen: one session's numbers, who to check on, and the picture.
// Open it as results.html?group=GROUP_ID&session=SESSION_NUMBER.
import { sessionNumbers } from "../core/numbers.js";
import { peopleToCheckOn, REASON_TEXT } from "../core/insights.js";
import { sessionReport } from "../core/report.js";
import { extraCheckInsWarning } from "../core/responses.js";
import { hasNetwork, QUESTIONS } from "../core/questions.js";
import { CHECK_IN_TIMINGS, optionLabel, showsIndividuals, asksInteractions } from "../core/settings.js";
import { el, getParam, urlFor, showError, formatNumber, labelFor, kindTag, answeredWhen, ACTIVITY_TYPES } from "./app.js";
import { drawPicture, pictureKey } from "./picture.js";
import { sessionOverviewData } from "../core/overview.js";
import { openWorkspace, trialMode } from "./workspace.js";

const groupId = getParam("group");
const sessionNumber = Number(getParam("session"));
const main = document.querySelector("main");

let overviewCard;
openWorkspace().then(async ({ data }) => {
  if (!trialMode) ({ overviewCard } = await import("./overview.js"));
  await start(data);
}).catch(showError);

async function start(data) {
  if (!groupId || !Number.isInteger(sessionNumber) || sessionNumber < 1) {
    main.replaceChildren(
      el("p", { className: "error" }, "This link is missing the group or the session number. Open results from a session's screen."),
      el("a", { href: urlFor("groups.html") }, "← All groups"),
    );
    return;
  }

  let group;
  try {
    group = await data.loadGroup(groupId);
  } catch (error) {
    main.replaceChildren(
      el("h1", {}, "Couldn't load these results"),
      el("p", {}, "The link might be wrong, the group might not be shared with you, or the internet might be down."),
      el("a", { href: urlFor("groups.html") }, "← All groups"),
    );
    showError(error);
    return;
  }

  const session = group.sessions.find((s) => s.number === sessionNumber);
  if (!session) {
    main.replaceChildren(
      el("p", { className: "error" }, `${group.name} doesn't have a session ${sessionNumber}.`),
      el("a", { href: urlFor("group.html", { group: group.id }) }, "← Back to the group"),
    );
    return;
  }
  document.title = `Results · Session ${session.number} · ${group.name} · Connected`;
  draw(group, session);
}

function draw(group, session) {
  const report = sessionReport(group, session.number);
  const name = report.activity.word === "Activity" ? "Activity" : `Session ${session.number}`;
  const sessionLink = urlFor("session.html", { group: group.id, session: session.number });
  const reportLink = el("a", { className: "button", href: urlFor("report.html", { group: group.id, session: session.number }) }, "Group report");
  const extra = extraCheckInsWarning(report.participation.extraCheckIns);
  const head = [
    el("a", { className: "crumb", href: sessionLink }, name),
    el("div", { className: "page-head" },
      el("div", {},
        el("p", { className: "eyebrow" }, group.name),
        el("h1", {}, `${name} results`),
        meta(report)),
      el("div", { className: "actions" }, compareLink(group), reportLink)),
    extra ? el("p", { className: "warning" }, extra) : null,
  ];

  // Groups that don't ask who kids worked with or talked to have no network,
  // so everything they collected is on the report instead.
  if (!asksInteractions(group) || !hasNetwork(session)) {
    main.replaceChildren(...head.filter(Boolean), el("p", { className: "alert info" }, report.noNetworkNote));
    return;
  }

  // With nobody here every number is empty, and "Who to check on" would
  // wrongly say everyone connected.
  if (session.present.length === 0) {
    main.replaceChildren(...head.filter(Boolean), el("div", { className: "card empty" },
      el("p", {}, "Nobody is marked as here for this session, so there are no results yet."),
      el("a", { className: "button secondary", href: sessionLink }, "Tick who's here on the session screen")));
    return;
  }

  const named = showsIndividuals(group);
  main.replaceChildren(...[
    head,
    el("nav", { className: "jump", "aria-label": "On this page" },
      el("a", { href: "#interaction" }, "Who connected"),
      el("a", { href: "#belonging" }, "How kids felt"),
      named ? el("a", { href: "#check-on" }, "Who to check on") : null),
    trialMode ? null : overviewCard(sessionOverviewData(group, session.number)),
    interaction(group, session, report),
    belonging(report),
    named ? checkOn(group, session.number) : null,
    pager(group, session.number),
  ].flat().filter(Boolean));
}

// Date · activity · when the check-ins came in · when they were asked.
function meta(report) {
  const a = report.activity;
  const parts = [longDate(a.date), labelFor(ACTIVITY_TYPES, a.activityType),
    answeredWhen(a.answeredFrom, a.answeredTo), optionLabel(CHECK_IN_TIMINGS, a.timing)];
  return el("p", { className: "meta" }, parts.filter(Boolean).map((part) => el("span", {}, part)));
}

// "Thu 27 Nov 2026" from a saved "2026-11-27". Midday, so no time zone can
// move it to another day.
function longDate(date) {
  if (!date) return "";
  return new Date(`${date}T12:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function sectionTitle(kind, title, text) {
  return el("div", { className: "section-title" }, el("h2", {}, kindTag(kind), title), el("p", {}, text));
}

function interaction(group, session, report) {
  const numbers = sessionNumbers(group, session.number);
  const p = report.participation;
  return el("section", { id: "interaction" },
    sectionTitle("interaction", "Who worked with or talked to whom", "A link counts when either kid named the other."),
    el("div", { className: "stats three" },
      stat("Checked in", [String(p.checkedIn), el("small", {}, ` of ${p.attended} here`)],
        p.notCheckedIn === 0 ? "Everyone here checked in" : `${p.notCheckedIn} didn't check in`),
      stat("Connections", String(numbers.links), `Links between the ${numbers.present} kids here`),
      stat("Connections per kid", formatNumber(numbers.averageLinks, 1), "On average"),
    ),
    el("div", { className: "layout" },
      el("div", { className: "card picture-card" },
        el("h3", {}, "Who connected"),
        drawPicture(group, session.number),
        pictureKey(),
        showsIndividuals(group) ? null : el("p", { className: "chip outline lock" }, "Names are hidden: this group has group-only reports")),
      el("div", { className: "stack" },
        el("div", { className: "card" },
          el("h3", {}, "How the connections spread"),
          meter("Share of possible pairs who connected", numbers.density, "fill", "0 · no pairs", "1 · every pair", "Needs at least 2 kids."),
          meter("How much the connections center on one kid", numbers.centralization, "pin", "0 · spread out", "1 · all through one kid", "Needs at least 3 kids.")),
        el("div", { className: "stats two" },
          stat([el("span", { className: "swatch isolate" }), "No reported connections"], String(numbers.isolates), "Answered, named nobody"),
          stat([el("span", { className: "swatch unknown" }), "Not known"], String(numbers.unknown), "Skipped, or didn't check in")),
      ),
    ),
  );
}

// A 0 to 1 number on a track with both ends labelled. Sharing fills the
// track; centering gets a pin, because neither end is better.
function meter(label, value, style, low, high, missing) {
  const known = typeof value === "number";
  const marker = style === "fill"
    ? el("span", { className: "fill", style: `width: ${100 * value}%` })
    : el("span", { className: "pin", style: `left: ${100 * value}%` });
  return el("div", { className: "measure" },
    el("div", { className: "split" }, el("span", {}, label), el("b", { className: "num" }, formatNumber(value, 2))),
    el("div", { className: `meter ${style}`, "aria-hidden": "true" }, known ? marker : null),
    el("div", { className: "meter-ends" }, el("span", {}, low), el("span", {}, high)),
    known ? null : el("p", { className: "small muted" }, missing));
}

// One card per rating question, each on its own scale, never added up.
function belonging(report) {
  const ratings = report.sections.flatMap((s) => s.questions).filter((q) => q.kind === "belonging" && q.average !== undefined);
  return el("section", { id: "belonging" },
    sectionTitle("belonging", "How kids felt about the group",
      "A separate measure from who connected: a quiet kid may still feel they belong. Each question keeps its own scale."),
    ratings.length === 0
      ? el("p", { className: "muted" }, "No belonging questions were asked.")
      : el("div", { className: "layout even" }, ratings.map(ratingCard)),
  );
}

function ratingCard(q) {
  return el("div", { className: "card rating" },
    el("div", { className: "card-head" },
      el("div", {}, el("h3", {}, q.label), el("p", { className: "small muted" }, `${q.min} to ${q.max}`)),
      q.researchTested ? el("span", { className: "chip ok" }, "Research-tested") : null),
    q.answered === 0
      ? el("p", { className: "muted" }, "Nobody has answered this yet.")
      : [
        el("p", { className: "rating-head" },
          el("span", { className: "big" }, formatNumber(q.average, 1)), el("span", { className: "muted" }, `out of ${q.max} · average`)),
        columns(q),
        scaleEnds(q),
      ],
    el("p", { className: "small" }, el("b", {}, String(q.answered)), " answered · ",
      el("span", { className: "chip" }, `${q.skipped} skipped`), " Skips are left out of the average."),
  );
}

// How many kids picked each answer, as small columns, with the average
// marked under them.
function columns(q) {
  const most = Math.max(1, ...q.counts.map((c) => c.count));
  const spot = (100 * (q.average - q.min + 0.5)) / q.counts.length;
  return [
    el("ul", { className: "scale", "aria-label": "How many kids picked each answer" },
      q.counts.map((c) => el("li", { className: "col" },
        el("span", { className: "num", "aria-hidden": "true" }, String(c.count)),
        el("span", { className: c.count === 0 ? "bar-v zero" : "bar-v", style: `height: ${(100 * c.count) / most}%` }),
        el("span", { className: "tick", "aria-hidden": "true" }, String(c.value)),
        el("span", { className: "visually-hidden" }, `${c.label}: ${c.count}`)))),
    el("p", { className: "avg-marker", "aria-hidden": "true" }, el("span", { style: `left: ${spot}%` }, `▲ ${formatNumber(q.average, 1)}`)),
  ];
}

// What each end of the scale means. The circles picture's answers are just
// numbers, so its scoring note from core/questions.js explains them.
function scaleEnds(q) {
  const first = q.counts[0];
  const last = q.counts.at(-1);
  if (first.label === String(first.value)) return el("p", { className: "small muted" }, QUESTIONS[q.id]?.scoring);
  return el("div", { className: "scale-ends" }, el("span", {}, `${first.value} · ${first.label}`), el("span", {}, `${last.value} · ${last.label}`));
}

// The label goes first, so it's read before the number.
function stat(label, value, note) {
  return el("div", { className: "stat" },
    el("div", { className: "label" }, label),
    el("div", { className: "value" }, value),
    note ? el("p", { className: "note" }, note) : null,
  );
}

function checkOn(group, number) {
  const people = peopleToCheckOn(group, number);
  return el("section", { id: "check-on", className: "card" },
    el("div", { className: "card-head" }, el("h2", {}, "Who to check on"), el("span", { className: "chip outline" }, String(people.length))),
    el("p", { className: "alert info" },
      "Only on your screen, because this group has leader support. The report and the CSV leave it out. " +
      "The Gephi file keeps each kid's status (connected, no reported connections or unknown), with kids numbered, not named."),
    people.length === 0
      ? el("p", {}, "Everyone connected with someone this session.")
      : el("ul", { className: "list" }, people.map((person) => {
        const status = person.reason === "no-answer" ? "unknown" : "isolate";
        return el("li", { className: "row" },
          el("span", {}, el("strong", {}, person.name), el("span", { className: "sub" }, REASON_TEXT[person.reason])),
          el("span", { className: "chip" }, el("span", { className: `swatch ${status}` }),
            status === "unknown" ? "Not known" : "No reported connections"));
      })),
  );
}

function compareLink(group) {
  if (group.sessions.length < 2 || group.groupType === "single_activity") return null;
  return el("a", { className: "button secondary", href: urlFor("compare.html", { group: group.id }) }, "Compare sessions");
}

// The nearest lower and higher numbers, so a gap like 3 then 5 still links up.
function pager(group, number) {
  const numbers = group.sessions.map((s) => s.number);
  const earlier = numbers.filter((n) => n < number);
  const later = numbers.filter((n) => n > number);
  const previous = earlier.length > 0 ? Math.max(...earlier) : null;
  const next = later.length > 0 ? Math.min(...later) : null;
  if (previous === null && next === null) return null;
  const resultsLink = (n, text) => el("a", { className: "button quiet", href: urlFor("results.html", { group: group.id, session: n }) }, text);

  return el("nav", { className: "pager", "aria-label": "Other sessions" },
    previous !== null ? resultsLink(previous, `‹ Session ${previous}`) : el("span"),
    next !== null ? resultsLink(next, `Session ${next} ›`) : null,
  );
}
