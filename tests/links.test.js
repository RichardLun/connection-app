import test from "node:test";
import assert from "node:assert/strict";
import { safeNext, isToken, checkInParams, HOME, SAVE_TRIAL, TRIAL_HOME, isTrialRoute, trialLinkParams } from "../core/links.js";

const TOKEN = "3f2b8c1e-9d4a-4c5b-8e7f-1a2b3c4d5e6f";

test("sign-in goes back to the leader screen it came from", () => {
  assert.equal(safeNext("/ui/session.html?group=abc&session=2"), "/ui/session.html?group=abc&session=2");
  assert.equal(safeNext("/ui/groups.html"), "/ui/groups.html");
  assert.equal(safeNext(`/ui/invite.html?token=${TOKEN}#top`), `/ui/invite.html?token=${TOKEN}#top`);
});

test("sign-in never goes to another site or outside the app's screens", () => {
  const unsafe = [
    null, undefined, "", 42, "groups.html", "ui/groups.html",
    "https://evil.example/ui/groups.html", "//evil.example/ui/groups.html", "///evil.example/ui/x",
    "/\\evil.example/ui/x", "/ui/\\\\evil.example", "javascript:alert(1)", " /ui/groups.html",
    "/ui/../api/overview", "/ui/%2e%2e/api/overview", "/api/overview", "/index.html",
    "/ui/groups.html\n", "/ui/gro ups.html",
    // The sign-in screen itself would just come back to sign-in.
    "/ui/signin.html", "/ui/signin.html?next=/ui/groups.html",
  ];
  for (const next of unsafe) assert.equal(safeNext(next), HOME, `${JSON.stringify(next)} should give HOME`);
});

test("check-in links carry the session's token, plus shared=1 on a passed-around device", () => {
  assert.deepEqual(checkInParams(TOKEN), { t: TOKEN });
  assert.equal(new URLSearchParams(checkInParams(TOKEN, { shared: true })).toString(), `t=${TOKEN}&shared=1`);
  assert.throws(() => checkInParams(undefined), /check-in link/);
  assert.throws(() => checkInParams("abc"), /check-in link/);
});

test("only a UUID counts as a token, so old check-in links are recognised", () => {
  assert.equal(isToken(TOKEN), true);
  assert.equal(isToken(TOKEN.toUpperCase()), true);
  for (const value of [null, "", "1", `${TOKEN}x`, `x${TOKEN}`, "68708fce-4f5a-4d74-9f57"]) {
    assert.equal(isToken(value), false, String(value));
  }
});

test("trial links stay in the local workspace, but never carry trial mode into auth or real check-ins", () => {
  const local = new URL(TRIAL_HOME, "https://connected.invalid");
  assert.equal(isTrialRoute(local), true);
  assert.deepEqual(trialLinkParams("report.html", { group: "sample", session: 2 }, local), { group: "sample", session: 2, trial: "1" });
  for (const path of [SAVE_TRIAL, "/ui/invite.html?trial=1", "/ui/checkin.html?trial=1", "/ui/signin.html?trial=1"]) {
    assert.equal(isTrialRoute(new URL(path, local)), false);
  }
  assert.deepEqual(trialLinkParams("signin.html", { next: SAVE_TRIAL }, local), { next: SAVE_TRIAL });
  assert.equal(safeNext(SAVE_TRIAL), SAVE_TRIAL);
});
