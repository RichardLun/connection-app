// The compare screen: what changed between two sessions.
// Open it as compare.html?group=GROUP_ID, or add &a=1&b=2 to pick the sessions.
import { loadGroup } from "../core/data.js";
import { compareSessions, newLinkPairs } from "../core/compare.js";
import { QUESTIONS } from "../core/questions.js";
import { CHECK_IN_TIMINGS, optionLabel, isSingleActivity, showsIndividuals } from "../core/settings.js";
import { el, svgEl, getParam, urlFor, showError, formatNumber, kindTag, answeredWhen } from "./app.js";
import { drawPicture, pictureKey } from "./picture.js";
import { comparisonOverviewData } from "../core/overview.js";
import { overviewCard } from "./overview.js";
import { requireLeader } from "./auth.js";

const groupId = getParam("group");
const main = document.querySelector("main");
// Kept in one place so changing a dropdown redraws just this part.
const comparison = el("div", {});
// Two decimals, like the warning sentence from core/compare.js, so a change
// the warning mentions never shows as "same" here.
const DECIMALS = 2;

// The two ways to read the ratings. "Answered both times" comes first: it's
// the fairer comparison the warnings point to.
const VIEWS = [
  { id: "paired", label: "Answered both times",
    note: "Only kids who answered the question in both sessions, so a change isn't just different kids answering." },
  { id: "everyone", label: "Everyone",
    note: "Every kid who answered each time. Different kids may have answered, so no change is worked out." },
];

requireLeader().then(start);

async function start() {
  if (!groupId) {
    main.replaceChildren(
      crumb("groups.html", "All groups"),
      el("p", { className: "error" }, "This link is missing the group. Open Compare sessions from a group's screen."),
    );
    return;
  }

  let group;
  try {
    group = await loadGroup(groupId);
  } catch (error) {
    main.replaceChildren(
      crumb("groups.html", "All groups"),
      el("h1", {}, "Couldn't load this group"),
      el("p", {}, "The link might be wrong, the group might not be shared with you, or the internet might be down."),
    );
    showError(error);
    return;
  }
  document.title = `Compare sessions · ${group.name} · Connected`;

  const groupLink = urlFor("group.html", { group: group.id });
  const header = [
    crumb(groupLink, group.name),
    el("div", { className: "page-head" }, el("h1", {}, "Compare sessions")),
  ];
  if (isSingleActivity(group)) {
    main.replaceChildren(...header, nothingToCompare(groupLink, "This is a single activity, so there's nothing to compare."));
    return;
  }
  if (group.sessions.length < 2) {
    main.replaceChildren(...header, nothingToCompare(groupLink, "This group needs at least 2 sessions to compare."));
    return;
  }

  const numbers = group.sessions.map((s) => s.number);
  // Missing from the address means "use the default". Given but wrong gets a
  // message, so a leader never sees a different session than they asked for.
  const asked = [getParam("a"), getParam("b")];
  const unknown = asked.filter((value) => value && !numbers.includes(Number(value)));
  const pick = (value, fallback) => (numbers.includes(Number(value)) ? Number(value) : fallback);
  const before = sessionPicker(group, "before", pick(asked[0], Math.min(...numbers)));
  const after = sessionPicker(group, "after", pick(asked[1], Math.max(...numbers)));
  const addressError = unknown.length > 0
    ? el("p", { className: "error" },
      `${group.name} doesn't have session ${unknown.join(" or ")}, so the first and last sessions are shown. Pick others below.`)
    : null;

  function onChange() {
    const a = Number(before.value);
    const b = Number(after.value);
    // Keeps the choice in the address, so a refresh or a shared link shows the same sessions.
    history.replaceState(null, "", urlFor("compare.html", { group: group.id, a, b }));
    addressError?.remove();
    showComparison(group, a, b);
  }
  before.onchange = onChange;
  after.onchange = onChange;

  // One bar, read left to right: [Session 1] → [Session 2].
  main.replaceChildren(...[
    ...header,
    addressError,
    el("div", { className: "compare-bar", role: "group", "aria-label": "Sessions to compare" },
      el("div", { className: "pick" }, el("label", { htmlFor: "before" }, "Before"), before),
      el("span", { className: "arrow", "aria-hidden": "true" }, "→"),
      el("div", { className: "pick" }, el("label", { htmlFor: "after" }, "After"), after),
    ),
    comparison,
  ].filter(Boolean));
  showComparison(group, Number(before.value), Number(after.value));
}

