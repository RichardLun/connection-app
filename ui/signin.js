// The sign-in screen, for leaders. A leader screen sends anyone who isn't
// signed in here as signin.html?next=SCREEN, and they go back there after
// signing in, creating an account or coming back from Google. A password
// reset email links back here with reset=1, to choose a new password.
import {
  currentLeader, signIn, signUp, sendPasswordReset, setNewPassword,
  onPasswordRecovery, googleEnabled, signInWithGoogle,
} from "../core/data.js";
import { safeNext } from "../core/links.js";
import { el, getParam, fullUrl, showError } from "./app.js";

// The same as the minimum password length set in Supabase Auth.
const MIN_PASSWORD = 8;

const main = document.querySelector("main");
const next = safeNext(getParam("next"));
// A reset link says so after the #, which Supabase reads and clears.
const resetting = getParam("reset") === "1" || new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
let google = false; // whether "Continue with Google" is switched on yet

onPasswordRecovery(showNewPassword);
start();

async function start() {
  const [leader, googleOn] = await Promise.all([currentLeader().catch(() => null), googleEnabled()]);
  google = googleOn;
  if (leader && resetting) showNewPassword();
  else if (leader) location.replace(next);
  else showSignIn(linkProblem());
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

function showSignIn(problem = null) {
  const email = emailBox();
  const password = passwordBox("current-password");
  const form = authForm("Sign in", async () => {
    await signIn(email.value.trim(), password.value);
    location.replace(next);
  }, [field("Email", email), field("Password", password)]);

  show(
    el("h1", {}, "Sign in"),
    el("p", { className: "muted" }, "For group leaders. Kids don't need an account: they check in with the link or QR code from a session's screen."),
    problem ? el("p", { className: "error", role: "alert" }, problem) : null,
    googleButton(),
    form,
    el("p", {},
      el("button", { type: "button", className: "plain", onclick: () => showSignUp(email.value) }, "Create an account"),
      " · ",
      el("button", { type: "button", className: "plain", onclick: () => showForgot(email.value) }, "Forgot your password?"),
    ),
  );
}

function showSignUp(typed = "") {
  const email = emailBox(typed);
  const password = passwordBox("new-password");
  const form = authForm("Create account", async () => {
    await signUp(email.value.trim(), password.value);
    location.replace(next);
  }, [field("Email", email), field("Password", password, `At least ${MIN_PASSWORD} characters.`)]);

  show(
    el("h1", {}, "Create a leader account"),
    el("p", { className: "muted" }, "Use your own email. You'll see the groups you make, and any you're invited to."),
    googleButton(),
    form,
    el("p", {}, el("button", { type: "button", className: "plain", onclick: () => showSignIn() }, "I already have an account")),
  );
}

function showForgot(typed = "") {
  const email = emailBox(typed);
  const form = authForm("Email me a link", async () => {
    await sendPasswordReset(email.value.trim(), fullUrl("signin.html", { reset: 1, next }));
    show(
      el("h1", {}, "Check your email"),
      el("p", {}, `If there's an account for ${email.value.trim()}, we've sent it a link to choose a new password. It can take a few minutes, and might land in spam.`),
      el("p", {}, el("button", { type: "button", className: "plain", onclick: () => showSignIn() }, "Back to sign in")),
    );
  }, [field("Email", email)]);

  show(
    el("h1", {}, "Forgot your password?"),
    el("p", { className: "muted" }, "We'll email you a link. Open it on any device to choose a new password."),
    form,
    el("p", {}, el("button", { type: "button", className: "plain", onclick: () => showSignIn() }, "Back to sign in")),
  );
}

// After a reset link: the leader is signed in, and picks a new password.
function showNewPassword() {
  const password = passwordBox("new-password");
  const form = authForm("Save new password", async () => {
    await setNewPassword(password.value);
    show(el("h1", {}, "Your new password is saved"), el("p", { className: "muted" }, "Opening your groups..."));
    location.replace(next);
  }, [field("New password", password, `At least ${MIN_PASSWORD} characters.`)]);

  show(el("h1", {}, "Set a new password"), form);
}

// A form with one button, which shows what went wrong under it if saving fails.
function authForm(buttonText, work, fields) {
  const button = el("button", { type: "submit" }, buttonText);
  const message = el("div", { role: "status" });
  return el("form", {
    className: "card",
    onsubmit: async (event) => {
      event.preventDefault();
      button.disabled = true;
      message.replaceChildren();
      try {
        await work();
      } catch (error) {
        showError(new Error(plainWords(error)), message);
      } finally {
        button.disabled = false;
      }
    },
  }, fields, el("div", { className: "actions" }, button), message);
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
  return el("div", { className: "actions" },
    el("button", {
      type: "button",
      className: "secondary",
      onclick: async () => {
        try {
          await signInWithGoogle(fullUrl("signin.html", { next }));
        } catch (error) {
          showError(new Error(plainWords(error)));
        }
      },
    }, "Continue with Google"),
  );
}

let fieldCount = 0;

function field(label, input, hint = "") {
  input.id = `field-${++fieldCount}`;
  return [
    el("label", { htmlFor: input.id }, label),
    hint ? el("p", { className: "field-hint muted" }, hint) : null,
    input,
  ];
}

function emailBox(value = "") {
  return el("input", { type: "email", autocomplete: "email", required: true, value });
}

function passwordBox(autocomplete) {
  return el("input", {
    type: "password",
    autocomplete,
    required: true,
    minLength: autocomplete === "new-password" ? MIN_PASSWORD : 1,
  });
}

function show(...nodes) {
  main.replaceChildren(...nodes.flat().filter(Boolean));
  main.querySelector("input")?.focus();
}
