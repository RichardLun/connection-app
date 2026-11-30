// The kid check-in screen. Kids open it on their own phones by scanning the
// QR code on the session screen, tap their name, and answer one question at
// a time. Kids without a phone use the leader's device instead. Groups that
// don't collect names skip the name step.
// Open it as checkin.html?t=TOKEN, with the session's check-in token from the
// session screen, and add &shared=1 for a device that kids pass around. Kids
// don't sign in: the token lets them check in to that one session only.
// The questions, their wording and their answer options come from
// core/questions.js, the same place the reports read them from.
import { loadCheckIn, saveCheckIn, saveAnonymousCheckIn } from "../core/data.js";
import { isToken } from "../core/links.js";
import { checkInQuestions } from "../core/questions.js";
import { usesNames } from "../core/settings.js";
import { getParam, urlFor, el, svgEl } from "./app.js";

const TEXT = {
  pickHint: "Tap everyone who fits. If it was nobody, tap Nobody.",
  nobody: "Nobody",
  nobodyElse: "There's nobody else to pick.",
};

const token = getParam("t");
// A shared device gets ready for the next kid after each one, and has a link
// back to the leader's screens. On a kid's own phone, neither makes sense.
const shared = getParam("shared") === "1";
const main = document.querySelector("main");
// How long a shared device shows the thanks before going back to the start.
const NEXT_KID_DELAY = 8000;

let group; // the group's id, name and check-in mode, from loadCheckIn
let session; // this session's number and questions
let names; // the people to tap, with who is here and who has checked in
let kid; // the kid checking in right now, and their answers so far

start();

// Runs again before each kid, so the name list picks up anyone the leader
// has just marked as here, and anyone who has checked in since.
async function start() {
  kid = null;
  // Links from before check-in tokens have the group and session instead.
  if (!isToken(token)) {
    oldLink();
    return;
  }

  show(content(el("p", { className: "loading big" }, "Loading...")));
  let found;
  try {
    found = await loadCheckIn(token);
  } catch (error) {
    console.error(error);
    show(content(
      el("p", { className: "error" }, `Couldn't load the check-in. Check the internet connection. (${error.message})`),
      el("div", { className: "actions" }, el("button", { onclick: start }, "Try again")),
    ));
    return;
  }

  if (!found) {
    oldLink();
    return;
  }
  ({ group, session, people: names } = found);
  document.title = `Check in · ${group.name}`;
  if (usesNames(group)) showNames();
  else showStart();
}

// Groups without names: one button to begin, and nothing that shows who
// has already checked in.
function showStart() {
  show(
    topBar(group.name, session.number > 1 ? `Session ${session.number}` : "Check-in"),
    content(
      el("h1", {}, "Check in"),
      el("p", { className: "hint" }, "A few quick questions. Your name isn't asked, and you can skip any question."),
      el("button", { className: "lg start", onclick: () => begin(null) }, "Start"),
      shared ? leaderLink() : null,
    ),
  );
}

// Kids who haven't checked in yet come first. Kids who have come after a
// divider, dimmed with a check; tapping one still asks before replacing
// their answers.
function showNames() {
  const here = presentKids();
  const done = new Set(names.filter((person) => person.checkedIn).map((person) => person.id));
  const top = topBar(group.name, `Session ${session.number}`);

  if (here.length === 0) {
    show(top, content(
      el("h1", {}, "Nobody is marked as here yet"),
      el("p", { className: "big" }, "Ask your leader to mark who's here."),
      el("div", { className: "actions" }, el("button", { className: "secondary", onclick: start }, "Check again")),
      shared ? leaderLink() : null,
    ));
    return;
  }

  const notListed = el("div", { hidden: true },
    el("p", { className: "big" }, "Ask your leader to mark you as here, then tap Check again."),
    el("button", { className: "secondary", onclick: start }, "Check again"),
  );
  const waiting = here.filter((person) => !done.has(person.id));
  const finished = here.filter((person) => done.has(person.id));

  show(top, content(
    el("h1", {}, "Hi! Tap your name"),
    el("p", { className: "hint" }, "Then answer a few quick questions. You can skip any question."),
    waiting.length > 0
      ? el("div", { className: "kid-grid" }, waiting.map((person) =>
        el("button", { className: "opt center", onclick: () => begin(person) }, person.name)))
      : null,
    finished.length > 0 ? el("h2", { className: "kid-divider" }, `Already checked in · ${finished.length}`) : null,
    finished.length > 0
      ? el("div", { className: "kid-grid" }, finished.map((person) =>
        // The check is real text, so screen readers hear it too.
        el("button", {
          className: "opt center done",
          onclick: () => {
            if (!confirm(`${person.name} has already checked in. Start again? This replaces their earlier answers.`)) return;
            begin(person);
          },
        }, person.name, " ", el("span", { className: "tick" }, "✓"))))
      : null,
    el("div", { className: "actions" },
      el("button", { className: "quiet", onclick: () => { notListed.hidden = false; } }, "My name isn't here")),
    notListed,
    shared ? leaderLink() : null,
  ));
}