// "‹ Riverside Youth Club": the way back, named after the page it goes to.
function crumb(href, text) {
  return el("a", { className: "crumb", href },
    svgEl("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svgEl("path", { d: "M15 18l-6-6 6-6" })),
    text,
  );
}

function nothingToCompare(groupLink, text) {
  return el("div", { className: "card empty" },
    el("p", {}, text),
    el("div", { className: "actions" }, el("a", { className: "button secondary", href: groupLink }, "Back to the group")),
  );
}

function sessionPicker(group, id, selected) {
  const select = el("select", { id },
    group.sessions.map((s) => el("option", { value: s.number }, [`Session ${s.number}`, s.date].filter(Boolean).join(" · "))),
  );
  select.value = String(selected);
  return select;
}

function showComparison(group, a, b) {
  if (a === b) {
    comparison.replaceChildren(el("p", { className: "alert info" }, "Before and After are the same session. Pick two different sessions to compare."));
    return;
  }

  const result = compareSessions(group, a, b);
  const notes = cautions(result, a, b);
  comparison.replaceChildren(...[
    notes.length > 0 ? beforeYouCompare(notes) : null,
    result.warning ? el("p", { className: "warning" }, withoutCodes(result.warning)) : null,
    respondents(result, a, b),
    result.hasNetwork ? overviewCard(comparisonOverviewData(group, a, b)) : null,
    result.hasNetwork
      ? network(group, result, a, b)
      : el("p", { className: "card quiet" }, "These sessions didn't ask who kids worked with or talked to, so there's no network to compare."),
    ratings(result, a, b),
  ].flat().filter(Boolean));
}

// Things that make the two sessions harder to compare, in plain words.
function cautions(result, a, b) {
  const list = [];
  const r = result.respondents;
  if (r.same === false) {
    list.push(`Different kids checked in each time: ${r.checkedInBoth} both times, ${r.onlyBefore} only in session ${a}, ` +
      `${r.onlyAfter} only in session ${b}. An average for everyone can change even if nobody feels any different, ` +
      "so the ratings below start with \"Answered both times\".");
  }
  if (r.same === null) {
    list.push("Check-ins are anonymous, so we can't tell whether the same kids answered both times. " +
      "A change in the averages might only mean different kids answered.");
  }
  if (!result.questions.same) {
    const names = (ids) => ids.map((id) => QUESTIONS[id].label).join(", ");
    const parts = [];
    if (result.questions.onlyBefore.length > 0) parts.push(`only session ${a} asked: ${names(result.questions.onlyBefore)}`);
    if (result.questions.onlyAfter.length > 0) parts.push(`only session ${b} asked: ${names(result.questions.onlyAfter)}`);
    list.push(`The sessions asked different questions (${parts.join("; ")}). Only questions asked both times are compared.`);
  }
  if (!result.timing.same) {
    const when = (value) => optionLabel(CHECK_IN_TIMINGS, value).toLowerCase() || "not recorded";
    list.push(`Kids checked in at different times: ${when(result.timing.before)} in session ${a}, ` +
      `${when(result.timing.after)} in session ${b}. Answers given at different times may not be comparable.`);
  }
  return list;
}

// One calm box for all of them, instead of a warning each.
function beforeYouCompare(notes) {
  return el("div", { className: "alert info before-compare" },
    el("p", {}, el("strong", {}, "Before you compare")),
    el("ul", {}, notes.map((text) => el("li", {}, text))),
  );
}

// The warning sentence from core/compare.js names two questions with codes
// like "(Q4)". Leaders don't know the codes, so the screen leaves them out.
function withoutCodes(sentence) {
  return sentence.replace(/ \(Q\d+\)/g, "");
}

function respondents(result, a, b) {
  const r = result.respondents;
  const show = (value) => (value === null ? "not recorded" : String(value));
  // The same line as on the results screen, like "Answered 3 Nov, 4:05 pm to 4:20 pm · Right after the activity".
  const when = (side) => [answeredWhen(result.answered[side].from, result.answered[side].to),
    optionLabel(CHECK_IN_TIMINGS, result.timing[side])].filter(Boolean).join(" · ");
  return el("section", { className: "card" },
    el("h2", {}, "Who came and who answered"),
    el("div", { className: "table-scroll" },
      el("table", {},
        el("thead", {}, el("tr", {}, ["", `Session ${a}`, `Session ${b}`].map((text) => el("th", {}, text)))),
        el("tbody", {},
          el("tr", {}, el("th", {}, "Attended"), el("td", {}, show(r.before.attended)), el("td", {}, show(r.after.attended))),
          el("tr", {}, el("th", {}, "Checked in"), el("td", {}, String(r.before.checkedIn)), el("td", {}, String(r.after.checkedIn))),
          el("tr", {}, el("th", {}, "When"), el("td", {}, when("before")), el("td", {}, when("after"))),
        ),
      ),
    ),
    el("p", { className: "small" }, r.checkedInBoth === null
      ? "Checked in both times: can't tell, because check-ins are anonymous."
      : `Checked in both times: ${r.checkedInBoth}`),
  );
}

function network(group, result, a, b) {
  return [
    el("div", { className: "section-title" },
      kindTag("interaction"),
      el("h2", {}, "Who worked with or talked to whom"),
      el("p", {}, "Only kids who came to both sessions are compared."),
    ),
    el("div", { className: "stats" },
      stat("Kids at both sessions", result.bothPresent, "The only kids compared"),
      stat("New connections", result.newLinks, `In session ${b}, not in session ${a}`, "highlight"),
      stat("Lost connections", result.lostLinks, `In session ${a}, not in session ${b}`),
      stat("No reported connections both times", result.stillIsolated, "Answered the who-questions both times", "isolate"),
    ),
    pictures(group, a, b),
  ];
}

// A number tile: the label on top, then the number, then a short note.
// The swatch matches the picture's key.
function stat(label, value, note, swatch) {
  return el("div", { className: "stat" },
    el("div", { className: "label" }, swatch ? el("span", { className: `swatch ${swatch}` }) : null, label),
    el("div", { className: "value" }, String(value)),
    el("p", { className: "note" }, note),
  );
}

// Side by side on a wide screen, one above the other on a phone.
function pictures(group, a, b) {
  return el("section", { className: "card pictures" },
    el("div", { className: "card-head" },
      el("h3", {}, "Who connected"),
      showsIndividuals(group) ? null : el("span", { className: "chip outline" }, "Group-only: no names"),
    ),
    el("div", { className: "picture-pair" },
      el("figure", {}, el("figcaption", {}, `Before: Session ${a}`), drawPicture(group, a)),
      el("figure", {}, el("figcaption", {}, `After: Session ${b}`), drawPicture(group, b, { highlight: newLinkPairs(group, a, b) })),
    ),
    pictureKey({ showNew: true }),
  );
}

// Each rating question on its own row, with its own scale, never added up.
// A switch picks whose answers the averages use. Anonymous check-ins can't
// be paired, so they only get "Everyone".
function ratings(result, a, b) {
  if (result.ratings.length === 0) return null;
  const anonymous = result.respondents.checkedInBoth === null;
  const canPair = result.ratings.some((rating) => rating.paired);
  const list = el("ul", { className: "rating-rows" });
  const note = el("p", { className: "small muted view-note", "aria-live": "polite" });

  function show(view) {
    note.textContent = anonymous
      ? "Every kid who answered each time. We can't pair anonymous answers, so no change is worked out."
      : VIEWS.find((v) => v.id === view).note;
    list.replaceChildren(...result.ratings.map((rating) => ratingRow(rating, view, a, b)));
  }

  const buttons = VIEWS.map((view) => el("button", { type: "button", onclick: () => pick(view.id) }, view.label));
  function pick(view) {
    VIEWS.forEach((v, i) => buttons[i].setAttribute("aria-pressed", String(v.id === view)));
    show(view);
  }
  if (canPair) pick("paired");
  else show("everyone");

  return el("section", {},
    el("div", { className: "section-title" },
      el("h2", {}, "How kids felt"),
      el("p", {}, "Each question is shown on its own and never added up into one score."),
    ),
    el("div", { className: "card" },
      canPair ? el("div", { className: "segmented", role: "group", "aria-label": "Whose answers the averages use" }, buttons) : null,
      note,
      list,
    ),
  );
}

function ratingRow(rating, view, a, b) {
  return el("li", { className: "rating-row" },
    el("div", { className: "rating-name" },
      kindTag(QUESTIONS[rating.id].kind),
      el("h3", {}, rating.label),
      el("span", { className: "small muted" }, `${rating.min} to ${rating.max}`),
    ),
    view === "paired" ? pairedValues(rating, a, b) : everyoneValues(rating, a, b),
  );
}

// Kids who answered the question both times: their two averages and the change.
function pairedValues(rating, a, b) {
  const gap = (text) => el("p", { className: "small muted rating-gap" }, text);
  if (!rating.askedBefore || !rating.askedAfter) return gap("Asked only once, so there's nothing to compare.");
  if (!rating.paired) return gap("Can't pair anonymous answers.");
  const paired = rating.paired;
  if (paired.count === 0) return gap("No kid answered this both times.");
  return el("div", { className: "rating-values" },
    value(`Session ${a}`, formatNumber(paired.before, DECIMALS)),
    el("span", { className: "arrow", "aria-hidden": "true" }, "→"),
    value(`Session ${b}`, formatNumber(paired.after, DECIMALS)),
    changeChip(paired.change),
    el("p", { className: "small muted rating-count" },
      paired.count === 1 ? "1 kid answered both times" : `${paired.count} kids answered both times`),
  );
}

// Everyone who answered each time, with how many answered. No change: the
// two averages may come from different kids.
function everyoneValues(rating, a, b) {
  const side = (session, asked, average, count) => (asked
    ? value(session, formatNumber(average, DECIMALS), `${count} answered`)
    : value(session, "not asked"));
  return el("div", { className: "rating-values" },
    side(`Session ${a}`, rating.askedBefore, rating.everyone.before, rating.everyone.beforeCount),
    el("span", { className: "arrow", "aria-hidden": "true" }, "→"),
    side(`Session ${b}`, rating.askedAfter, rating.everyone.after, rating.everyone.afterCount),
  );
}

function value(session, number, note) {
  return el("div", { className: "rating-value" },
    el("span", { className: "small muted" }, session),
    el("strong", { className: "num" }, number),
    note ? el("span", { className: "small muted" }, note) : null,
  );
}

// "▲ +0.50", "▼ −0.50" or "= same". A tiny change that rounds to 0.00 is
// "same", so a fall that didn't happen never shows (as in the warning).
function changeChip(change) {
  const text = formatNumber(change, DECIMALS);
  const size = text.replace("-", "");
  if (Number(size) === 0) {
    return el("span", { className: "chip outline change" }, el("span", { "aria-hidden": "true" }, "= "), "same");
  }
  const up = !text.startsWith("-");
  return el("span", { className: `chip change ${up ? "ok" : "warn"}` },
    el("span", { "aria-hidden": "true" }, up ? "▲ " : "▼ "),
    el("span", { className: "visually-hidden" }, up ? "up " : "down "),
    `${up ? "+" : "−"}${size}`,
  );
}
