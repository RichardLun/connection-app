// The sign-in screen, for leaders. A leader screen sends anyone who isn't
// signed in here as signin.html?next=SCREEN, and they go back there after
// signing in, creating an account or coming back from Google. A password
// reset email links back here with reset=1, to choose a new password.
import {
  currentLeader, signIn, signUp, sendPasswordReset, setNewPassword,
  onPasswordRecovery, googleEnabled, signInWithGoogle,
} from "../core/data.js";
import { safeNext, SAVE_TRIAL, TRIAL_HOME } from "../core/links.js";
import { el, svgEl, getParam, fullUrl, showError } from "./app.js";

// The same as the minimum password length set in Supabase Auth.
const MIN_PASSWORD = 8;

const main = document.querySelector("main");
const next = safeNext(getParam("next"));
const savingTrial = next === SAVE_TRIAL;
// A reset link says so after the #, which Supabase reads and clears.
const resetting = getParam("reset") === "1" || new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
// Someone who opened an invite link signs in here first, then goes back to it.
const invited = next.startsWith("/ui/invite.html");
let google = false; // whether "Continue with Google" is switched on yet

onPasswordRecovery(showNewPassword);
start();

async function start() {
  const [leader, googleOn] = await Promise.all([currentLeader().catch(() => null), googleEnabled()]);
  google = googleOn;
  if (leader && resetting) showNewPassword();
  else if (leader) location.replace(next);
  else {
    const problem = linkProblem();
    if (savingTrial && getParam("mode") === "signup" && !problem) showSignUp();
    else showSignIn("", { problem });
  }
}

// A Google or reset link that didn't work comes back with what went wrong.
function linkProblem() {
  const fromHash = new URLSearchParams(location.hash.slice(1)).get("error_description");
  const problem = fromHash ?? getParam("error_description");
  if (!problem) return null;
  return /expired|invalid/i.test(problem)
    ? "That link has expired or was already used. Ask for a new one below."
    : problem;
}

function showSignIn(typed = "", { problem = null, fromTab = false } = {}) {
  const email = emailBox(typed);
  const password = passwordBox("current-password");
  const forgot = el("button", { type: "button", className: "plain small", onclick: () => showForgot(email.value) }, "Forgot password?");
  show([
    heading("Welcome back"),
    el("p", { className: "lead muted" }, "Sign in to see your groups. Kids don't need an account: they check in with the QR code."),
    invitedNote(),
    trialNote(),
    problem ? el("p", { className: "error", role: "alert" }, problem) : null,
    tabs("signin", email),
    panel("signin",
      authForm("Sign in", [
        field("Email", email),
        field("Password", password, { extra: forgot, reveal: true }),
      ], async () => {
        await signIn(email.value.trim(), password.value);
        location.replace(next);
      }),
    ),
  ], fromTab ? "[aria-selected=true]" : "input");
}

function showSignUp(typed = "", { fromTab = false } = {}) {
  const email = emailBox(typed);
  const password = passwordBox("new-password");
  const again = passwordBox("new-password");
  show([
    heading("Create a leader account"),
    el("p", { className: "lead muted" }, "Use your own email. You'll see the groups you make, and any you're invited to. Kids don't need an account."),
    invitedNote(),
    trialNote(),
    tabs("signup", email),
    panel("signup",
      authForm("Create account", [
        field("Email", email),
        field("Password", password, { hint: `At least ${MIN_PASSWORD} characters.`, reveal: true }),
        field("Confirm password", again, { copies: password }),
      ], async () => {
        await signUp(email.value.trim(), password.value);
        location.replace(next);
      }),
    ),
  ], fromTab ? "[aria-selected=true]" : "input");
}

function showForgot(typed = "") {
  const email = emailBox(typed);
  show([
    heading("Forgot your password?"),
    el("p", { className: "lead muted" }, "Enter your email and we'll send you a link. Open it on any device to choose a new password."),
    authForm("Send reset link", [field("Email", email)], async () => {
      const address = email.value.trim();
      await sendPasswordReset(address, fullUrl("signin.html", { reset: 1, next }));
      show([
        heading("Check your email"),
        el("p", { className: "alert success", role: "status" }, `If there's an account for ${address}, we've sent it a link to choose a new password. It can take a few minutes, and might land in spam.`),
        backButton(address),
      ], "h1");
    }),
    backButton(typed),
  ]);
}