// person is null for a group without names.
function begin(person) {
  // Kids are only asked who they knew before once. When it isn't asked, the
  // database keeps their earlier answer to it, so checking in again doesn't
  // erase it.

  kid = {
    person,
    // Made here, so trying again after a failed save updates this check-in
    // instead of adding a second one.
    responseId: person === null ? crypto.randomUUID() : null,
    picks: { worked_with: new Set(), talked_to: new Set(), knew_before: new Set() },
    // "named", "none" (tapped Nobody), "skipped", or null if not asked.
    status: { worked_with: null, talked_to: null, knew_before: null },
    answers: { easierNextTime: new Set() },
    steps: checkInQuestions(session, person),
    step: 0,
  };
  showStep();
}

function showStep() {
  const question = kid.steps[kid.step];
  if (question.type === "names") pickPeople(question);
  if (question.type === "circles") pickCircles(question);
  if (question.type === "scale") {
    // The number in a badge, then the words from core/questions.js.
    const choices = question.options.map((option) => ({
      value: option.value,
      label: [el("span", { className: "num-badge" }, String(option.value)), " ", option.label],
    }));
    pickOne(question, choices, null);
  }
  if (question.type === "choice") {
    // The yes/no context questions were always saved as "" when skipped.
    pickOne(question, question.options, question.field === "newPartner" ? null : "");
  }
  if (question.type === "choices") pickSeveral(question);
  if (question.type === "text") writeAnswer(question);
}

// The layout every question shares: who's answering and how far along they
// are, the question, the choices, and Back and Next (or Skip) at the bottom.
function layout(question, body, button, hint = question.hint) {
  show(
    topBar(kid.person ? kid.person.name : group.name, `Question ${kid.step + 1} of ${kid.steps.length}`, kid.step + 1, kid.steps.length),
    content(
      el("h1", {}, question.wording),
      hint ? el("p", { className: "hint" }, hint) : null,
      body,
    ),
    el("div", { className: "kid-bar" },
      el("div", {}, el("button", { className: "quiet", onclick: back }, chevron(), "Back"), button),
    ),
  );
}

// Says Next when there's an answer, and Skip when there isn't. The number
// picked is only for the eye: screen readers hear whether each name is
// picked, and the button stays "Next".
function setNext(button, answered, picked = 0) {
  button.className = answered ? "" : "secondary";
  button.replaceChildren(answered ? "Next" : "Skip");
  if (picked > 0) button.append(el("span", { className: "count", "aria-hidden": "true" }, ` · ${picked} picked`));
}

// The ring on the right of a name, which fills in with a check when it's picked.
function tick() {
  return el("span", { className: "tick", "aria-hidden": "true" }, "✓");
}

// Tapping a name picks it, and tapping it again un-picks it. Nobody is its
// own answer, so it's different from skipping the question.
function pickPeople(question) {
  const chosen = kid.picks[question.id];
  // Anyone in the group counts for "knew before", even kids who are away today.
  const people = question.askedOnce
    ? byName(names).filter((p) => p.id !== kid.person.id)
    : presentKids().filter((p) => p.id !== kid.person.id);
  if (chosen.size > 0) kid.status[question.id] = "named";

  const nameButtons = people.map((person) => {
    const button = el("button", {
      className: "opt",
      "aria-pressed": String(chosen.has(person.id)),
      onclick: () => {
        if (chosen.has(person.id)) chosen.delete(person.id);
        else chosen.add(person.id);
        button.setAttribute("aria-pressed", String(chosen.has(person.id)));
        kid.status[question.id] = chosen.size > 0 ? "named" : null;
        update();
      },
    }, person.name, tick());
    return button;
  });
  const nobody = el("button", {
    className: "opt nobody",
    onclick: () => {
      const on = kid.status[question.id] !== "none";
      chosen.clear();
      for (const button of nameButtons) button.setAttribute("aria-pressed", "false");
      kid.status[question.id] = on ? "none" : null;
      update();
    },
  }, TEXT.nobody, tick());
  const nextButton = el("button", {
    onclick: () => {
      // Moving on without a name or Nobody is a skip, which stays blank.
      if (kid.status[question.id] === null || kid.status[question.id] === "skipped") kid.status[question.id] = "skipped";
      next();
    },
  });

  function update() {
    const status = kid.status[question.id];
    nobody.setAttribute("aria-pressed", String(status === "none"));
    setNext(nextButton, status === "named" || status === "none", status === "named" ? chosen.size : 0);
  }
  update();

  layout(question,
    people.length === 0
      ? [el("p", { className: "big" }, TEXT.nobodyElse), el("div", { className: "kid-list" }, nobody)]
      : [el("div", { className: "kid-list" }, nobody), el("div", { className: "kid-grid" }, nameButtons)],
    nextButton,
    TEXT.pickHint);
}

