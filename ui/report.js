// The group report for one session or activity: what was asked, how many
// answered out of how many attended, and the results for each kind of
// question, kept apart. Only group-level results are shown, so it looks the
// same whatever the group's privacy setting. Staff record what they'll try
// next here, and can print it or download it as a CSV.
// Open it as report.html?group=GROUP_ID&session=SESSION_NUMBER.
import { sessionReport } from "../core/report.js";
import { percent } from "../core/numbers.js";
import { extraCheckInsWarning } from "../core/responses.js";
import { reportCsv, sessionGexf } from "../core/exports.js";
import { RELATIONS } from "../core/network.js";
import { asks } from "../core/questions.js";
import { CHECK_IN_TIMINGS, CHECK_IN_MODES, optionLabel, showsIndividuals } from "../core/settings.js";
import {
  el, getParam, urlFor, showError, formatNumber, labelFor, kindTag, answeredWhen, downloadFile, fileName, ACTIVITY_TYPES,
} from "./app.js";
import { drawPicture, pictureKey } from "./picture.js";
import { openWorkspace, trialReadOnly } from "./workspace.js";

const groupId = getParam("group");
const sessionNumber = Number(getParam("session"));
const main = document.querySelector("main");

let data;
openWorkspace().then((workspace) => {
  data = workspace.data;
  return start();
}).catch(showError);