// After a reset link: the leader is signed in, and picks a new password.
function showNewPassword() {
  const password = passwordBox("new-password");
  const again = passwordBox("new-password");
  show([
    heading("Set a new password"),
    el("p", { className: "lead muted" }, "The link in your email signed you in. Choose a new password for next time."),
    authForm("Save new password", [
      field("New password", password, { hint: `At least ${MIN_PASSWORD} characters.`, reveal: true }),
      field("Confirm new password", again, { copies: password }),
    ], async () => {
      await setNewPassword(password.value);
      show([heading("Your new password is saved"), el("p", { className: "alert success", role: "status" }, "Opening your groups...")], "h1");
      location.replace(next);
    }),
  ]);
}

// Sign in | Create account, as two tabs over the form. The arrow keys move
// between them, like any other tabs.
function tabs(current, email) {
  const list = el("div", { className: "segmented", role: "tablist", "aria-label": "Sign in or create an account" });
  for (const [mode, label, open] of [["signin", "Sign in", showSignIn], ["signup", "Create account", showSignUp]]) {
    const selected = mode === current;
    list.append(el("button", {
      type: "button",
      role: "tab",
      id: `tab-${mode}`,
      "aria-selected": String(selected),
      "aria-controls": "auth-panel",
      tabIndex: selected ? 0 : -1,
      onclick: () => { if (!selected) open(email.value, { fromTab: true }); },
    }, label));
  }
  list.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    list.querySelector("[aria-selected=false]").click();
  });
  return list;
}

function panel(mode, form) {
  return el("div", { role: "tabpanel", id: "auth-panel", "aria-labelledby": `tab-${mode}` },
    form, googleButton(), footnote());
}

// A form with one main button. It checks the boxes first and says what's
// wrong under each one; if the server says no, the reason shows above the button.
function authForm(buttonText, fields, work) {
  const button = el("button", { type: "submit", className: "lg block" }, buttonText);
  const message = el("div");
  return el("form", {
    noValidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      message.replaceChildren();
      if (!fieldsOk(event.target)) return;
      button.disabled = true;
      try {
        await work();
      } catch (error) {
        showError(new Error(plainWords(error)), message);
      } finally {
        button.disabled = false;
      }
    },
  }, fields, message, button);
}

function fieldsOk(form) {
  let firstBad = null;
  for (const input of form.querySelectorAll("input")) {
    const problem = problemWith(input);
    const line = document.getElementById(`${input.id}-problem`);
    line.textContent = problem;
    line.hidden = !problem;
    input.setAttribute("aria-invalid", String(Boolean(problem)));
    if (problem && !firstBad) firstBad = input;
  }
  firstBad?.focus();
  return !firstBad;
}