// Questions with one answer move on as soon as a kid taps, which is quicker
// on a shared device. Skip leaves the answer empty, like a blank on paper.
function pickOne(question, choices, emptyValue, className = "kid-list compact", before = null) {
  const field = question.field;
  const body = el("div", { className },
    choices.map((choice) =>
      el("button", {
        className: "opt",
        "aria-pressed": String(kid.answers[field] === choice.value),
        onclick: () => {
          kid.answers[field] = choice.value;
          next();
        },
      }, choice.label),
    ),
  );
  const skip = el("button", {
    className: "secondary",
    onclick: () => {
      kid.answers[field] = emptyValue;
      next();
    },
  }, "Skip");
  layout(question, [before, body], skip);
}

// One picture per row, with its number on the right, and a key to the two
// colours above them.
function pickCircles(question) {
  const choices = question.options.map((option) => ({
    value: option.value,
    label: [circles(option.value), el("span", { className: "num-badge" }, option.label)],
  }));
  const key = el("p", { className: "legend", "aria-hidden": "true" },
    el("span", { className: "me-key" }, "You"),
    el("span", { className: "us-key" }, "The group"),
  );
  pickOne(question, choices, null, "kid-list pictures", key);
}

// At 1 the two circles are apart. Each step moves them closer, so at 7 they
// almost cover each other.
function circles(level) {
  const distance = 44 - 7 * (level - 1);
  return svgEl("svg", { viewBox: "0 0 100 50", "aria-hidden": "true" },
    svgEl("circle", { cx: 50 - distance / 2, cy: 25, r: 20, class: "me" }),
    svgEl("circle", { cx: 50 + distance / 2, cy: 25, r: 20, class: "us" }),
  );
}

// Pick all that fit. A choice like "Nothing needs to change" can only be
// picked on its own.
function pickSeveral(question) {
  const chosen = kid.answers.easierNextTime;
  const buttons = question.options.map((option) => {
    const button = el("button", {
      className: "opt",
      "aria-pressed": String(chosen.has(option.value)),
      onclick: () => {
        if (chosen.has(option.value)) chosen.delete(option.value);
        else {
          for (const other of question.options) if (other.alone || option.alone) chosen.delete(other.value);
          chosen.add(option.value);
        }
        for (const [i, item] of question.options.entries()) buttons[i].setAttribute("aria-pressed", String(chosen.has(item.value)));
        setNext(nextButton, chosen.size > 0, chosen.size);
      },
    }, option.label, tick());
    return button;
  });
  const nextButton = el("button", { onclick: next });
  setNext(nextButton, chosen.size > 0, chosen.size);
  layout(question, el("div", { className: "kid-list" }, buttons), nextButton);
}

function writeAnswer(question) {
  const box = el("textarea", { rows: 4, maxLength: 2000, value: kid.answers.learningAnswer ?? "", "aria-label": "Your answer" });
  const nextButton = el("button", {
    onclick: () => {
      kid.answers.learningAnswer = box.value.trim() || null;
      next();
    },
  });
  setNext(nextButton, Boolean(box.value.trim()));
  box.oninput = () => setNext(nextButton, Boolean(box.value.trim()));
  layout(question, box, nextButton);
}

function next() {
  kid.step += 1;
  if (kid.step < kid.steps.length) showStep();
  else save();
}

function back() {
  if (kid.step === 0) {
    kid = null;
    if (usesNames(group)) showNames();
    else showStart();
    return;
  }
  kid.step -= 1;
  showStep();
}

