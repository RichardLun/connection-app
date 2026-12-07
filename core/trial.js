import { hasData } from "./people.js";
import { canSwitchPrivacy, isSingleActivity } from "./settings.js";
import { SAMPLE_GROUP_ID, sampleGroup } from "./trial-example.js";

const KEY = "connected-trial-v1";

// Same group shape as loadGroup(), but with no Supabase client or account.
export function createTrialStore(storage, newId = () => crypto.randomUUID()) {
  function drafts() {
    try {
      const groups = JSON.parse(storage().getItem(KEY) ?? "[]");
      if (!Array.isArray(groups)) throw new Error("Expected a list of drafts.");
      return groups;
    } catch (error) {
      throw new Error("Couldn't open your trial drafts in this browser.", { cause: error });
    }
  }

  function change(edit) {
    const groups = drafts();
    const result = edit(groups);
    try {
      storage().setItem(KEY, JSON.stringify(groups));
    } catch (error) {
      throw new Error("Couldn't save this change. Check that this browser allows site storage.", { cause: error });
    }
    return result;
  }

  function findGroup(groups, id) {
    const group = groups.find((group) => group.id === id);
    if (!group) throw new Error("This trial group isn't in this browser. Open the sample group or create a new draft.");
    return group;
  }

  function editable(group) {
    if (group.savingTo) throw new Error("Finish saving this draft to its account before editing it again.");
    return group;
  }

  function changeRow(collection, id, edit) {
    return change((groups) => {
      for (const group of groups) {
        const row = group[collection].find((item) => item.id === id);
        if (row) return edit(editable(group), row);
      }
      throw new Error("This item isn't in your trial drafts.");
    });
  }

  return {
    drafts,
    listGroups() {
      return drafts().map((group) => ({
        id: group.id, name: group.name, age_range: group.ageRange, program_type: group.programType,
        group_type: group.groupType, check_in_mode: group.checkInMode, report_privacy: group.reportPrivacy,
      }));
    },
    loadGroup(id) {
      return id === SAMPLE_GROUP_ID ? sampleGroup() : findGroup(drafts(), id);
    },
    createGroup(name, settings) {
      return change((groups) => {
        const group = { ...settings, id: newId(), name, people: [], sessions: [] };
        groups.unshift(group);
        return group;
      });
    },
    setReportPrivacy(groupId, reportPrivacy) {
      return change((groups) => {
        const group = editable(findGroup(groups, groupId));
        if (!canSwitchPrivacy(group, reportPrivacy)) throw new Error("This group's report setting can't be changed.");
        group.reportPrivacy = reportPrivacy;
      });
    },
    addPerson(groupId, name) {
      return change((groups) => {
        const person = { id: newId(), name };
        editable(findGroup(groups, groupId)).people.push(person);
        return person;
      });
    },
    renamePerson(personId, name) {
      return changeRow("people", personId, (_group, person) => {
        person.name = name;
        return person;
      });
    },
    removePerson(personId) {
      return changeRow("people", personId, (group) => {
        if (hasData(group, personId)) throw new Error("This kid can't be removed because they have saved attendance.");
        group.people = group.people.filter((person) => person.id !== personId);
      });
    },
    startSession(groupId, plan) {
      return change((groups) => {
        const group = editable(findGroup(groups, groupId));
        if (isSingleActivity(group) && group.sessions.length) throw new Error("A single activity can only have one session.");
        const session = {
          ...plan, id: newId(), number: group.sessions.length + 1,
          present: [], answers: [], anonymousAnswers: [], learningAnswers: [], ticks: [],
        };
        group.sessions.push(session);
        return session;
      });
    },
    setPresent(sessionId, personIds) {
      return changeRow("sessions", sessionId, (group, session) => {
        if (personIds.some((id) => !group.people.some((person) => person.id === id))) {
          throw new Error("Someone marked as here is no longer in this group. Reload and try again.");
        }
        session.present = [...new Set(personIds)];
      });
    },
    updateSession(sessionId, changes) {
      return changeRow("sessions", sessionId, (_group, session) => {
        Object.assign(session, changes);
        if ("tryNext" in changes || "howItWent" in changes) session.notesUpdatedAt = new Date().toISOString();
      });
    },
    beginSave(groupId, leaderId) {
      // Keep the draft unchanged and tied to the same account on a retry.
      return change((groups) => {
        const group = findGroup(groups, groupId);
        if (group.savingTo && group.savingTo !== leaderId) {
          throw new Error("Sign in to the account that started saving this draft.");
        }
        group.savingTo = leaderId;
        return group;
      });
    },
    finishSave(groupId, leaderId) {
      return change((groups) => {
        const index = groups.findIndex((group) => group.id === groupId);
        if (index < 0) return; // It was already saved in another tab.
        if (groups[index].savingTo !== leaderId) throw new Error("This draft wasn't saved to your account.");
        groups.splice(index, 1);
      });
    },
  };
}
