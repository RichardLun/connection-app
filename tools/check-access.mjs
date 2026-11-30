// Checks the database's access rules against the real project, inside one
// transaction that is always rolled back, so nothing it does is kept.
//
//   npm install --no-save pg@8
//   SUPABASE_DB_PASSWORD=... node tools/check-access.mjs
//
// The password is the database password from .env.local (never commit it);
// without the variable, the script reads .env.local itself. If the lockdown
// migration (..._leader_sign_in_lockdown.sql) isn't applied yet, it's applied
// inside the transaction first, so this shows what it will do before it's
// pushed. Made-up leaders and groups are added for the checks; existing rows
// are only read. Prints one line per check, and exits with 1 if any fail.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const root = new URL("../", import.meta.url);
const env = existsSync(new URL(".env.local", root))
  ? Object.fromEntries(readFileSync(new URL(".env.local", root), "utf8").split("\n")
    .filter((line) => /^[A-Z_]+=/.test(line)).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]))
  : {};
const ref = process.env.SUPABASE_PROJECT_REF ?? env.SUPABASE_PROJECT_REF ?? "ngstaicldvasddmdypdp";
const password = process.env.SUPABASE_DB_PASSWORD ?? env.SUPABASE_DB_PASSWORD;
if (!password) {
  console.error("Set SUPABASE_DB_PASSWORD (the database password from .env.local).");
  process.exit(2);
}

let pg;
try {
  pg = (await import("pg")).default;
} catch {
  console.error("This needs the pg package: npm install --no-save pg@8");
  process.exit(2);
}

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST ?? "aws-0-us-east-1.pooler.supabase.com",
  port: 5432,
  database: "postgres",
  user: `postgres.${ref}`,
  password,
  ssl: { rejectUnauthorized: false },
});

let problems = 0;
function check(label, ok, detail = "") {
  console.log(ok ? "ok:" : "PROBLEM:", label, ok ? "" : String(detail).slice(0, 200));
  if (!ok) problems++;
}

// The lockdown locks the tables until the rollback, so every check is sent
// as one round trip: switching to the person, the statement, and back. The
// values are made here (ids, JSON), and quoted with escapeLiteral.
function asText(who, sql, params) {
  const bound = params.length === 0 ? sql
    : sql.replace(/\$(\d+)/g, (_, i) => (params[i - 1] === null ? "null" : client.escapeLiteral(String(params[i - 1]))));
  if (who === null) return `reset role; ${bound}; reset role;`;
  const claims = who === "anon" ? { role: "anon" } : { sub: who, role: "authenticated" };
  return `set local role ${who === "anon" ? "anon" : "authenticated"}; `
    + `select set_config('request.jwt.claims', ${client.escapeLiteral(JSON.stringify(claims))}, true); ${bound}; reset role;`;
}

// Runs one statement as someone: "anon", a user id (signed in), or null for
// the database owner (which skips the access rules, for setting up), and
// gives its rows.
async function as(who, sql, params = []) {
  const results = [await client.query(asText(who, sql, params))].flat();
  return results[results.length - 2].rows;
}

// The same, for a statement that should fail. Gives the error message, or
// null if it worked. A savepoint keeps the transaction usable afterwards,
// and rolling back to it also undoes the switch to the person.
async function fails(who, sql, params = []) {
  try {
    await client.query(`savepoint attempt; ${asText(who, sql, params)} release savepoint attempt;`);
    return null;
  } catch (error) {
    await client.query("rollback to savepoint attempt; reset role;");
    return error.message;
  }
}

const TABLES = ["groups", "people", "sessions", "attendance", "answers", "ticks", "anonymous_answers", "learning_answers"];