// What's wrong with a box, in a few words, or "" if it's fine. A confirm box
// only has to match the box it copies.
function problemWith(input) {
  const copied = document.getElementById(input.dataset.copies ?? "");
  if (copied) return input.value === copied.value ? "" : "The passwords don't match.";
  if (!input.value) return input.type === "email" ? "Enter your email." : "Enter a password.";
  if (input.validity.typeMismatch) return "That doesn't look like an email address.";
  if (input.autocomplete === "new-password" && input.value.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  return "";
}

// Supabase's messages, in the app's words where they could confuse.
function plainWords(error) {
  const text = error?.message ?? String(error);
  if (/invalid login credentials/i.test(text)) return "That email and password don't match. Check them, or reset your password.";
  if (/already registered|already exists/i.test(text)) return "There's already an account with that email. Sign in instead.";
  if (/rate limit/i.test(text)) return "Too many tries just now. Wait a few minutes, then try again.";
  if (/failed to fetch|network/i.test(text)) return "Couldn't reach the server. Check the internet connection.";
  return text;
}

function googleButton() {
  if (!google) return null;
  const message = el("div");
  return [
    el("p", { className: "or" }, "or"),
    el("button", {
      type: "button",
      className: "google lg block",
      onclick: async () => {
        message.replaceChildren();
        try {
          await signInWithGoogle(fullUrl("signin.html", { next }));
        } catch (error) {
          showError(new Error(plainWords(error)), message);
        }
      },
    }, googleLogo(), "Continue with Google"),
    message,
  ];
}

// Google asks for its "G" on its sign-in buttons.
function googleLogo() {
  return svgEl("svg", { viewBox: "0 0 48 48", width: 20, height: 20, "aria-hidden": "true" },
    svgEl("path", { fill: "#EA4335", d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" }),
    svgEl("path", { fill: "#4285F4", d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" }),
    svgEl("path", { fill: "#FBBC05", d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" }),
    svgEl("path", { fill: "#34A853", d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" }),
  );
}

function invitedNote() {
  if (!invited) return null;
  return el("p", { className: "alert info" }, "You've been invited to co-lead a group. Sign in or create an account first, then you can accept the invite.");
}

function footnote() {
  if (invited || savingTrial) return null;
  return el("p", { className: "footnote small muted" },
    "Invited by another leader? Sign in or create an account, then open the invite link again.", el("br"),
    "Just looking? ", el("a", { href: TRIAL_HOME }, "Try without an account"));
}

function trialNote() {
  if (!savingTrial) return null;
  return el("p", { className: "alert info" }, "After signing in, you can review your trial drafts and choose whether to save them. ",
    el("a", { href: TRIAL_HOME }, "Back to the trial"));
}

function backButton(typed) {
  return el("button", { type: "button", className: "quiet block", onclick: () => showSignIn(typed) }, "Back to sign in");
}

let fieldCount = 0;

// A label (with an optional button on the same line), a hint, the box, and
// a line under the box that says what's wrong with it.
function field(label, input, { hint = "", extra = null, reveal = false, copies = null } = {}) {
  const id = `field-${++fieldCount}`;
  input.id = id;
  if (copies) input.dataset.copies = copies.id;
  input.setAttribute("aria-describedby", hint ? `${id}-hint ${id}-problem` : `${id}-problem`);
  return el("div", { className: "field" },
    el("div", { className: "field-top" }, el("label", { htmlFor: id }, label), extra),
    hint ? el("p", { className: "field-hint", id: `${id}-hint` }, hint) : null,
    reveal ? el("div", { className: "pw-wrap" }, input, revealButton()) : input,
    el("p", { className: "field-problem", id: `${id}-problem`, hidden: true }),
  );
}

// Shows what's typed in every password box of the form, so the two copies
// can be checked by eye.
function revealButton() {
  const button = el("button", { type: "button", className: "quiet reveal", "aria-label": "Show password", "aria-pressed": "false" }, eyeIcon());
  button.addEventListener("click", () => {
    const showing = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(showing));
    for (const box of button.form.querySelectorAll("input[autocomplete$=password]")) box.type = showing ? "text" : "password";
  });
  return button;
}

function eyeIcon() {
  return svgEl("svg", {
    viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor",
    "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
  },
  svgEl("path", { d: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" }),
  svgEl("circle", { cx: 12, cy: 12, r: 3 }),
  );
}

function emailBox(value = "") {
  return el("input", { type: "email", autocomplete: "email", required: true, spellcheck: false, value });
}

function passwordBox(autocomplete) {
  return el("input", {
    type: "password",
    autocomplete,
    required: true,
    minLength: autocomplete === "new-password" ? MIN_PASSWORD : 1,
  });
}

// The heading can take the focus, for screens with no box to type in.
function heading(text) {
  return el("h1", { tabIndex: -1 }, text);
}

// Puts the card's contents on screen and moves the focus into it.
function show(nodes, focus = "input") {
  main.replaceChildren(...nodes.flat().filter(Boolean));
  (main.querySelector(focus) ?? main.querySelector("h1"))?.focus();
}
