// The session screen: who's here, check-ins as they come in, the check-in QR
// code, and links to the results.
// Open it as session.html?group=GROUP_ID&session=SESSION_NUMBER.
import { sessionNumbers } from "../core/numbers.js";
import { sessionQuestions, hasNetwork } from "../core/questions.js";
import { CHECK_IN_TIMINGS, optionLabel, usesNames, asksInteractions, sessionWord } from "../core/settings.js";
import { checkIns as countedCheckIns, extraCheckIns, extraCheckInsWarning } from "../core/responses.js";
import { el, svgEl, getParam, urlFor, fullUrl, showError, copyLink, labelFor, kindTag, today, ACTIVITY_TYPES } from "./app.js";
import { checkInParams } from "../core/links.js";
import { SAMPLE_GROUP_ID } from "../core/trial-example.js";
import { qrCode } from "./qr.js";
import { openWorkspace, trialMode, trialReadOnly, saveTrialLink } from "./workspace.js";

const groupId = getParam("group");
const sessionNumber = Number(getParam("session"));
const main = document.querySelector("main");
// The parts that change while the screen is open. Each one is redrawn on its
// own, so the ticks in Who's here are never touched by a refresh.
const steps = el("ol", { className: "stepper", "aria-label": "Steps" });
const checkIns = el("div", {});
const updated = el("span", { className: "small muted" });
const plan = el("div", {});
const saveState = el("span", { role: "status" });
const hereCount = el("span", { className: "count" });
const nameList = new Intl.ListFormat("en", { type: "conjunction" });
// Check-ins update by themselves this often (in milliseconds), but only while
// the screen is on show. Refresh still works for a slow connection.
const REFRESH_EVERY = 15000;
// Small line icons (SVG path data).
const ICONS = {
  back: ["M15 18l-6-6 6-6"],
  check: ["M20 6L9 17l-5-5"],
  refresh: ["M21 12a9 9 0 1 1-3-6.7L21 8", "M21 3v5h-5"],
  expand: ["M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"],
  copy: ["M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"],
  phone: ["M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M12 18h.01"],
};

let group; // everything about the group, from loadGroup
let session; // this session, from group.sessions
let loading = Promise.resolve(); // the latest load: loads happen one at a time
let loadedAt = 0; // when the group was last loaded
let refreshFailed = false;
let refreshTimer;
let data;

// Who's here saves by itself. here holds the ticks as they are on screen, so
// nothing the leader ticked is lost, even when a save fails.
let here = new Set();
let tiles = []; // each kid's checkbox, with the kid's id
let saveTimer = null; // waiting for more taps before saving
let saving = false; // a save is on its way
let saveAgain = false; // the ticks changed while saving
let unsaved = false; // ticks on screen that aren't saved yet

openWorkspace().then((workspace) => {
  data = workspace.data;
  return start();
}).catch(showError);

async function start() {
  if (!groupId || !Number.isInteger(sessionNumber) || sessionNumber < 1) {
    main.replaceChildren(
      el("p", { className: "error" }, "This link is missing the group or the session number. Open a session from its group's screen."),
      el("a", { href: urlFor("groups.html") }, "← All groups"),
    );
    return;
  }

  main.replaceChildren(el("p", { className: "muted loading" }, "Loading..."));
  try {
    await load();
  } catch (error) {
    main.replaceChildren(
      el("h1", {}, "Couldn't load this session"),
      el("p", {}, "The link might be wrong, the group might not be shared with you, or the internet might be down."),
      el("a", { href: urlFor("groups.html") }, "← All groups"),
    );
    showError(error);
    return;
  }

  if (!session) {
    main.replaceChildren(
      el("p", { className: "error" }, `${group.name} doesn't have a session ${sessionNumber}.`),
      backLink(),
    );
    return;
  }
  document.title = `${title()} · ${group.name} · Connected`;
  here = new Set(session.present);
  draw();

  if (!trialMode) {
    refreshLater();
    setInterval(showUpdated, 1000);
    // Back on this tab after a while: update straight away.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - loadedAt >= REFRESH_EVERY) refresh();
    });
  }
  addEventListener("beforeunload", warnIfUnsaved);
}

