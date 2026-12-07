// The group screen: a group's kids and sessions, and starting a new session.
// Open it as group.html?group=GROUP_ID.
import { hasData } from "../core/people.js";
import { checkIns, attendedCount } from "../core/responses.js";
import { SAMPLE_GROUP_ID } from "../core/trial-example.js";
import {
  el, getParam, urlFor, fullUrl, showError, copyLink, today, labelFor, kindTag, PROGRAM_TYPES, ACTIVITY_TYPES,
} from "./app.js";
import { QUESTIONS, choosableQuestionIds, defaultQuestionIds, questionIdsFor } from "../core/questions.js";
import {
  GROUP_TYPES, CHECK_IN_MODES, REPORT_PRIVACY, CHECK_IN_TIMINGS, optionLabel, nextCheckInTiming,
  isSingleActivity, usesNames, asksInteractions, canSwitchPrivacy, sessionWord,
} from "../core/settings.js";
import { openWorkspace, trialMode, trialReadOnly, saveTrialLink } from "./workspace.js";

const groupId = getParam("group");
const main = document.querySelector("main");
const backLink = () => el("a", { className: "crumb", href: urlFor("groups.html") }, trialMode ? "Trial home" : "All groups");

let group; // everything about the group, from loadGroup
let leader; // the signed-in leader, from requireLeader
let leaders = []; // who leads this group, owner first, from listLeaders
let data;

openWorkspace().then((workspace) => {
  ({ leader, data } = workspace);
  return start();
}).catch(showError);

async function start() {
  if (!groupId) {
    main.replaceChildren(
      el("p", { className: "error" }, "This link is missing the group. Open a group from the groups screen."),
      backLink(),
    );
    return;
  }

  main.replaceChildren(el("p", { className: "muted loading" }, "Loading..."));
  try {
    [group, leaders] = await Promise.all([data.loadGroup(groupId), trialMode ? [] : data.listLeaders(groupId)]);
  } catch (error) {
    fill(main,
      el("h1", {}, "Couldn't load this group"),
      trialMode ? null : el("p", {}, "The link might be wrong, the group might not be shared with you, or the internet might be down."),
      backLink(),
    );
    showError(error);
    return;
  }

  document.title = `${group.name} · Connected`;
  // Left out when empty, so a group without them has no stray "·".
  const details = [group.ageRange, labelFor(PROGRAM_TYPES, group.programType)].filter(Boolean).join(" · ");

  const support = group.reportPrivacy === "leader_support";
  const canCompare = group.sessions.length >= 2 && !isSingleActivity(group);
  const readOnly = trialReadOnly(group);
  const canSave = trialMode && group.id !== SAMPLE_GROUP_ID;

  // Sessions come first. On a computer, kids, leaders and the group's
  // settings sit in a column on the right; on a phone they come after.
  fill(main,
    backLink(),
    el("div", { className: "page-head" },
      el("div", {},
        el("h1", {}, group.name),
        el("p", { className: "meta" },
          details ? el("span", { className: "muted" }, details) : null,
          el("span", { className: "chip outline" }, optionLabel(CHECK_IN_MODES, group.checkInMode ?? "names_and_interactions")),
          el("span", { className: support ? "chip info" : "chip" }, support ? "Leader support" : "Group-only")),
      ),
      canCompare || canSave ? el("div", { className: "actions" },
        canCompare ? el("a", { className: "button secondary", href: urlFor("compare.html", { group: group.id }) }, "Compare sessions") : null,
        canSave ? el("a", { className: "button secondary", href: saveTrialLink() }, "Save trial work") : null) : null,
    ),
    trialMode && group.id === SAMPLE_GROUP_ID
      ? el("p", { className: "alert info" }, "This read-only sample uses fictional names and check-ins. Open a session to see its results or group report.")
      : group.savingTo ? el("p", { className: "alert info" }, "Saving this draft has started. Finish saving it to your account to make more changes.")
        : null,
    el("div", { className: "layout" },
      el("div", { className: "stack" },
        sessionsSection(),
        readOnly || (isSingleActivity(group) && group.sessions.length > 0) ? null : startSessionForm(),
      ),
      el("div", { className: "stack" },
        usesNames(group) && !readOnly ? kidsSection() : null,
        trialMode ? null : leadersCard(),
        settingsCard(),
      ),
    ),
  );
}

