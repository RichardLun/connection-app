// The links that need checking: where signing in goes back to, and the
// kids' check-in link. Kept here, apart from the page, so Node can test them.

// Where a leader lands after signing in when there's nowhere else to go.
export const HOME = "/ui/groups.html";
export const TRIAL_HOME = `${HOME}?trial=1`;
export const SAVE_TRIAL = `${HOME}?saveTrial=1`;

const TRIAL_PAGES = new Set(["groups.html", "group.html", "session.html", "results.html", "compare.html", "report.html"]);

export function isTrialRoute({ pathname, search }) {
  return pathname.startsWith("/ui/") && TRIAL_PAGES.has(pathname.slice(4)) &&
    new URLSearchParams(search).get("trial") === "1";
}

export function trialLinkParams(page, params, location) {
  return TRIAL_PAGES.has(page) && isTrialRoute(location) ? { ...params, trial: "1" } : params;
}

const BASE = "https://connected.invalid";
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The screen to open after signing in, from the sign-in screen's "next".
// Only a screen of this app is allowed (a path under /ui/ on this site), so
// a made-up link can't send a leader to another website once they've signed
// in. Anything else, and the sign-in screen itself, gives HOME.
export function safeNext(next) {
  if (typeof next !== "string" || !next.startsWith("/ui/") || /[^\x21-\x7e]|\\/.test(next)) return HOME;
  let url;
  try {
    url = new URL(next, BASE);
  } catch {
    return HOME;
  }
  // The URL tidies away "..", so this catches /ui/../anything.
  if (url.origin !== BASE || !url.pathname.startsWith("/ui/") || url.pathname === "/ui/signin.html") return HOME;
  return url.pathname + url.search + url.hash;
}

// Check-in and invite links carry a random id (a UUID), never a name.
export function isToken(value) {
  return typeof value === "string" && TOKEN.test(value);
}

// The address parameters for a session's check-in link, checkin.html?t=TOKEN.
// shared adds shared=1, for a device that kids pass around.
export function checkInParams(token, { shared = false } = {}) {
  if (!isToken(token)) throw new Error("This session doesn't have a check-in link yet. Refresh the page.");
  return shared ? { t: token, shared: 1 } : { t: token };
}