// One load at a time, so an older answer never replaces a newer one.
function load() {
  loading = loading.catch(() => {}).then(async () => {
    group = await data.loadGroup(groupId);
    session = group.sessions.find((s) => s.number === sessionNumber);
    loadedAt = Date.now();
  });
  return loading;
}

function draw() {
  showSteps();
  showCheckIns();
  showPlan();
  fill(main,
    backLink(),
    pageHead(),
    steps,
    el("div", { className: "live" },
      el("section", { className: "card", "aria-labelledby": "checkins-title" },
        el("div", { className: "card-head" },
          el("h2", { id: "checkins-title" }, "Check-ins"),
          el("span", { className: "spacer" }),
          trialMode ? null : updated,
          trialMode ? null : el("button", { type: "button", className: "quiet sm", onclick: () => refresh(true) }, icon("refresh"), "Refresh"),
        ),
        checkIns,
      ),
      trialMode ? trialCheckInCard() : qrCard(),
      trialReadOnly(group) ? null : usesNames(group) ? whosHere() : headcount(),
      plan,
    ),
    // Phones keep the next step in reach at the bottom of the screen.
    el("div", { className: "bottom-bar phone-only" }, resultLinks()),
  );
}

function pageHead() {
  const details = [dateLabel(session.date), labelFor(ACTIVITY_TYPES, session.activityType)].filter(Boolean).join(" · ");
  return el("div", { className: "page-head" },
    el("div", {},
      details ? el("p", { className: "eyebrow" }, details) : null,
      el("div", { className: "title-row" },
        el("h1", {}, title()),
        trialMode
          ? el("span", { className: "chip outline" }, group.id === SAMPLE_GROUP_ID ? "Sample session" : "Trial draft")
          : el("span", { className: "chip ok" }, el("span", { className: "live-dot" }), "Check-in open"),
      ),
      session.activityNote ? el("p", { className: "note" }, session.activityNote) : null,
    ),
    el("div", { className: "actions desk-only" }, resultLinks()),
  );
}

// Results need the questions about who kids were with (a network).
function resultLinks() {
  const params = { group: group.id, session: session.number };
  return [
    el("a", { className: "button secondary", href: urlFor("report.html", params) }, "Group report"),
    asksInteractions(group) && hasNetwork(session)
      ? el("a", { className: "button", href: urlFor("results.html", params) }, "See results")
      : null,
  ];
}

function title() {
  return group.groupType === "single_activity" ? "Activity" : `Session ${session.number}`;
}