// What the leader chose when adding the group. Only privacy can change, and
// only in the direction that keeps the promise made to kids.
function settingsCard() {
  const privacy = group.reportPrivacy;
  const other = privacy === "leader_support" ? "group_only" : "leader_support";
  async function switchPrivacy() {
    if (other === "group_only" && !confirm("Switch to group-only reports? You can't switch back once kids have checked in.")) return;
    try {
      await data.setReportPrivacy(group.id, other);
      group.reportPrivacy = other;
      start();
    } catch (error) {
      showError(error);
    }
  }
  const canSwitch = !trialReadOnly(group) && canSwitchPrivacy(group, other);
  return el("section", { className: "card settings" },
    el("h2", {}, "How this group uses Connected"),
    el("dl", { className: "kv" },
      el("dt", {}, "Used for"),
      el("dd", {}, optionLabel(GROUP_TYPES, group.groupType ?? "regular")),
      el("dt", {}, "Kids are asked"),
      el("dd", {}, optionLabel(CHECK_IN_MODES, group.checkInMode ?? "names_and_interactions")),
      el("dt", {}, "Reports"),
      el("dd", {}, el("strong", {}, optionLabel(REPORT_PRIVACY, privacy)),
        el("span", { className: "muted field-hint" }, REPORT_PRIVACY.find((p) => p.value === privacy)?.hint ?? "")),
    ),
    canSwitch
      ? el("div", { className: "actions" },
        el("button", { type: "button", className: "secondary", onclick: switchPrivacy },
          other === "group_only" ? "Switch to group-only reports" : "Add leader support"))
      : null,
    canSwitch
      ? el("p", { className: "muted field-hint" }, other === "group_only"
        ? "Results stop naming or flagging kids. You can't switch back once kids have checked in."
        : "Only until the first kid checks in.")
      : null,
  );
}

// Who can open this group. Only its owner can invite or remove leaders (the
// database checks that too); every leader sees the same groups and results.
function leadersCard() {
  const isOwner = leaders.some((l) => l.userId === leader.id && l.role === "owner");
  const invite = el("div");

  async function remove(person) {
    if (!confirm(`Remove ${person.email}? They won't see this group any more. The group's check-in links change too, so kids need the new QR code from the session screen.`)) return;
    try {
      await data.removeLeader(group.id, person.userId);
      start();
    } catch (error) {
      showError(error);
    }
  }

  async function makeInvite(button) {
    button.disabled = true;
    try {
      const link = fullUrl("invite.html", { token: await data.createInvite(group.id) });
      const box = el("input", { type: "text", id: "invite-link", readOnly: true, value: link });
      const note = el("span", { className: "muted" });
      invite.replaceChildren(
        el("label", { htmlFor: "invite-link" }, "Send this link to one co-leader"),
        box,
        el("div", { className: "actions" },
          el("button", { type: "button", className: "secondary", onclick: () => copyLink(link, box, note) }, "Copy link"),
          note,
        ),
        el("p", { className: "field-hint muted" }, "It works once, for 14 days. They'll sign in or make an account, then join the group. " +
          "Send it only to people you trust: they'll see this group's kids and results."),
      );
    } catch (error) {
      showError(error);
    } finally {
      button.disabled = false;
    }
  }

  return el("section", { className: "card leaders" },
    el("div", { className: "card-head" }, el("h2", {}, "Leaders"), el("span", { className: "count" }, String(leaders.length))),
    el("ul", { className: "list" }, leaders.map((person) => el("li", { className: "row" },
      el("span", { className: "person" },
        el("span", { className: "avatar", "aria-hidden": "true" }, initial(person.email)),
        el("span", {},
          el("span", { className: "email" }, person.email),
          person.userId === leader.id ? el("span", { className: "muted small" }, "You") : null)),
      el("span", { className: "chip outline" }, person.role === "owner" ? "Owner" : "Co-leader"),
      isOwner && person.role === "leader"
        ? el("button", { type: "button", className: "danger sm", onclick: () => remove(person) }, "Remove")
        : null,
    ))),
    isOwner
      ? el("div", { className: "actions" },
        el("button", { type: "button", className: "secondary", onclick: (event) => makeInvite(event.currentTarget) }, "Invite a co-leader"))
      : el("p", { className: "muted" }, "Only the owner can invite or remove leaders."),
    invite,
  );
}

