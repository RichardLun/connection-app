// Every leader screen starts with requireLeader(). Anyone who isn't signed in
// goes to the sign-in screen, which comes back to the same screen afterwards.
// The kids' check-in and the welcome screen don't use it: they stay open.
import { currentLeader, signOut } from "../core/data.js";
import { safeNext } from "../core/links.js";
import { el, urlFor, showError } from "./app.js";

// Gives the signed-in leader ({ id, email }), and shows them in the top bar.
export async function requireLeader() {
  let leader = null;
  try {
    leader = await currentLeader();
  } catch (error) {
    showError(error);
  }
  if (!leader) {
    location.replace(urlFor("signin.html", { next: safeNext(location.pathname + location.search + location.hash) }));
    // The page is going away, so the screen never starts.
    return new Promise(() => {});
  }
  showLeader(leader);
  return leader;
}

function showLeader(leader) {
  const header = document.querySelector("header.top");
  if (!header) return;
  async function leave() {
    try {
      await signOut();
      location.replace("signin.html");
    } catch (error) {
      showError(error);
    }
  }
  // Goes last in the top bar, after the tips and help icons, so the Tab key
  // moves through it in the order it's shown. On a phone the email is hidden
  // and its first letter stands in for it.
  header.append(el("span", { className: "leader" },
    el("span", { className: "avatar", title: `Signed in as ${leader.email}`, "aria-hidden": "true" }, (leader.email ?? "?").charAt(0).toUpperCase()),
    el("span", { className: "leader-email", title: `Signed in as ${leader.email}` }, leader.email),
    el("button", { type: "button", className: "plain", onclick: leave }, "Sign out"),
  ));
}