// "Today, 30 Nov" or "Thu 27 Nov" is easier to read than 2026-11-27.
function dateLabel(date) {
  if (!date) return "";
  const day = new Date(`${date}T12:00`);
  if (date === today()) return `Today, ${day.toLocaleDateString([], { day: "numeric", month: "short" })}`;
  return day.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

// How many checked in, out of how many came. For a group without names,
// outOf is the number the leader typed in, or null until they do.
function progress() {
  if (!usesNames(group)) return { done: countedCheckIns(group, session).length, outOf: session.attendedCount ?? null };
  const numbers = sessionNumbers(group, session.number);
  return { done: numbers.answered, outOf: numbers.present };
}

// Who's here, then check in, then results. The step to do now is highlighted.
function showSteps() {
  const { done, outOf } = progress();
  const hereDone = outOf > 0;
  const allIn = hereDone && done >= outOf;
  fill(steps,
    step(1, "Who's here", hereDone ? "done" : "now", hereDone ? ` · ${outOf}` : ""),
    step(2, "Check in", !hereDone ? "" : allIn ? "done" : "now"),
    step(3, "Results", allIn ? "now" : ""),
  );
}

function step(number, label, state, count = "") {
  return el("li", state === "now" ? { className: "now", "aria-current": "step" } : { className: state },
    el("span", { className: "n", "aria-hidden": "true" }, state === "done" ? icon("check") : String(number)),
    label,
    count ? el("span", { className: "step-count" }, count) : null,
    state === "done" ? el("span", { className: "visually-hidden" }, " (done)") : null,
  );
}

// Fills in the Check-ins card from the group as it was last loaded.
function showCheckIns() {
  // A redraw mustn't lose the keyboard's place.
  const focused = checkIns.contains(document.activeElement) ? document.activeElement.id : "";
  const { done, outOf } = progress();
  if (!usesNames(group)) {
    const extra = extraCheckInsWarning(extraCheckIns(group, session));
    fill(checkIns,
      bigCount(done, outOf === null ? "checked in" : `checked in of ${outOf} who took part`),
      bar(done, outOf),
      outOf === null ? el("p", { className: "small muted" }, "Enter how many took part, to see how many are still to check in.") : null,
      extra ? el("p", { className: "warning" }, extra) : null,
    );
  } else {
    const answered = new Set(session.answers.map((answer) => answer.personId));
    const kids = byName(group.people);
    const present = kids.filter((p) => session.present.includes(p.id));
    const notHere = kids.filter((p) => !session.present.includes(p.id) && answered.has(p.id));
    fill(checkIns,
      bigCount(done, `of ${outOf} checked in`),
      bar(done, outOf),
      outOf === 0 ? el("p", { className: "small muted" }, "Nobody is ticked as here yet. Tick who's here, so you can see who still needs to check in.") : null,
      people("Waiting for", present.filter((p) => !answered.has(p.id)), false),
      people("Checked in", present.filter((p) => answered.has(p.id)), true),
      notHere.length > 0 ? notHereWarning(notHere) : null,
    );
  }
  if (focused) document.getElementById(focused)?.focus();
  showUpdated();
}

function bigCount(number, words) {
  return el("p", { className: "big-count" }, el("b", {}, String(number)), " ", el("span", {}, words));
}

function bar(done, outOf) {
  if (!outOf) return null;
  return el("div", {
    className: "progress lg", role: "progressbar", "aria-label": "Check-ins",
    "aria-valuemin": 0, "aria-valuemax": outOf, "aria-valuenow": Math.min(done, outOf),
  }, el("span", { style: `width: ${Math.min(done / outOf, 1) * 100}%` }));
}

// Names only: never anyone's answers.
function people(heading, kids, done) {
  if (kids.length === 0) return null;
  return [
    el("h3", { className: "people-title" }, `${heading} (${kids.length})`),
    el("ul", { className: "people" }, kids.map((kid) => el("li", { className: done ? "person done" : "person" },
      el("span", { className: "avatar", "aria-hidden": "true" }, done ? "✓" : [...kid.name.trim()][0]?.toUpperCase() ?? "?"),
      kid.name,
    ))),
  ];
}

// A kid who checked in but isn't ticked doesn't count yet. One tap fixes it.
function notHereWarning(kids) {
  const one = kids.length === 1;
  return el("div", { className: "warning" },
    el("p", {},
      `${nameList.format(kids.map((p) => p.name))} ${one ? "has" : "have"} checked in but ${one ? "isn't" : "aren't"} marked as here. ` +
      "Their answers won't count unless they're ticked."),
    el("button", { type: "button", id: "tick-missing", className: "secondary sm", onclick: () => tickAsHere(kids) },
      one ? `Tick ${kids[0].name} as here` : `Tick all ${kids.length} as here`),
  );
}

function showUpdated() {
  const seconds = Math.round((Date.now() - loadedAt) / 1000);
  const ago = seconds < 5 ? "just now" : seconds < 60 ? `${seconds} seconds ago` : `${Math.floor(seconds / 60)} min ago`;
  updated.textContent = refreshFailed ? `Couldn't update. Last updated ${ago}` : `Updated ${ago}`;
}

// Loads the check-ins again. It only redraws them and the steps, so ticks
// that are still being saved aren't touched.
async function refresh(byHand = false) {
  clearTimeout(refreshTimer);
  try {
    await load();
    refreshFailed = false;
    showSteps();
    showCheckIns();
  } catch (error) {
    refreshFailed = true;
    showUpdated();
    // The automatic tries stay quiet: the next one may work.
    if (byHand) showError(error);
  } finally {
    refreshLater();
  }
}

function refreshLater() {
  if (trialMode) return;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (!document.hidden) refresh();
  }, REFRESH_EVERY);
}