function startSessionForm() {
  const word = sessionWord(group).toLowerCase();
  const last = [...group.sessions].sort((x, y) => y.number - x.number)[0];
  const date = el("input", { type: "date", id: "date", value: today() });
  const activity = el("select", { id: "activity" },
    el("option", { value: "" }, "Choose one"),
    ACTIVITY_TYPES.map((type) => el("option", { value: type.value }, type.label)),
  );
  const note = el("input", { type: "text", id: "note", "aria-describedby": "note-hint" });
  const goal = el("textarea", { id: "goal", rows: 2, maxLength: 500, "aria-describedby": "goal-hint" });
  const learning = el("textarea", { id: "learning", rows: 2, maxLength: 500, "aria-describedby": "learning-hint" });
  const timing = el("select", { id: "timing" },
    CHECK_IN_TIMINGS.filter((t) => !t.retired).map((t) => el("option", { value: t.value }, t.label)),
  );
  timing.value = nextCheckInTiming(group, last);
  const picked = new Set(defaultQuestionIds(group));
  const boxes = choosableQuestionIds(group).map((id) => ({
    id,
    box: el("input", { type: "checkbox", checked: picked.has(id) }),
  }));
  const message = el("p", { className: "warning", hidden: true });
  const button = el("button", { type: "submit" }, isSingleActivity(group) ? "Set up the activity" : "Start session");

  async function onSubmit(event) {
    // Without this, the browser would reload the page instead of saving.
    event.preventDefault();
    message.hidden = true;
    const questions = questionIdsFor(group, boxes.filter(({ box }) => box.checked).map(({ id }) => id));
    if (questions.length === 0 && !learning.value.trim()) {
      message.textContent = "Pick at least one question, or write a learning question.";
      message.hidden = false;
      return;
    }
    // Stops a double click from starting two sessions.
    button.disabled = true;
    try {
      // The database only accepts the listed activity types, so blanks are
      // saved as null rather than "".
      const session = await data.startSession(group.id, {
        date: date.value || null,
        activityType: activity.value || null,
        activityNote: note.value.trim() || null,
        activityGoal: goal.value.trim() || null,
        learningQuestion: learning.value.trim() || null,
        // An empty list isn't allowed, and a session with only a learning
        // question needs nothing else.
        questions: questions.length > 0 ? questions : ["learning"],
        checkInTiming: timing.value,
      });
      location.href = urlFor("session.html", { group: group.id, session: session.number });
    } catch (error) {
      showError(error);
      button.disabled = false;
    }
  }

  // The questions, goal and timing are folded away: most sessions keep the
  // last one's, so the card stays short.
  const questionsNote = el("span", { className: "summary-note" });
  const timingNote = el("span", { className: "summary-note" });
  function updateNotes() {
    const ticked = boxes.filter(({ box }) => box.checked).length;
    const same = last && boxes.every(({ id, box }) => box.checked === picked.has(id));
    questionsNote.textContent = `${ticked} ticked` + (same ? ` · same as ${sessionWord(group)} ${last.number}` : "");
    timingNote.textContent = CHECK_IN_TIMINGS.find((t) => t.value === timing.value)?.label ?? "";
  }
  timing.onchange = updateNotes;
  boxes.forEach(({ box }) => { box.onchange = updateNotes; });
  updateNotes();

  const title = isSingleActivity(group) ? "Set up the activity" : `Start ${word} ${last ? last.number + 1 : 1}`;
  return el("form", { className: "card start", onsubmit: onSubmit },
    el("div", { className: "card-head" },
      el("span", { className: "plus", "aria-hidden": "true" }, "+"),
      el("div", {},
        el("h2", {}, title),
        el("p", { className: "muted small" }, last
          ? `Ticked to match ${sessionWord(group)} ${last.number}, so the two can be compared.`
          : "Keep the same questions and timing each time, so sessions can be compared."))),
    el("div", { className: "field-row" },
      el("div", {}, el("label", { htmlFor: "date" }, "Date"), date),
      el("div", {}, el("label", { htmlFor: "activity" }, "Activity"), activity)),
    el("label", { htmlFor: "note" }, "Note ", el("span", { className: "optional", id: "note-hint" }, "optional")),
    note,
    el("details", { className: "disclose" },
      el("summary", {}, "Questions", questionsNote),
      el("div", { className: "body" },
        el("p", { className: "muted field-hint" },
          asksInteractions(group)
            ? "Who they worked with and who they talked to are always asked in this group. "
            : "This group isn't asked about other kids, so there's no network. ",
          last
            ? `Ticked to match ${sessionWord(group)} ${last.number}, so the two can be compared. Changing them makes comparisons less reliable.`
            : "Keep the same questions and timing each time, so sessions can be compared."),
        el("fieldset", { className: "choice-list" },
          boxes.map(({ id, box }) => el("label", { className: "checkbox" }, box,
            el("span", {}, kindTag(QUESTIONS[id].kind), QUESTIONS[id].wording,
              el("span", { className: "muted field-hint" }, questionNote(QUESTIONS[id]))),
          )),
        ),
      ),
    ),
    el("details", { className: "disclose" },
      el("summary", {}, "Activity goal and learning question", el("span", { className: "summary-note" }, "optional")),
      el("div", { className: "body" },
        el("label", { htmlFor: "goal" }, "Activity goal"),
        el("p", { className: "muted field-hint", id: "goal-hint" },
          "Optional. What kids should be able to identify or do afterwards. For example: " +
          "Kids will identify one way to help a new participant join a group."),
        goal,
        el("label", { htmlFor: "learning" }, "Learning question"),
        el("p", { className: "muted field-hint", id: "learning-hint" },
          `Optional. Asked at check-in, and the answers are kept apart from the other results. For example: ` +
          "A new student hasn't joined your group's activity yet. What could you do to help them take part?"),
        learning,
      ),
    ),
    el("details", { className: "disclose" },
      el("summary", {}, "When kids check in", timingNote),
      el("div", { className: "body" },
        el("label", { htmlFor: "timing" }, "When kids check in"),
        timing,
      ),
    ),
    message,
    el("div", { className: "actions" }, button),
  );

  function questionNote(question) {
    const parts = [question.researchTested ? `Research-tested: ${question.source}.` : "Not research-tested."];
    if (question.askedOnce) parts.push("Asked once per kid, at their first check-in that includes it.");
    if (question.purposeUnclear) parts.push("Purpose unclear: not interaction, belonging or learning.");
    if (question.retired) parts.push(`Older wording, kept so this group's ${word}s stay comparable.`);
    return parts.join(" ");
  }
}

