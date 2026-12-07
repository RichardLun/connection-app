// The groups screen: every group as a card, and a form to add a new one.
import { HOME, TRIAL_HOME } from "../core/links.js";
import { SAMPLE_GROUP_ID } from "../core/trial-example.js";
import { el, getParam, showError, urlFor, labelFor, PROGRAM_TYPES } from "./app.js";
import { GROUP_TYPES, CHECK_IN_MODES, REPORT_PRIVACY, optionLabel } from "../core/settings.js";
import { openWorkspace, trialMode, trialStore, saveTrialLink } from "./workspace.js";

const main = document.querySelector("main");
const title = trialMode ? "Try Connected without an account" : "Your groups";
const newGroupText = trialMode ? "New trial group" : "New group";
let data;

openWorkspace().then((workspace) => {
  data = workspace.data;
  if (!trialMode && getParam("saveTrial") === "1") return showSaveTrial(workspace.leader);
  return start();
}).catch(showError);

async function start() {
  main.replaceChildren(el("h1", {}, title), el("p", { className: "muted loading" }, "Loading..."));
  let groups;
  try {
    groups = await data.listGroups();
  } catch (error) {
    main.replaceChildren(el("h1", {}, title), ...(trialMode ? [sampleCard()] : []));
    showError(error);
    return;
  }

  // The form stays folded away until the leader asks for it, so the groups
  // come first. On a computer it opens as a panel next to the cards.
  const page = el("div", { className: "groups-page" });
  const newGroup = el("button", {
    type: "button", className: trialMode ? "secondary" : "", "aria-expanded": "false", onclick: () => showForm(true),
  }, newGroupText);
  const form = addGroupForm(() => showForm(false));
  form.hidden = true;

  function showForm(open) {
    form.hidden = !open;
    page.classList.toggle("adding", open);
    newGroup.setAttribute("aria-expanded", String(open));
    if (open) form.querySelector("#name").focus();
    else newGroup.focus();
  }

  fill(page,
    form,
    groups.length > 0
      ? el("ul", { className: "group-cards" }, groups.map(groupCard))
      : trialMode ? null : el("div", { className: "card empty" },
        el("h2", {}, "Create your first group"),
        el("p", {}, "No groups yet. Create your first one, or ask a group's owner to invite you to theirs."),
        el("div", { className: "actions" },
          el("button", { type: "button", onclick: () => showForm(true) }, "Create your first group"))),
  );

  fill(main,
    el("div", { className: "page-head" },
      el("div", {},
        el("h1", {}, title),
        trialMode
          ? el("p", { className: "muted meta" }, "Explore the sample or make your own draft group.")
          : groups.length > 0
          ? el("p", { className: "muted meta" }, `${groups.length === 1 ? "1 group" : `${groups.length} groups`} · newest first`)
          : null),
      el("div", { className: "actions" },
        newGroup,
        trialMode && groups.length > 0
          ? el("a", { className: "button secondary", href: saveTrialLink() }, "Save trial work")
          : null)),
    trialMode ? sampleCard() : null,
    page,
  );
}

function sampleCard() {
  return el("section", { className: "card" },
    el("h2", {}, "Riverside Art Club"),
    el("p", {}, "A fictional group with two sessions already filled in. See the network picture, compare sessions, and open a group report."),
    el("div", { className: "actions" },
      el("a", { className: "button", href: urlFor("group.html", { group: SAMPLE_GROUP_ID }) }, "Explore the sample group"),
      el("a", { href: "signin.html" }, "Leader sign-in")));
}

function showSaveTrial(leader, problem) {
  let drafts;
  try {
    drafts = trialStore.drafts();
  } catch (error) {
    main.replaceChildren(el("h1", {}, "Save your trial work?"), el("a", { href: HOME }, "Your groups"));
    showError(error);
    if (problem) showError(problem, main.appendChild(el("div")));
    return;
  }
  const available = drafts.filter((group) => !group.savingTo || group.savingTo === leader.id);
  const message = el("div", {});
  const save = el("button", { type: "button", onclick: saveDrafts }, "Save to my account");

  async function saveDrafts() {
    save.disabled = true;
    message.replaceChildren(el("p", { className: "muted", role: "status" }, "Saving your trial work..."));
    try {
      for (const { id } of available) {
        await data.saveTrialGroup(trialStore.beginSave(id, leader.id), leader.id);
        trialStore.finishSave(id, leader.id);
      }
    } catch (error) {
      showSaveTrial(leader, new Error(`Couldn't finish saving. Any remaining drafts are still in this browser. ${error.message}`, { cause: error }));
      return;
    }
    const heading = el("h1", { tabIndex: -1 }, "Trial work saved");
    main.replaceChildren(heading, el("p", {}, "Your saved groups are now in your account."),
      el("a", { className: "button", href: HOME }, "Open your groups"));
    heading.focus();
  }

  fill(main,
    el("h1", {}, "Save your trial work?"),
    el("p", {}, "Signed in as ", el("strong", {}, leader.email), "."),
    available.length > 0 ? el("section", { className: "card" },
      el("p", {}, "Save these drafts, including their settings, names, session plans, attendance and notes. The sample group won't be copied."),
      el("ul", {}, available.map((group) => el("li", {}, group.name))),
      message,
      el("div", { className: "actions" }, save, el("a", { href: HOME }, "Continue without saving"))) : null,
    available.length < drafts.length
      ? el("p", { className: "warning" }, "Some drafts are already being saved to another account. Sign in to that account to finish.")
      : null,
    drafts.length === 0 ? el("p", {}, "There are no unsaved trial drafts in this browser.") : null,
    el("p", {}, el("a", { href: TRIAL_HOME }, "Back to the trial"), " · ", el("a", { href: HOME }, "Your groups")));
  if (problem) showError(problem, available.length > 0 ? message : undefined);
}