// What this check-in asks, and when. The goal can change any time; the
// learning question only until the first kid checks in, so everyone who
// answers it was asked the same thing. The database refuses a change too.
function showPlan(open = false, notice = "", saved = false) {
  const started = hasCheckIns(session);
  const readOnly = trialReadOnly(group);
  const questions = sessionQuestions(session);
  const timing = optionLabel(CHECK_IN_TIMINGS, session.checkInTiming);
  const goal = el("textarea", { id: "goal", rows: 2, maxLength: 500, value: session.activityGoal ?? "" });
  const learning = el("textarea", {
    id: "learning", rows: 2, maxLength: 500, value: session.learningQuestion ?? "", disabled: started,
  });
  const status = el("span", { role: "status" }, saved ? el("span", { className: "chip ok" }, icon("check"), "Saved") : "");
  const save = el("button", { type: "submit", className: "secondary" }, "Save");

  async function onSubmit(event) {
    event.preventDefault();
    save.disabled = true;
    status.textContent = "Saving...";
    let locked = false;
    try {
      // A kid may have checked in since this card was drawn.
      await load();
      const changes = { activityGoal: goal.value.trim() || null };
      const question = learning.value.trim() || null;
      if (question !== (session.learningQuestion ?? null)) {
        locked = hasCheckIns(session);
        if (!locked) changes.learningQuestion = question;
      }
      await data.updateSession(session.id, changes);
      await load();
    } catch (error) {
      showError(error);
      status.textContent = "";
      save.disabled = false;
      return;
    }
    showPlan(true, locked ? "The goal was saved, but a kid checked in first, so the learning question didn't change." : "", !locked);
    showSteps();
    showCheckIns();
  }

  const count = `${questions.length} ${questions.length === 1 ? "question" : "questions"}`;
  const whatItAsks = [
    el("p", { className: "muted" }, `When: ${timing || "not recorded"}`),
    el("ul", { className: "list" }, questions.map((q) => el("li", {}, kindTag(q.kind), " ", q.wording ?? ""))),
  ];
  fill(plan, el("details", { className: "disclose", open: open || readOnly },
    el("summary", {}, "What this check-in asks", " ",
      el("span", { className: "summary-note" }, [count, timing.toLowerCase()].filter(Boolean).join(" · "))),
    readOnly
      ? el("div", { className: "body" }, whatItAsks,
        session.activityGoal ? el("p", {}, el("strong", {}, "Activity goal: "), session.activityGoal) : null)
      : el("form", { className: "body", onsubmit: onSubmit }, whatItAsks,
        el("label", { htmlFor: "goal" }, "Activity goal"),
        el("p", { className: "muted field-hint" }, "Optional. What kids should be able to identify or do afterwards."),
        goal,
        el("label", { htmlFor: "learning" }, "Learning question"),
        el("p", { className: "muted field-hint" },
          started
            ? "🔒 Kids have started checking in, so the learning question can't change now."
            : "Optional. Shown to kids at check-in when filled in."),
        learning,
        notice ? el("p", { className: "warning" }, notice) : null,
        el("div", { className: "actions" }, save, status)),
  ));
}

function hasCheckIns(session) {
  return session.answers.length > 0 || (session.anonymousAnswers ?? []).length > 0;
}