function sessionsSection() {
  const newestFirst = [...group.sessions].reverse();
  return el("section", { className: "card sessions" },
    el("div", { className: "card-head" },
      el("h2", {}, isSingleActivity(group) ? "Activity" : "Sessions"),
      newestFirst.length > 0 ? el("span", { className: "count" }, String(newestFirst.length)) : null),
    newestFirst.length === 0
      ? el("p", { className: "muted" }, "No sessions yet.")
      : el("ul", { className: "list" }, newestFirst.map(sessionRow)),
  );
}

function sessionRow(session) {
  const name = isSingleActivity(group) ? "Activity" : `Session ${session.number}`;
  const text = [shortDate(session.date), labelFor(ACTIVITY_TYPES, session.activityType)].filter(Boolean).join(" · ");
  return el("li", {},
    el("a", { href: urlFor("session.html", { group: group.id, session: session.number }) },
      el("span", { className: "tile", "aria-hidden": "true" }, String(session.number)),
      el("span", { className: "what" }, el("strong", {}, name), text ? el("span", { className: "muted" }, text) : null),
      checkedInChip(session),
    ),
  );
}

// How many kids checked in, counted by core/responses.js the same way as on
// the session screen. Groups without names only know how many took part once
// the leader types it in.
function checkedInChip(session) {
  const done = checkIns(group, session).length;
  const tookPart = attendedCount(group, session);
  if (done === 0 && !tookPart) return el("span", { className: "chip" }, "No check-ins yet");
  const everyone = tookPart > 0 && done === tookPart;
  const text = tookPart === null ? `${done} checked in` : `${done} of ${tookPart} checked in`;
  return el("span", { className: everyone ? "chip ok" : "chip" }, everyone ? `✓ ${text}` : text);
}

// "2026-11-27" as "Thu 27 Nov" (in the leader's own language). Read at
// midnight local time, or some time zones would show the day before.
function shortDate(date) {
  if (!date) return null;
  const day = new Date(`${date}T00:00`);
  const thisYear = day.getFullYear() === new Date().getFullYear();
  return day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: thisYear ? undefined : "numeric" });
}

// The first letter of a name or email, for the round badge next to it.
function initial(text) {
  return text.trim().charAt(0).toUpperCase();
}

