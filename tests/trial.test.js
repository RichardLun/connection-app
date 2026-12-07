import test from "node:test";
import assert from "node:assert/strict";
import { createTrialStore } from "../core/trial.js";
import { SAMPLE_GROUP_ID } from "../core/trial-example.js";
import { sessionReport } from "../core/report.js";
import { compareSessions } from "../core/compare.js";

const settings = { groupType: "regular", checkInMode: "names_and_interactions", reportPrivacy: "group_only" };
const plan = { date: "2026-12-07", questions: ["worked_with", "talked_to"], checkInTiming: "end_of_session" };

function trialBrowser() {
  const values = new Map();
  const storage = () => ({
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
  });
  return () => createTrialStore(storage);
}

test("the read-only example has report and comparison data without using draft storage", () => {
  const store = createTrialStore(() => { throw new Error("storage blocked"); });
  const sample = store.loadGroup(SAMPLE_GROUP_ID);
  const report = sessionReport(sample, 2);
  assert.deepEqual(report.participation, { attended: 5, checkedIn: 4, notCheckedIn: 1, extraCheckIns: 0 });
  assert.ok(report.sections.some((section) => section.kind === "learning"));
  assert.ok(compareSessions(sample).newLinks > 0);
  assert.throws(() => store.drafts(), /Couldn't open your trial drafts/);
});

test("a draft keeps its setup, attendance and notes on reload, separate from the sample", () => {
  const reload = trialBrowser();
  const store = reload();
  const group = store.createGroup("My draft", settings);
  const person = store.addPerson(group.id, "Example Name");
  const session = store.startSession(group.id, plan);
  store.setPresent(session.id, [person.id]);
  store.updateSession(session.id, { tryNext: "Try a pairs activity." });
  const reopened = reload();
  assert.deepEqual(reopened.listGroups().map(({ id }) => id), [group.id]);
  const loaded = reopened.loadGroup(group.id);
  assert.deepEqual(loaded.people, [person]);
  const report = sessionReport(loaded, 1);
  assert.equal(report.participation.attended, 1);
  assert.equal(report.participation.checkedIn, 0);
  assert.equal(report.notes.tryNext, "Try a pairs activity.");
  assert.throws(() => reopened.removePerson(person.id), /saved attendance/);
  assert.throws(() => reopened.beginSave(SAMPLE_GROUP_ID, "leader-a"), /isn't in this browser/);
});

test("a failed transfer keeps a stable, read-only draft for the same account to retry", () => {
  const reload = trialBrowser();
  const first = reload().createGroup("First draft", settings);
  const second = reload().createGroup("Second draft", settings);
  const snapshot = reload().beginSave(first.id, "leader-a");
  assert.throws(() => reload().beginSave(first.id, "leader-b"), /account that started saving/);
  assert.throws(() => reload().addPerson(first.id, "New name"), /before editing/);
  assert.deepEqual(reload().beginSave(first.id, "leader-a"), snapshot);
  reload().finishSave(first.id, "leader-a");
  assert.deepEqual(reload().drafts().map(({ id }) => id), [second.id]);
});