// Groups without names can't tick who's here, so the leader types how many
// took part. The report needs it to say how many answered out of how many.
function headcount() {
  const count = el("input", { type: "number", id: "attended", min: 0, max: 2147483647, step: 1, inputMode: "numeric", value: session.attendedCount ?? "" });
  const status = el("span", { role: "status" });
  const save = el("button", { type: "submit" }, "Save");

  async function onSubmit(event) {
    event.preventDefault();
    const value = count.value === "" ? null : Number(count.value);
    if (!count.checkValidity()) {
      count.reportValidity();
      return;
    }
    save.disabled = true;
    status.textContent = "Saving...";
    try {
      await data.updateSession(session.id, { attendedCount: value });
      await load();
    } catch (error) {
      showError(error);
      status.textContent = "";
      save.disabled = false;
      return;
    }
    save.disabled = false;
    fill(status, el("span", { className: "chip ok" }, icon("check"), "Saved"));
    showSteps();
    showCheckIns();
  }

  return el("form", { className: "card", id: "here", onsubmit: onSubmit, oninput: () => status.replaceChildren() },
    el("div", { className: "card-head" }, el("h2", {}, "How many took part"), el("span", { className: "spacer" }), status),
    el("label", { htmlFor: "attended" }, `Kids at this ${sessionWord(group).toLowerCase()}`),
    el("div", { className: "headcount" }, count, save),
  );
}

// A grid of names to tick. Every change saves by itself, a moment after the
// last tap, and the chip at the top says whether it worked.
function whosHere() {
  const kids = byName(group.people);
  tiles = kids.map((person) => ({
    id: person.id,
    box: el("input", {
      type: "checkbox",
      checked: here.has(person.id),
      onchange: (event) => {
        if (event.target.checked) here.add(person.id);
        else here.delete(person.id);
        saveSoon();
      },
    }),
    name: person.name,
  }));
  showCount();

  // Saves big groups a lot of taps.
  const tickEveryone = el("button", {
    type: "button",
    className: "quiet sm",
    onclick: () => {
      for (const kid of kids) here.add(kid.id);
      showTicks();
      saveSoon();
    },
  }, "Tick everyone");

  return el("form", { className: "card", id: "here", onsubmit: (event) => event.preventDefault() },
    el("div", { className: "card-head" }, el("h2", {}, "Who's here"), hereCount, el("span", { className: "spacer" }), saveState),
    kids.length === 0
      ? el("p", { className: "muted" }, "This group has no kids yet. Add them on the group's screen.")
      : [
        el("div", { className: "name-grid" }, tiles.map(({ box, name }) => el("label", { className: "checkbox" }, box, el("span", {}, name)))),
        el("div", { className: "actions" }, tickEveryone, el("span", { className: "small muted" }, "Changes save straight away.")),
      ],
  );
}

function showCount() {
  hereCount.textContent = group.people.length > 0 ? `${here.size} of ${group.people.length}` : "";
}

function showTicks() {
  for (const { id, box } of tiles) box.checked = here.has(id);
  showCount();
}

function tickAsHere(kids) {
  for (const kid of kids) here.add(kid.id);
  showTicks();
  unsaved = true;
  saveTicks();
}

function saveSoon() {
  unsaved = true;
  showCount();
  showSaveState("saving");
  clearTimeout(saveTimer);
  if (trialMode) {
    saveTicks();
    return;
  }
  saveTimer = setTimeout(saveTicks, 600);
}

// Saves every tick on screen. One save at a time: taps during a save are
// saved straight after it.
async function saveTicks() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (saving) {
    saveAgain = true;
    return;
  }
  saving = true;
  showSaveState("saving");
  try {
    await data.setPresent(session.id, [...here]);
  } catch (error) {
    console.error(error);
    saving = false;
    saveAgain = false;
    showSaveState("failed");
    return;
  }
  saving = false;
  if (saveAgain) {
    saveAgain = false;
    saveTicks();
    return;
  }
  if (saveTimer) return;
  // Loaded again so the check-ins and the warning match what was saved.
  await refresh();
  if (!saving && !saveTimer) {
    unsaved = false;
    showSaveState("saved");
  }
}