function kidsSection() {
  const list = el("ul", { className: "list kids" });
  const empty = el("p", { className: "muted" }, "No kids yet. Add them above, one name at a time.");
  const count = el("span", { className: "count" });
  const message = el("p", { className: "warning", hidden: true });
  const name = el("input", { type: "text", id: "kid-name", required: true, placeholder: "A name, like Sam P." });
  const button = el("button", { type: "submit", className: "secondary" }, "Add");

  // Only the list is redrawn after adding a kid, so the cursor stays in the
  // box for the next name.
  function showKids() {
    list.replaceChildren(...byName(group.people).map(kidRow));
    list.hidden = group.people.length === 0;
    empty.hidden = group.people.length > 0;
    count.textContent = group.people.length > 0 ? String(group.people.length) : "";
  }

  function kidRow(person) {
    // Each kid is a chip: tap the name to edit it, or × to remove the kid.
    const row = el("li", { className: "kid" });
    const edit = el("button", { type: "button", className: "kid-name", "aria-label": `Edit ${person.name}`, title: "Edit" },
      el("span", { className: "avatar", "aria-hidden": "true" }, initial(person.name)),
      person.name,
    );
    edit.onclick = () => {
      const form = editForm(person);
      row.classList.add("editing");
      row.replaceChildren(form);
      form.querySelector("input").select();
    };
    // Only offered when there's nothing to lose. removePerson checks again,
    // in case the kid checked in after this page loaded.
    const remove = hasData(group, person.id)
      ? null
      : el("button", { type: "button", className: "remove", "aria-label": `Remove ${person.name}`, title: "Remove" }, "×");
    if (remove) remove.onclick = () => onRemove(person, remove);

    fill(row, edit, remove);
    return row;
  }

  function editForm(person) {
    const input = el("input", { type: "text", value: person.name, required: true, "aria-label": `New name for ${person.name}` });
    const warning = el("p", { className: "warning", hidden: true });
    const save = el("button", { type: "submit" }, "Save");
    const cancel = el("button", { type: "button", className: "secondary", onclick: showKids }, "Cancel");

    async function onSave(event) {
      event.preventDefault();
      warning.hidden = true;
      const trimmed = checkName(input, warning, person.id);
      if (!trimmed) return;
      if (trimmed === person.name) {
        showKids();
        return;
      }

      save.disabled = true;
      try {
        const saved = await data.renamePerson(person.id, trimmed);
        person.name = saved.name;
        showKids();
      } catch (error) {
        showError(error);
        save.disabled = false;
      }
    }

    return el("form", { className: "edit-kid", onsubmit: onSave },
      input,
      warning,
      el("div", { className: "actions" }, save, cancel),
    );
  }

  async function onRemove(person, button) {
    if (!confirm(`Remove ${person.name}? This can't be undone.`)) return;
    button.disabled = true;
    try {
      await data.removePerson(person.id);
      group.people = group.people.filter((other) => other.id !== person.id);
      showKids();
    } catch (error) {
      showError(error);
      button.disabled = false;
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    message.hidden = true;
    const trimmed = checkName(name, message);
    if (!trimmed) return;

    // Stops pressing Enter twice from adding the same kid twice.
    button.disabled = true;
    try {
      const person = await data.addPerson(group.id, trimmed);
      group.people.push({ id: person.id, name: person.name });
      showKids();
      name.value = "";
    } catch (error) {
      showError(error);
    }
    button.disabled = false;
    name.focus();
  }

  showKids();
  return el("section", { className: "card kids-card" },
    el("div", { className: "card-head" }, el("h2", {}, "Kids"), count),
    el("form", { className: "add-kid", onsubmit: onSubmit },
      el("label", { htmlFor: "kid-name" }, "Add a kid"),
      el("div", { className: "input-group" }, name, button),
      message,
    ),
    empty,
    list,
    el("p", { className: "muted small" }, "Tap a name to fix it. × removes a kid who isn't in any session yet."),
  );
}

// The same rules for adding and renaming a kid, so the two can't drift
// apart. Gives back the trimmed name, or null after showing what's wrong.
// skipId is the kid being renamed, so "ana" can become "Ana".
function checkName(input, warning, skipId) {
  const trimmed = input.value.trim();
  if (!trimmed) {
    input.value = "";
    input.focus();
    return null;
  }

  // Two kids with the same name would get two identical buttons on the
  // check-in screen.
  const taken = group.people.some((person) =>
    person.id !== skipId && person.name.trim().toLowerCase() === trimmed.toLowerCase());
  if (taken) {
    warning.textContent = `There's already a kid called ${trimmed}. Add a last initial, like "${trimmed} P.".`;
    warning.hidden = false;
    input.focus();
    return null;
  }
  return trimmed;
}

// Like replaceChildren, but skips null. The browser's own replaceChildren
// would show a null as the word "null".
function fill(box, ...parts) {
  box.replaceChildren(...parts.filter(Boolean));
}

// Sorted by name, then id, the same as the check-in screen, so kids are in
// the same order on both.
function byName(people) {
  return [...people].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