function groupCard(group) {
  // Left out when empty, so a group without them has no stray "·".
  const details = [
    group.age_range,
    labelFor(PROGRAM_TYPES, group.program_type),
    group.group_type === "single_activity" ? "Single activity" : null,
  ].filter(Boolean).join(" · ");
  const support = group.report_privacy === "leader_support";
  return el("li", {},
    el("a", { className: "card card-link", href: urlFor("group.html", { group: group.id }) },
      el("h2", {}, group.name),
      details ? el("p", { className: "muted" }, details) : null,
      el("p", { className: "chips" },
        el("span", { className: "chip outline" }, optionLabel(CHECK_IN_MODES, group.check_in_mode)),
        el("span", { className: support ? "chip info" : "chip" }, support ? "Leader support" : "Group-only"),
      ),
    ),
  );
}

function addGroupForm(close) {
  const name = el("input", { type: "text", id: "name", required: true });
  const ageRange = el("input", { type: "text", id: "age-range", "aria-describedby": "age-range-hint" });
  const programType = el("select", { id: "program-type" },
    el("option", { value: "" }, "Choose one"),
    PROGRAM_TYPES.map((type) => el("option", { value: type.value }, type.label)),
  );
  const groupType = choiceList("group-type", GROUP_TYPES, "regular");
  const mode = choiceList("check-in-mode", CHECK_IN_MODES, "names_and_interactions");
  const privacy = choiceList("report-privacy", REPORT_PRIVACY, "group_only");
  // Without names and interactions there's nobody to point out, so those
  // groups are always group-only and the choice is hidden.
  const privacyBox = el("div", {},
    el("h3", {}, "Reports"),
    privacy.box,
    el("p", { className: "alert info" },
      "Decide this before kids check in, and tell them what you chose. You can switch to group-only later, but not back."),
  );
  mode.box.onchange = () => { privacyBox.hidden = mode.value() !== "names_and_interactions"; };
  const save = el("button", { type: "submit", className: "block" }, trialMode ? "Create trial group" : "Create group");

  async function onSubmit(event) {
    // Without this, the browser would reload the page instead of saving.
    event.preventDefault();
    // required lets a name of only spaces through, so check the trimmed one.
    const trimmed = name.value.trim();
    if (!trimmed) {
      name.value = "";
      name.reportValidity();
      return;
    }

    // Stops a double click from making two groups.
    save.disabled = true;
    try {
      // The database only accepts the listed program types, so a blank
      // choice is saved as null rather than "".
      const checkInMode = mode.value();
      const group = await data.createGroup(trimmed, {
        ageRange: ageRange.value.trim() || null,
        programType: programType.value || null,
        groupType: groupType.value(),
        checkInMode,
        reportPrivacy: checkInMode === "names_and_interactions" ? privacy.value() : "group_only",
      });
      location.href = urlFor("group.html", { group: group.id });
    } catch (error) {
      showError(error);
      save.disabled = false;
    }
  }

  return el("form", { className: "card new-group", onsubmit: onSubmit },
    el("div", { className: "card-head" },
      el("h2", {}, newGroupText),
      el("button", { type: "button", className: "quiet sm close", "aria-label": "Close the new group form", onclick: close }, "✕"),
    ),
    el("label", { htmlFor: "name" }, "Group name"),
    name,
    el("div", { className: "field-row" },
      el("div", {},
        el("label", { htmlFor: "age-range" }, "Age range ", el("span", { className: "optional" }, "optional")),
        el("p", { className: "muted field-hint", id: "age-range-hint" }, "For example, 11-13."),
        ageRange),
      el("div", {},
        el("label", { htmlFor: "program-type" }, "Program type"),
        programType),
    ),
    el("h3", {}, "How will you use Connected?"),
    groupType.box,
    el("h3", {}, "What can kids be asked?"),
    mode.box,
    privacyBox,
    el("div", { className: "actions" }, save),
  );
}

// A set of radio buttons, each with a line explaining it.
function choiceList(name, options, selected) {
  const box = el("fieldset", { className: "choice-list" },
    options.map((option) => el("label", { className: "checkbox" },
      el("input", { type: "radio", name, value: option.value, checked: option.value === selected }),
      el("span", {}, option.label, el("span", { className: "muted field-hint" }, option.hint)),
    )),
  );
  return { box, value: () => box.querySelector("input:checked").value };
}

// Like replaceChildren, but skips null. The browser's own replaceChildren
// would show a null as the word "null".
function fill(box, ...parts) {
  box.replaceChildren(...parts.filter(Boolean));
}