async function save() {
  const total = kid.steps.length;
  show(
    topBar(kid.person ? kid.person.name : group.name, `Question ${total} of ${total}`, total + 1, total),
    content(el("h1", { className: "loading" }, "Saving...")),
  );
  const answers = {
    q4: kid.answers.q4 ?? null,
    q5: kid.answers.q5 ?? null,
    identification: kid.answers.identification ?? null,
    feltIncluded: kid.answers.feltIncluded ?? null,
    newPartner: kid.answers.newPartner ?? null,
    easierNextTime: [...kid.answers.easierNextTime],
    stayedWhole: kid.answers.stayedWhole ?? "",
    firstTime: kid.answers.firstTime ?? "",
    learningAnswer: kid.answers.learningAnswer ?? null,
  };
  try {
    if (kid.person) {
      await saveCheckIn(token, {
        personId: kid.person.id,
        workedWith: [...kid.picks.worked_with],
        talkedTo: [...kid.picks.talked_to],
        knewBefore: [...kid.picks.knew_before],
        workedWithStatus: kid.status.worked_with,
        talkedToStatus: kid.status.talked_to,
        knewBeforeStatus: kid.status.knew_before,
        ...answers,
      });
    } else {
      await saveAnonymousCheckIn(token, kid.responseId, answers);
    }
  } catch (error) {
    // The answers are still in kid, so Try again sends them without the
    // kid having to start over.
    console.error(error);
    show(content(
      el("h1", {}, "That didn't save"),
      el("p", { className: "error" }, `Check the internet connection, then tap Try again. (${error.message})`),
      el("div", { className: "actions" }, el("button", { onclick: save }, "Try again")),
    ));
    return;
  }
  thanks();
}

function thanks() {
  const title = kid.person ? `Thanks, ${kid.person.name}!` : "Thanks!";
  const top = topBar(group.name, "All done", kid.steps.length + 1, kid.steps.length);
  kid = null;
  const check = el("div", { className: "big-check" },
    svgEl("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "3", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
      svgEl("path", { d: "M5 12.5l4.5 4.5L19 7.5" })),
  );
  if (!shared) {
    // A friend without a phone might borrow this one, so they can still
    // check in from here.
    show(top, content(
      el("div", { className: "thanks" },
        check,
        el("h1", {}, title),
        el("p", { className: "big" }, "You're all done. You can put your phone away."),
        el("div", { className: "actions" },
          el("button", { className: "quiet", onclick: start }, "Check in someone else")),
      ),
    ));
    return;
  }
  // Goes back to the start by itself, in case a kid walks off without
  // tapping the button. The bar runs down while it waits.
  const timer = setTimeout(start, NEXT_KID_DELAY);
  show(top, content(
    el("div", { className: "thanks" },
      check,
      el("h1", {}, title),
      el("p", { className: "big" }, "You're all done. Please pass this to the next person."),
      el("div", { className: "countdown", "aria-hidden": "true" },
        el("span", { style: `animation-duration: ${NEXT_KID_DELAY}ms` })),
      el("div", { className: "actions" },
        el("button", {
          className: "lg",
          onclick: () => {
            clearTimeout(timer);
            start();
          },
        }, "Next person"),
      ),
    ),
  ));
}

// An old or mistyped link. The session screen always shows the current one.
function oldLink() {
  show(content(
    el("h1", {}, "This check-in link doesn't work"),
    el("p", { className: "big" }, "Ask your leader for a new check-in link."),
  ));
}

// Swaps in a new screen. Taps are ignored for a moment, so a quick double
// tap can't answer the next question by accident.
function show(...nodes) {
  main.replaceChildren(...nodes.flat().filter(Boolean));
  window.scrollTo(0, 0);
  // Screen readers start at the new heading: the question, or what happened.
  const heading = main.querySelector("h1");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  main.style.pointerEvents = "none";
  setTimeout(() => {
    main.style.pointerEvents = "";
  }, 400);
}

// The bar along the top: the group or the kid's name on the left, where
// they are on the right, and on questions one segment per question (now is
// the question on screen, counting from 1).
function topBar(left, right, now = null, total = 0) {
  return el("div", { className: "kid-top" },
    el("p", { className: "context" },
      el("span", {}, left),
      // Keeps the two apart for screen readers; the gap shows it on screen.
      el("span", { className: "visually-hidden" }, " · "),
      el("span", {}, right),
    ),
    now === null
      ? null
      : el("div", { className: "segments", "aria-hidden": "true" },
        Array.from({ length: total }, (_, i) => el("span", { className: i + 1 < now ? "done" : i + 1 === now ? "now" : "" }))),
  );
}

// What's on the screen, in a column that's easy to read on any width.
function content(...nodes) {
  return el("div", { className: "kid-main" }, nodes);
}

function chevron() {
  return svgEl("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
    svgEl("path", { d: "M15 18l-6-6 6-6" }));
}

function leaderLink() {
  return el("a", {
    className: "leader-link",
    href: urlFor("session.html", { group: group.id, session: session.number }),
  }, "Leader: back to the session screen");
}

function presentKids() {
  return byName(names.filter((person) => person.present));
}

// Sorted by name, then id, so two kids with the same name always stay in the
// same order.
function byName(people) {
  return [...people].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