async function start() {
  if (!groupId || !Number.isInteger(sessionNumber) || sessionNumber < 1) {
    main.replaceChildren(
      el("p", { className: "error" }, "This link is missing the group or the session number. Open the report from a session's screen."),
      el("a", { href: urlFor("groups.html") }, "← All groups"),
    );
    return;
  }

  let group;
  try {
    group = await data.loadGroup(groupId);
  } catch (error) {
    main.replaceChildren(
      el("h1", {}, "Couldn't load this report"),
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
  draw(group, session);
}

function draw(group, session) {
  const report = sessionReport(group, session.number);
  const a = report.activity;
  const name = a.word === "Activity" ? "Activity" : `Session ${a.number}`;
  const title = `${name} report`;
  document.title = `${title} · ${group.name} · Connected`;

  main.replaceChildren(...[
    el("a", { className: "crumb no-print", href: urlFor("session.html", { group: group.id, session: session.number }) }, name),
    el("div", { className: "page-head" },
      el("div", {}, el("p", { className: "eyebrow" }, `${group.name} · Group report`), el("h1", {}, title)),
      el("div", { className: "actions" },
        el("button", { type: "button", className: "quiet", onclick: () => window.print() }, "Print or save as PDF"),
        el("button", {
          type: "button",
          className: "secondary",
          // Worked out when clicked, so it includes notes saved since the page opened.
          onclick: () => downloadFile(`${fileBase(group, session)}.csv`, `\uFEFF${reportCsv(sessionReport(group, session.number))}`, "text/csv;charset=utf-8"),
        }, "Download CSV"),
        report.network ? el("a", { className: "button secondary", href: "#gephi" }, "Gephi file") : null)),
    el("p", { className: "small muted no-print" }, "The CSV has group-level numbers only: no names, ids or individual answers."),
    about(report, session),
    participation(report),
    report.sections.map((section) => sectionCard(group, session, report, section)),
    report.network ? null : el("section", { className: "card kind-section interaction" },
      el("h2", {}, kindTag("interaction"), "Who connected with whom"),
      el("p", {}, report.noNetworkNote)),
    notesForm(group, session),
    report.network ? gephi(group, session) : null,
  ].flat().filter(Boolean));
}

// The activity, the date, what was asked and when.
function about(report, session) {
  const a = report.activity;
  const fact = (label, value) => (value ? [el("dt", {}, label), el("dd", {}, value)] : null);
  const asked = report.sections.flatMap((s) => s.questions).sort((x, y) => a.questionIds.indexOf(x.id) - a.questionIds.indexOf(y.id));
  return el("section", { className: "card" },
    el("h2", {}, "About this check-in"),
    el("dl", { className: "kv" },
      fact("Activity", labelFor(ACTIVITY_TYPES, a.activityType) || "Not recorded"),
      fact("Note", a.note),
      fact("Date", longDate(a.date) || "Not recorded"),
      fact("When", [answeredWhen(a.answeredFrom, a.answeredTo),
        optionLabel(CHECK_IN_TIMINGS, a.timing) || "Check-in timing not recorded"].join(" · ")),
      fact("Kids were asked", optionLabel(CHECK_IN_MODES, report.group.checkInMode)),
      fact("Activity goal", a.goal),
    ),
    el("h3", {}, "What was asked"),
    el("table", { className: "asked" },
      el("thead", {}, el("tr", {}, el("th", {}, "Kind"), el("th", {}, "Question"))),
      el("tbody", {}, asked.map((q) => el("tr", {}, el("td", {}, kindTag(q.kind)), el("td", {}, q.wording ?? q.label)))),
    ),
    session.questions ? null : el("p", { className: "small muted" }, "This session used the original Connected check-in."),
  );
}

// "Thu 27 Nov 2026" from a saved "2026-11-27". Midday, so no time zone can
// move it to another day.
function longDate(date) {
  if (!date) return "";
  return new Date(`${date}T12:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function participation(report) {
  const p = report.participation;
  const extra = extraCheckInsWarning(p.extraCheckIns);
  return [
    el("section", { className: "stats three" },
      stat("Attended", p.attended ?? "not recorded"),
      stat("Checked in", p.checkedIn),
      stat("Didn't check in", p.notCheckedIn ?? "n/a"),
    ),
    extra ? el("p", { className: "warning" }, extra) : null,
  ];
}

// One card per kind of question, so kinds are never mixed.
function sectionCard(group, session, report, section) {
  return el("section", { className: `card kind-section ${section.kind}` },
    el("div", { className: "section-title" },
      el("h2", {}, kindTag(section.kind), section.label),
      el("p", {}, section.asks)),
    section.kind === "interaction" && report.network ? network(group, session, report.network) : null,
    section.questions.map(questionBlock),
  );
}

function network(group, session, net) {
  const n = net.numbers;
  return el("div", { className: "network" },
    el("p", { className: "small muted" }, `Network: ${net.relation}. Everyone marked as here is included.`),
    el("div", { className: "stats three" },
      stat("Connections", n.links),
      stat("Connections per kid, on average", formatNumber(n.averageLinks, 1)),
      stat("Share of possible pairs who connected", formatNumber(n.density, 2), "0 to 1"),
      stat("How much the connections center on one kid", formatNumber(n.centralization, 2), "0 to 1"),
      stat("No reported connections", n.isolates, "Answered, named nobody"),
      stat("Not known", n.unknown, "Skipped, or didn't check in"),
    ),
    // The report is for the whole group, so the picture never has names.
    n.present > 0 ? el("div", { className: "picture-wrap" }, drawPicture(group, session.number, { names: false }), pictureKey()) : null,
  );
}

function questionBlock(q) {
  const counts = [`${q.answered} answered`, `${q.skipped} skipped (left out)`];
  if (q.notRecorded) counts.push(`${q.notRecorded} older check-ins named nobody, and didn't record whether that was "Nobody" or a skip`);
  if (q.notAsked) counts.push(`${q.notAsked} not asked (already asked at an earlier check-in)`);

  return el("div", { className: "question-result" },
    el("h3", {}, q.wording ?? q.label),
    el("p", { className: "small" },
      q.researchTested ? el("span", { className: "chip ok" }, "Research-tested") : el("span", { className: "chip outline" }, "Not research-tested"),
      " ",
      el("span", { className: "muted" }, [q.label, q.researchTested ? q.source : null].filter(Boolean).join(" · ")),
      q.purposeUnclear ? [" ", el("span", { className: "chip warn" }, "Purpose unclear: not interaction, belonging or learning")] : null),
    el("p", { className: "counts-line" },
      q.average !== undefined ? [el("b", {}, `Average ${formatNumber(q.average, 2)}`), ` on a ${q.min} to ${q.max} scale · `] : null,
      el("span", { className: "muted" }, counts.join(" · "))),
    result(q),
  );
}

function result(q) {
  if (q.named !== undefined) {
    return bars(q.kind, q.answered, [
      { label: "Named someone", count: q.named },
      { label: "Said nobody", count: q.none },
    ], [
      { label: "Skipped", count: q.skipped },
      q.notRecorded ? { label: "Not recorded", count: q.notRecorded } : null,
    ]);
  }
  if (q.byWording) {
    if (q.byWording.length === 0) return el("p", { className: "muted" }, "No answers yet.");
    // Answers given to a different wording (or to a question that was
    // cleared) say what they were asked.
    return el("div", {}, q.byWording.map(({ wording, answers }) => [
      wording && wording !== q.wording ? el("p", {}, el("strong", {}, "Asked as: "), wording) : null,
      el("ul", { className: "learning-answers" }, answers.map((answer) => el("li", {}, answer))),
    ]));
  }
  return el("div", {},
    q.multiple ? el("p", { className: "small muted" }, "Kids could pick more than one.") : null,
    bars(q.kind, q.answered, q.counts, [{ label: "Skipped", count: q.skipped }]),
  );
}

// One bar per answer, with its count and its share of the kids who
// answered. Skips get their own dashed row: they're left out of the shares
// and the average.
function bars(kind, answered, counts, leftOut) {
  const rows = [...counts, ...leftOut.filter(Boolean)];
  const most = Math.max(1, ...rows.map((c) => c.count));
  const row = (c, share) => el("li", { className: share === null ? "skipped" : "" },
    el("span", {}, c.label),
    el("span", { className: "track" }, el("span", { style: `width: ${(100 * c.count) / most}%` })),
    el("span", { className: "n" }, el("b", {}, String(c.count)), share === null ? " · left out" : share),
  );
  const shareOf = (count) => {
    const value = percent(count, answered);
    return value === null ? "" : ` · ${formatNumber(value, 0)}%`;
  };
  return el("ul", { className: `dist ${kind}` },
    counts.map((c) => row(c, shareOf(c.count))),
    leftOut.filter((c) => c && c.count > 0).map((c) => row(c, null)),
  );
}

// What staff decided, saved with the session so it's there next time.
function notesForm(group, session) {
  if (trialReadOnly(group)) {
    return el("section", { className: "card" },
      el("h2", {}, "Staff notes"),
      session.tryNext ? el("p", {}, el("strong", {}, "What will we try next? "), session.tryNext) : null,
      session.howItWent ? el("p", {}, el("strong", {}, "How did it go? "), session.howItWent) : null,
      !session.tryNext && !session.howItWent ? el("p", { className: "muted" }, "No notes yet.") : null,
    );
  }
  const tryNext = el("textarea", { id: "try-next", rows: 3, maxLength: 4000, value: session.tryNext ?? "" });
  const howItWent = el("textarea", { id: "how-it-went", rows: 3, maxLength: 4000, value: session.howItWent ?? "" });
  const status = el("span", { className: "muted" },
    session.notesUpdatedAt ? `Last saved ${new Date(session.notesUpdatedAt).toLocaleString()}` : "");
  const save = el("button", { type: "submit" }, "Save notes");

  async function onSubmit(event) {
    event.preventDefault();
    save.disabled = true;
    status.textContent = "Saving...";
    try {
      const changes = { tryNext: tryNext.value.trim() || null, howItWent: howItWent.value.trim() || null };
      await data.updateSession(session.id, changes);
      Object.assign(session, changes, { notesUpdatedAt: new Date().toISOString() });
      status.textContent = "Saved";
    } catch (error) {
      showError(error);
      status.textContent = "";
    }
    save.disabled = false;
  }

  return el("form", { className: "card", onsubmit: onSubmit },
    el("h2", {}, "Staff notes"),
    el("p", { className: "muted field-hint" },
      "About the group, not individual kids. Please don't write kids' names: these notes are included in the export."),
    el("label", { htmlFor: "try-next" }, "What will we try next?"),
    el("p", { className: "muted field-hint" }, "For example: demonstrate the activity first, then ask for feedback afterwards."),
    tryNext,
    el("label", { htmlFor: "how-it-went" }, "How did it go?"),
    el("p", { className: "muted field-hint" }, "Fill this in after trying it."),
    howItWent,
    el("div", { className: "actions" }, save, status),
  );
}

function fileBase(group, session) {
  return fileName(group.name, group.groupType === "single_activity" ? "activity" : `session ${session.number}`);
}

// The network for Gephi, one kind of connection per file.
function gephi(group, session) {
  const relations = ["either", "worked", "talked", ...(asks(session, "knew_before") ? ["knew"] : [])];
  const relation = el("select", { id: "relation" },
    relations.map((value) => el("option", { value }, RELATIONS[value].label)),
  );
  return el("section", { id: "gephi", className: "card no-print" },
    el("h2", {}, "Network file for Gephi"),
    el("p", { className: "small muted" }, showsIndividuals(group)
      ? "The Gephi file has every connection, with kids numbered, not named. Because this group has leader support, " +
        "it also has each kid's status (connected, no reported connections or unknown)."
      : "The Gephi file has every connection, with kids numbered, not named."),
    el("label", { htmlFor: "relation" }, "Kind of connection (one per file)"),
    relation,
    el("div", { className: "actions" },
      el("button", {
        type: "button",
        className: "secondary",
        onclick: () => downloadFile(`${fileBase(group, session)}-${relation.value}.gexf`, sessionGexf(group, session.number, relation.value), "application/xml"),
      }, "Download Gephi file"),
    ),
  );
}

// The label goes first, so it's read before the number.
function stat(label, value, note) {
  return el("div", { className: "stat" },
    el("div", { className: "label" }, label),
    el("div", { className: "value" }, String(value)),
    note ? el("p", { className: "note" }, note) : null,
  );
}