await client.connect();
try {
  await client.query("begin");

  // Made-up leaders A, B, C, D and E. Added before the lockdown, which locks
  // the tables until the end.
  const [A, B, C, D, E] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await as(null, `insert into auth.users (id, email, aud, role) select id, 'check-access-' || id || '@example.invalid', 'authenticated', 'authenticated' from unnest(array[$1, $2, $3, $4, $5]::uuid[]) as id`,
    [A, B, C, D, E]);

  const open = (await client.query("select count(*)::int as n from pg_policies where schemaname = 'public' and policyname = 'Open for now'")).rows[0].n;
  if (open > 0) {
    const file = readdirSync(new URL("supabase/migrations/", root)).find((name) => name.endsWith("_leader_sign_in_lockdown.sql"));
    const error = await fails(null, readFileSync(new URL(`supabase/migrations/${file}`, root), "utf8"));
    check(`lockdown migration applies (inside this transaction only): ${file}`, error === null, error);
    if (error) throw new Error("Can't check the access rules without the lockdown.");
  } else {
    console.log("(the lockdown migration is already applied)");
  }
  // The fixes from the next-steps audit, the same way: tried inside this
  // transaction first if they aren't pushed yet.
  const fixes = readdirSync(new URL("supabase/migrations/", root)).find((name) => name.endsWith("_audit_gap_fixes.sql"));
  const pushed = (await client.query("select count(*)::int as n from supabase_migrations.schema_migrations where version = $1", [fixes.split("_")[0]])).rows[0].n;
  if (pushed === 0) {
    const error = await fails(null, readFileSync(new URL(`supabase/migrations/${fixes}`, root), "utf8"));
    check(`audit fixes migration applies (inside this transaction only): ${fixes}`, error === null, error);
  } else {
    console.log("(the audit fixes migration is already applied)");
  }

  // A's groups, made under the new rules.
  const [group] = await as(A, "insert into public.groups (name, report_privacy) values ('Check access (rolled back)', 'leader_support') returning id, created_by");
  check("a signed-in leader can add a group and get it back", group?.created_by === A);
  const [owner] = await as(null, "select role from public.group_members where group_id = $1 and user_id = $2", [group.id, A]);
  check("whoever adds a group owns it", owner?.role === "owner");
  const kids = await as(A, "insert into public.people (group_id, name) values ($1, 'Ana'), ($1, 'Ben'), ($1, 'Cy') returning id, name", [group.id]);
  const [ana, ben, cy] = kids.map((kid) => kid.id);
  const [session] = await as(A, "insert into public.sessions (group_id, number, learning_question) values ($1, 1, 'What helped today?') returning id, checkin_token", [group.id]);
  await as(A, "insert into public.attendance (session_id, person_id) values ($1, $2), ($1, $3)", [session.id, ana, ben]);
  check("a leader can add kids, a session and who's here", kids.length === 3 && Boolean(session.checkin_token));
  // Session 2 doesn't ask who knew who, so its check-in only needs the kids who are here.
  const [session2] = await as(A, "insert into public.sessions (group_id, number, questions) values ($1, 2, array['worked_with', 'iis_circles']) returning id, checkin_token", [group.id]);
  await as(A, "insert into public.attendance (session_id, person_id) values ($1, $2)", [session2.id, ana]);
  const [survey] = await as(A, "insert into public.groups (name, check_in_mode) values ('Check access survey', 'names_survey') returning id");
  const [{ id: surveyKid }] = await as(A, "insert into public.people (group_id, name) values ($1, 'Cy') returning id", [survey.id]);
  const [surveySession] = await as(A, "insert into public.sessions (group_id, number) values ($1, 1) returning id, checkin_token", [survey.id]);
  const [anonGroup] = await as(A, "insert into public.groups (name, check_in_mode, report_privacy) values ('Check access no names', 'anonymous_survey', 'group_only') returning id");
  const [anonSession] = await as(A, "insert into public.sessions (group_id, number) values ($1, 1) returning id, checkin_token", [anonGroup.id]);

  // Not signed in: no tables at all.
  for (const table of TABLES) {
    const error = await fails("anon", `select 1 from public.${table} limit 1`);
    check(`not signed in: can't read ${table}`, /permission denied/.test(error ?? ""), error ?? "read worked");
  }
  const anonWrite = await fails("anon", "insert into public.groups (name) values ('Sneaky')");
  check("not signed in: can't add a group", /permission denied/.test(anonWrite ?? ""), anonWrite ?? "insert worked");
  for (const fn of ["group_members", "group_invites"]) {
    const error = await fails("anon", `select 1 from public.${fn} limit 1`);
    check(`not signed in: can't read ${fn}`, /permission denied/.test(error ?? ""), error ?? "read worked");
  }

  // Leader B sees and changes nothing of A's.
  const seen = await as(B, "select (select count(*) from public.groups where id = $1)::int as groups, (select count(*) from public.people where group_id = $1)::int as kids, (select count(*) from public.sessions where group_id = $1)::int as sessions", [group.id]);
  check("leader B can't see A's group, kids or sessions", seen[0].groups === 0 && seen[0].kids === 0 && seen[0].sessions === 0, JSON.stringify(seen[0]));
  const changed = await as(B, "with x as (update public.groups set name = 'Taken' where id = $1 returning 1) select count(*)::int as n from x", [group.id]);
  const deleted = await as(B, "with x as (delete from public.people where group_id = $1 returning 1) select count(*)::int as n from x", [group.id]);
  check("leader B can't change or delete A's rows", changed[0].n === 0 && deleted[0].n === 0);
  const addKid = await fails(B, "insert into public.people (group_id, name) values ($1, 'Sneaky')", [group.id]);
  check("leader B can't add a kid to A's group", /row-level security/.test(addKid ?? ""), addKid ?? "insert worked");
  const joinSelf = await fails(B, "insert into public.group_members (group_id, user_id, role) values ($1, $2, 'leader')", [group.id, B]);
  check("leader B can't add themselves as a leader", /permission denied/.test(joinSelf ?? ""), joinSelf ?? "insert worked");
  const claim = await fails(B, "insert into public.groups (name, created_by) values ('Not mine', $1)", [A]);
  check("leader B can't make a group in A's name", /row-level security/.test(claim ?? ""), claim ?? "insert worked");
  const peek = await as(B, "select count(*)::int as n from public.answers");
  const allAnswers = await as(null, "select count(*)::int as n from public.answers");
  check("leader B sees none of the existing check-ins", peek[0].n === 0 && allAnswers[0].n > 0, `${peek[0].n} of ${allAnswers[0].n}`);
  const mine = await as(A, "select (select count(*) from public.groups where id = $1)::int as groups, (select count(*) from public.people where group_id = $1)::int as kids", [group.id]);
  check("leader A sees their own group and kids", mine[0].groups === 1 && mine[0].kids === 3, JSON.stringify(mine[0]));
  await as(A, "update public.groups set created_by = $2 where id = $1", [group.id, B]);
  const [creator] = await as(null, "select created_by from public.groups where id = $1", [group.id]);
  check("a group's creator can't be changed to someone else", creator.created_by === A, creator.created_by);
  const [{ id: eGroup }] = await as(E, "insert into public.groups (name) values ('Check access E') returning id");
  await as(null, "delete from auth.users where id = $1", [E]);
  const [eRow] = await as(null, "select created_by from public.groups where id = $1", [eGroup]);
  check("deleting a creator's account clears created_by", eRow.created_by === null, eRow.created_by);
  await as(null, "delete from public.groups where id = $1", [eGroup]);

  // Invites: only the owner makes them; each works once, for 14 days.
  const notOwner = await fails(B, "select public.create_group_invite($1)", [group.id]);
  check("leader B can't make an invite for A's group", /owner/.test(notOwner ?? ""), notOwner ?? "worked");
  const [{ create_group_invite: token }] = await as(A, "select public.create_group_invite($1)", [group.id]);
  const anonAccept = await fails("anon", "select public.accept_group_invite($1)", [token]);
  check("an invite can't be accepted without signing in", anonAccept !== null, "worked");
  const [{ accept_group_invite: joined }] = await as(B, "select public.accept_group_invite($1)", [token]);
  const nowSeen = await as(B, "select count(*)::int as n from public.people where group_id = $1", [group.id]);
  check("leader B joins with the invite and then sees the kids", joined === group.id && nowSeen[0].n === 3);
  const again = await fails(C, "select public.accept_group_invite($1)", [token]);
  check("the invite works only once", /already been used/.test(again ?? ""), again ?? "worked");
  const [{ create_group_invite: token2 }] = await as(A, "select public.create_group_invite($1)", [group.id]);
  await as(D, "select public.accept_group_invite($1)", [token2]);
  await as(null, "delete from auth.users where id = $1", [D]);
  const reused = await fails(C, "select public.accept_group_invite($1)", [token2]);
  check("an invite stays used after its leader's account is deleted", /already been used/.test(reused ?? ""), reused ?? "worked");
  const [{ token: old }] = await as(null, "insert into public.group_invites (group_id, created_by, expires_at) values ($1, $2, now() - interval '1 day') returning token", [group.id, A]);
  const expired = await fails(C, "select public.accept_group_invite($1)", [old]);
  check("an expired invite doesn't work", /expired/.test(expired ?? ""), expired ?? "worked");
  const leaders = await as(B, "select email, role from public.list_group_leaders($1)", [group.id]);
  check("leaders of the group can see who leads it", leaders.length === 2 && leaders[0].role === "owner");
  const notListed = await as(C, "select count(*)::int as n from public.list_group_leaders($1)", [group.id]);
  check("others can't see who leads it", notListed[0].n === 0);
  const leaderDelete = await as(B, "with x as (delete from public.groups where id = $1 returning 1) select count(*)::int as n from x", [group.id]);
  check("a co-leader can't delete the group", leaderDelete[0].n === 0);
  const removeOwner = await fails(B, "select public.remove_group_leader($1, $2)", [group.id, A]);
  check("a co-leader can't remove leaders", /owner/.test(removeOwner ?? ""), removeOwner ?? "worked");
  const ownerOut = await fails(A, "select public.remove_group_leader($1, $2)", [group.id, A]);
  check("the owner can't be removed", ownerOut !== null, "worked");

  // Kids check in with the session's token, without signing in.
  const [{ check_in_context: context }] = await as("anon", "select public.check_in_context($1)", [session.checkin_token]);
  const personKeys = [...new Set(context.people.flatMap(Object.keys))].sort().join(",");
  check("the check-in gets the group, questions and names, and nothing else",
    context.group.name === "Check access (rolled back)" && context.session.learning_question === "What helped today?"
      && context.people.length === 3 && personKeys === "checked_in,checked_in_before,id,knew_before_asked,name,present"
      && Object.keys(context).sort().join(",") === "group,people,session", JSON.stringify(context).slice(0, 200));
  const [{ check_in_context: context2 }] = await as("anon", "select public.check_in_context($1)", [session2.checkin_token]);
  check("without the who-knew-who question, only kids who are here are listed", context2.people.map((p) => p.name).join() === "Ana", JSON.stringify(context2.people.map((p) => p.name)));
  const [{ check_in_context: none }] = await as("anon", "select public.check_in_context($1)", [randomUUID()]);
  check("a wrong token finds nothing", none === null);
  const save = (who, tokenValue, person, answer, ticks = []) => fails(who, "select public.save_check_in_by_token($1, $2, $3, $4, $5)",
    [tokenValue, person, JSON.stringify(answer), JSON.stringify(ticks), "Taking turns"]);
  const first = await save("anon", session.checkin_token, ana, { q4: 5, worked_with_status: "named", talked_to_status: "none", knew_before_status: "named" },
    [{ to_person: ben, worked_with: true, knew_before: true }]);
  check("a kid checks in with the token", first === null, first);
  const wrongToken = await save("anon", randomUUID(), ana, { q4: 5 });
  check("a wrong token can't save", /Ask your leader/.test(wrongToken ?? ""), wrongToken ?? "saved");
  const otherKid = await save("anon", session.checkin_token, surveyKid, { q4: 5 });
  check("a token only saves kids of its own group", /not in this group/.test(otherKid ?? ""), otherKid ?? "saved");
  const mismatch = await save("anon", session.checkin_token, ben, { worked_with_status: "none" }, [{ to_person: ana, worked_with: true }]);
  check("\"nobody\" can't come with names picked", /does not match/.test(mismatch ?? ""), mismatch ?? "saved");
  const skipped = await save("anon", session.checkin_token, ben, { q4: null, worked_with_status: "skipped", talked_to_status: "none", knew_before_status: "skipped" });
  const [benRow] = await as(A, "select q4, worked_with_status, talked_to_status from public.answers where session_id = $1 and person_id = $2", [session.id, ben]);
  check("skipped stays skipped and blank, apart from \"nobody\"", skipped === null && benRow.q4 === null && benRow.worked_with_status === "skipped" && benRow.talked_to_status === "none", JSON.stringify(benRow));
  const again2 = await save("anon", session.checkin_token, ana, { q4: 6, worked_with_status: "none", talked_to_status: "none" });
  const [anaRow] = await as(A, "select a.q4, a.knew_before_status, (select count(*)::int from public.ticks t where t.session_id = a.session_id and t.from_person = a.person_id and t.knew_before) as knew from public.answers a where a.session_id = $1 and a.person_id = $2", [session.id, ana]);
  check("checking in again keeps who the kid knew before", again2 === null && anaRow.q4 === 6 && anaRow.knew_before_status === "named" && anaRow.knew === 1, JSON.stringify(anaRow));
  const [{ check_in_context: after }] = await as("anon", "select public.check_in_context($1)", [session.checkin_token]);
  const here = after.people.filter((p) => p.present);
  check("the check-in shows who has checked in", here.length === 2 && here.every((p) => p.checked_in && p.checked_in_before)
    && after.people.some((p) => !p.present && !p.checked_in), JSON.stringify(after.people));
  // "Knew before" is asked until a kid has answered or skipped it, at their
  // first check-in in a session that asks it. Cy first checks in to session
  // 2, which doesn't ask it.
  await as(A, "insert into public.attendance (session_id, person_id) values ($1, $2)", [session2.id, cy]);
  const cyFirst = await save("anon", session2.checkin_token, cy, { worked_with_status: "none" });
  const [session3] = await as(A, "insert into public.sessions (group_id, number, questions, check_in_timing) values ($1, 3, array['worked_with', 'knew_before'], 'later_same_day') returning id, checkin_token", [group.id]);
  const [{ check_in_context: context3 }] = await as("anon", "select public.check_in_context($1)", [session3.checkin_token]);
  const knewAsked = Object.fromEntries(context3.people.map((p) => [p.name, p.knew_before_asked]));
  check("\"knew before\" is asked until a kid answers or skips it, in a session that asks it",
    cyFirst === null && knewAsked.Ana === true && knewAsked.Ben === true && knewAsked.Cy === false, `${cyFirst} ${JSON.stringify(knewAsked)}`);
  const olderTiming = await fails(A, "update public.sessions set check_in_timing = 'later_day' where id = $1", [session3.id]);
  const otherTiming = await fails(A, "update public.sessions set check_in_timing = 'next_week' where id = $1", [session3.id]);
  check("check-in timing: later the same day saves, older sessions' value still saves, nothing else does",
    Boolean(session3) && olderTiming === null && /check_in_timing/.test(otherTiming ?? ""), `${olderTiming} / ${otherTiming}`);
  const [{ report_privacy: privacy }] = await as(A, "insert into public.groups (name) values ('Check access default') returning report_privacy");
  check("a group added without choosing is group-only", privacy === "group_only", privacy);
  const locked = await fails(A, "update public.sessions set learning_question = 'Something else?' where id = $1", [session.id]);
  check("the learning question is locked once kids have checked in", /can't change now/.test(locked ?? ""), locked ?? "changed");
  const sameWording = await fails(A, "update public.sessions set learning_question = 'What helped today?' where id = $1", [session.id]);
  check("saving the same learning question again is fine", sameWording === null, sameWording);
  const surveyWho = await save("anon", surveySession.checkin_token, surveyKid, { q4: 4, worked_with_status: "none" });
  check("a survey-only group can't save who-answers", /does not ask/.test(surveyWho ?? ""), surveyWho ?? "saved");
  const surveyOk = await save("anon", surveySession.checkin_token, surveyKid, { q4: 4 });
  check("a survey-only group saves its survey", surveyOk === null, surveyOk);
  const [{ check_in_context: anonContext }] = await as("anon", "select public.check_in_context($1)", [anonSession.checkin_token]);
  check("a group without names gets no names", anonContext.people.length === 0 && anonContext.group.check_in_mode === "anonymous_survey");
  const anonSave = await fails("anon", "select public.save_anonymous_check_in_by_token($1, $2, $3, null)", [anonSession.checkin_token, randomUUID(), JSON.stringify({ q4: 3 })]);
  const named = await save("anon", anonSession.checkin_token, ana, { q4: 3 });
  check("a group without names saves anonymous check-ins only", anonSave === null && /without names/.test(named ?? ""), `${anonSave} / ${named}`);
  const oldSave = await fails("anon", "select public.save_check_in($1, $2, '{}'::jsonb)", [session.id, ana]);
  check("not signed in: the old save function is closed", /permission denied/.test(oldSave ?? ""), oldSave ?? "saved");
  const leaderSave = await fails(A, "select public.save_check_in($1, $2, $3::jsonb)", [session.id, ben, JSON.stringify({ q4: 2, worked_with_status: "skipped", talked_to_status: "skipped" })]);
  check("a signed-in leader can still use the old save function", leaderSave === null, leaderSave);
  const strangerSave = await fails(C, "select public.save_check_in($1, $2, '{}'::jsonb)", [session.id, ana]);
  check("but not for a group they don't lead", /does not exist/.test(strangerSave ?? ""), strangerSave ?? "saved");

  // The owner removes B, who then loses access, and the check-in links change.
  await as(A, "select public.remove_group_leader($1, $2)", [group.id, B]);
  const gone = await as(B, "select count(*)::int as n from public.groups where id = $1", [group.id]);
  check("a removed leader can't see the group any more", gone[0].n === 0);
  const [{ check_in_context: stale }] = await as("anon", "select public.check_in_context($1)", [session.checkin_token]);
  const staleSave = await save("anon", session.checkin_token, ana, { q4: 1 });
  check("a removed leader's copy of a check-in link stops working", stale === null && /Ask your leader/.test(staleSave ?? ""), `${JSON.stringify(stale)?.slice(0, 80)} / ${staleSave}`);
  const ownerDelete = await as(A, "with x as (delete from public.groups where id = $1 returning 1) select count(*)::int as n from x", [group.id]);
  check("the owner can delete the group", ownerDelete[0].n === 1);

  const orphans = await as(null, "select count(*)::int as n from public.groups g where not exists (select 1 from public.group_members m where m.group_id = g.id and m.role = 'owner')");
  check("every existing group has an owner", orphans[0].n === 0, `${orphans[0].n} without one`);
} catch (error) {
  check("finished the checks", false, error.message);
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
  console.log("Rolled back: nothing was kept.");
  console.log(problems === 0 ? "ALL OK" : `${problems} PROBLEM(S)`);
  process.exitCode = problems === 0 ? 0 : 1;
}
