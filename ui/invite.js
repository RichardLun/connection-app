// Opening an invite link adds the signed-in leader to a group as a co-leader,
// then opens the group. Open it as invite.html?token=TOKEN; the group's owner
// makes the link on the group's screen.
import { acceptInvite } from "../core/data.js";
import { isToken } from "../core/links.js";
import { el, getParam, urlFor } from "./app.js";
import { requireLeader } from "./auth.js";

const main = document.querySelector("main");
const token = getParam("token");

requireLeader().then(join);

async function join() {
  if (!isToken(token)) {
    problem("This invite link isn't complete. Ask the group's owner to send it again.");
    return;
  }
  main.replaceChildren(el("p", { className: "muted" }, "Joining the group..."));
  try {
    const groupId = await acceptInvite(token);
    location.replace(urlFor("group.html", { group: groupId }));
  } catch (error) {
    console.error(error);
    problem(error.message);
  }
}

function problem(text) {
  main.replaceChildren(
    el("h1", {}, "Couldn't join the group"),
    el("p", { className: "error", role: "alert" }, text),
    el("a", { href: "groups.html" }, "← Your groups"),
  );
}
