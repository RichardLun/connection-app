import { isTrialRoute, SAVE_TRIAL, TRIAL_HOME } from "../core/links.js";
import { SAMPLE_GROUP_ID } from "../core/trial-example.js";
import { createTrialStore } from "../core/trial.js";
import { el, urlFor } from "./app.js";

export const trialMode = isTrialRoute(location);
export const trialStore = createTrialStore(() => localStorage);

export function trialReadOnly(group) {
  return trialMode && (group.id === SAMPLE_GROUP_ID || Boolean(group.savingTo));
}

export async function openWorkspace() {
  if (!trialMode) {
    const { requireLeader } = await import("./auth.js");
    const leader = await requireLeader();
    return { leader, data: await import("../core/data.js") };
  }
  const home = document.querySelector("header.top a:first-child");
  home.href = TRIAL_HOME;
  home.textContent = "Connected trial";
  document.querySelector("main").before(el("aside", { className: "trial-banner no-print" },
    el("strong", {}, "Trial mode"),
    el("span", {}, "Use fictional names. Drafts stay in this browser until you choose to save them to an account.")));
  return { data: trialStore };
}

export function saveTrialLink() {
  return urlFor("signin.html", { mode: "signup", next: SAVE_TRIAL });
}