function showSaveState(state) {
  if (state === "saving") fill(saveState, el("span", { className: "chip outline" }, "Saving..."));
  if (state === "saved") fill(saveState, el("span", { className: "chip ok" }, icon("check"), "Saved"));
  if (state === "failed") {
    fill(saveState,
      el("span", { className: "chip warn" }, "Couldn't save"),
      el("button", { type: "button", className: "secondary sm", onclick: saveTicks }, "Retry"),
    );
  }
}

// Leaving with ticks not saved yet: start saving now, and ask the browser to
// check with the leader first.
function warnIfUnsaved(event) {
  if (!unsaved) return;
  if (saveTimer) saveTicks();
  event.preventDefault();
  event.returnValue = true;
}

function trialCheckInCard() {
  const sample = group.id === SAMPLE_GROUP_ID;
  return el("section", { className: "card qr-card" },
    el("h2", {}, sample ? "Sample check-ins" : "Real check-ins need an account"),
    el("p", { className: "muted" }, sample
      ? "Fictional answers are already filled in. Open the results or report to see what leaders see after a check-in."
      : "This session is a draft. Save your work to a leader account to get a check-in link and QR code."),
    sample ? null : el("a", { className: "button secondary", href: saveTrialLink() }, "Save trial work"),
  );
}

// The link carries the session's secret check-in token, so kids can check in
// without an account, and only to this session.
function qrCard() {
  const link = fullUrl("checkin.html", checkInParams(session.checkinToken));
  const linkBox = el("input", { type: "text", id: "checkin-link", readOnly: true, value: link });
  const copied = el("p", { className: "small muted", role: "status" });
  // For a projector or TV: the code on its own, as big as the screen allows.
  const fullScreen = el("dialog", { className: "qr-full", "aria-labelledby": "qr-full-title" },
    el("h2", { id: "qr-full-title" }, "Scan to check in"),
    el("p", {}, `${group.name} · ${title()}`),
    qrCode(link),
    el("form", { method: "dialog" }, el("button", { className: "secondary" }, "Close")),
  );

  return el("section", { className: "card qr-card", id: "qr", "aria-labelledby": "qr-title" },
    el("h2", { id: "qr-title" }, "Scan to check in"),
    el("p", { className: "muted" }, "Kids point their phone camera at this."),
    el("div", { className: "qr-frame" }, qrCode(link)),
    el("div", { className: "actions" },
      el("button", { type: "button", className: "secondary", onclick: () => fullScreen.showModal() }, icon("expand"), "Show full screen")),
    el("label", { htmlFor: "checkin-link" }, "Or send them the link"),
    el("div", { className: "link-box" },
      linkBox,
      el("button", { type: "button", className: "sm", onclick: () => copyLink(link, linkBox, copied) }, icon("copy"), "Copy link"),
    ),
    copied,
    el("div", { className: "this-device" },
      el("a", {
        className: "button quiet",
        href: urlFor("checkin.html", checkInParams(session.checkinToken, { shared: true })),
      }, icon("phone"), "Check in on this device"),
      el("p", { className: "small muted" }, "For kids without a phone. They take turns."),
    ),
    fullScreen,
  );
}

function icon(name) {
  return svgEl("svg", {
    class: "icon", viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor",
    "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  }, ICONS[name].map((d) => svgEl("path", { d })));
}

// Like replaceChildren, but skips null and takes lists. The browser's own
// replaceChildren would show a null as the word "null".
function fill(box, ...parts) {
  box.replaceChildren(...parts.flat(Infinity).filter(Boolean));
}

function backLink() {
  return el("a", { className: "crumb", href: urlFor("group.html", { group: group.id }) }, icon("back"), group.name);
}

// Sorted by name, then id, the same as the check-in screen, so kids are in
// the same order on both.
function byName(people) {
  return [...people].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
