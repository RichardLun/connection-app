// Opening an invite link lets the signed-in leader join a group as a
// co-leader. Open it as invite.html?token=TOKEN; the group's owner makes the
// link on the group's screen. Anyone signed out goes to sign-in first, then
// comes back here.
import { acceptInvite, signOut } from "../core/data.js";
import { isToken } from "../core/links.js";
import { el, getParam, urlFor, showError } from "./app.js";
import { requireLeader } from "./auth.js";

const main = document.querySelector("main");
const token = getParam("token");

requireLeader().then(showInvite);

// Each link works only once, so the leader sees which account will join and
// chooses to accept, instead of joining as soon as the page opens.
function showInvite(leader) {
  if (!isToken(token)) {
    problem("This invite link isn't complete. Ask the group's owner to send it again.");
    return;
  }
  const message = el("div");
  const accept = el("button", { type: "button", className: "lg block" }, "Accept invite");
  accept.addEventListener("click", async () => {
    accept.disabled = true;
    accept.textContent = "Joining...";
    try {
      const groupId = await acceptInvite(token);
      location.replace(urlFor("group.html", { group: groupId }));
    } catch (error) {
      console.error(error);
      problem(error.message);
    }
  });
  main.replaceChildren(
    el("img", { className: "invite-mark", src: "favicon.svg", alt: "", width: 56, height: 56 }),
    el("h1", {}, "You're invited to co-lead a group"),
    el("p", { className: "lead muted" }, "A group's owner sent you this link. Accept it to lead the group with them: it'll show up in your groups."),
    el("p", { className: "joining-as" }, "You'll join as ", el("strong", {}, leader.email), "."),
    message,
    accept,
    el("div", { className: "invite-more" },
      el("button", {
        type: "button",
        className: "quiet",
        onclick: async () => {
          try {
            await signOut();
            location.replace(urlFor("signin.html", { next: location.pathname + location.search }));
          } catch (error) {
            showError(error, message);
          }
        },
      }, "Use a different account"),
      el("a", { className: "button quiet", href: "groups.html" }, "Not now"),
    ),
  );
}

function problem(text) {
  main.replaceChildren(
    el("h1", {}, "Couldn't join the group"),
    el("p", { className: "error", role: "alert" }, text),
    el("a", { className: "button secondary block", href: "groups.html" }, "Your groups"),
  );
}
