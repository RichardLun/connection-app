# Database setup

Richard looks after this folder. Subin doesn't need to touch it.

- The project is `connection-app` in the Throughline organization: https://supabase.com/dashboard/project/ngstaicldvasddmdypdp
- The tables are defined in `migrations/`. To change them, add a new migration and push it:

  ```
  npx supabase@2.119.0 migration new describe_the_change
  npx supabase@2.119.0 db push
  ```

- `db push` asks for the database password. It's in `.env.local` at the root of the repo, which is never committed.
- Access rules are below. The open "Open for now" policies from the first migrations are gone since the lockdown migration.
- Migrations so far:
  - `20261008101110_initial_schema.sql`: the six tables.
  - `20261120100629_next_steps_for_trials.sql`: group type, check-in mode and report privacy on groups; activity goal, learning question, question list, check-in timing, headcount and staff notes on sessions; new answer columns (identification, felt included, new partner, easier next time, named/none/skipped for each who-question, answered_at); `anonymous_answers` and `learning_answers`; the `save_check_in` and `save_anonymous_check_in` functions.
  - `20261123130356_next_steps_check_in_fixes.sql`: anonymous groups must be group-only, and `save_check_in` checks the who-answers match the names picked.
  - `20261123143233_keep_live_site_groups_named.sql` and `20261123143422_lock_learning_question.sql`: the report privacy default for the old screens, and the learning question can't change once kids have checked in.
  - `20261129135017_leader_sign_in_additions.sql` (leader sign-in, part 1): `group_members` and `group_invites`, `groups.created_by`, each session's `checkin_token`, the member policies (next to the open ones), and the functions below. Only adds things, so it went in while the old screens were still live.
  - `20261129152952_leader_sign_in_fixes.sql`: fixes from review, still additive: a used invite stays used if its leader's account is deleted, `created_by` can be cleared but not changed, removing a leader changes the group's check-in links, and the check-in only lists kids who aren't here when the session asks who knew who.
  - `20261129153150_leader_sign_in_lockdown.sql` (part 2): removes the open policies and all table access for anyone not signed in. It only went in together with the sign-in screens, because the old screens read the tables without signing in.
  - `20261129161011_audit_gap_fixes.sql`: fixes from the next-steps audit, all additive: check-in timing can be `later_same_day` (new sessions can't choose `later_day` any more, which stays for older sessions), and `check_in_context` says whether each kid has already been asked "knew before" (`knew_before_asked`), so it's asked at their first check-in in a session that asks it.
- Migrations normally only add things (new columns have defaults or are empty, nothing is dropped or renamed), so the live site keeps working while a branch is tested against the same database. The lockdown is the one exception, which is why it's a separate migration.
- Check-ins are saved by calling `save_check_in_by_token` (or `save_anonymous_check_in_by_token`) with `supabase.rpc()`. Each runs as one transaction, so a check-in is saved completely or not at all. They find the session from its check-in token and then run `save_check_in` (or `save_anonymous_check_in`), with all of their checks. Those two still work for a signed-in leader of the group, with the leader's own rights.

## Who can see what

- **Leaders sign in** with Supabase Auth (email and password; Google once it's switched on, below). Settings: new accounts don't need to confirm their email, passwords have at least 8 characters, the site URL is https://connection-app-alpha.vercel.app, and the allowed redirect addresses are the live site, the Vercel previews (`https://connection-app-*-richard-luns-projects.vercel.app/**`) and `http://localhost:3000`, `http://localhost:5173` and `http://127.0.0.1:3000`. They were set through the Management API (`PATCH /v1/projects/ngstaicldvasddmdypdp/config/auth`); `config.toml` here is only for a local Supabase and isn't pushed.
- **A leader only reaches their own groups.** Access comes from `group_members` (`owner` or `leader`), never from an email address, because emails aren't checked at sign-up. Whoever makes a group becomes its owner (a trigger on `groups`). Members can read and change everything in their groups: `groups`, `people`, `sessions`, `attendance`, `answers`, `ticks`, `anonymous_answers` and `learning_answers`, through `is_group_member()` and `is_session_member()`. Only the owner can delete a group.
- **Sharing a group.** The owner makes an invite link with `create_group_invite(group)` (single use, 14 days), and the co-leader opens it signed in, which calls `accept_group_invite(token)`. The owner can remove leaders with `remove_group_leader(group, user)`, which also changes the group's check-in links (a removed leader may have kept them); nobody can remove the owner. `list_group_leaders(group)` gives a group's leaders with their emails, to its members only.
- **Kids don't sign in.** Each session has an unguessable `checkin_token`, and the QR code links to `ui/checkin.html?t=TOKEN`. `check_in_context(token)` gives only what the check-in screen needs (the group's name and check-in mode, the session's questions, and the names to tap), and the two `..._by_token` functions save. Those three are the only things open to people who aren't signed in.
- **Keys.** The publishable key in `lib/config.js` is meant for browsers; what it can reach is decided by the rules above. The secret (service role) key skips every rule: never put it in the repo or in browser code.
- **A new table** needs row level security turned on and member policies like the ones in the part 1 migration, or nobody can use it.

## Checking the access rules

`tools/check-access.mjs` tries the rules on the real database inside one transaction and always rolls it back, so nothing is kept. It makes up leaders and groups, and checks that people who aren't signed in can't read any table, that one leader can't see another's group, that invites work once, that token check-ins work (and a wrong token doesn't), and that the learning-question lock and skipped-versus-"nobody" still hold. If the lockdown migration isn't applied yet, it applies it inside the transaction first, so you can see what it will do before pushing it.

```
npm install --no-save pg@8
node tools/check-access.mjs
```

It reads the database password from `.env.local` (or `SUPABASE_DB_PASSWORD`). While it runs (a minute at most), the lockdown's changes hold locks on the tables, so the app waits for it; run it when nobody is in the middle of a check-in.

## "Continue with Google"

Switched on since 29 November 2026. The sign-in screen only shows the Google button while Google is on (it asks `/auth/v1/settings`).

- Google Cloud project `connected-516214`, OAuth app "Connected" (published), web client "Connected web": authorized JavaScript origin https://connection-app-alpha.vercel.app, authorized redirect URI `https://ngstaicldvasddmdypdp.supabase.co/auth/v1/callback`. The consent screen links to `ui/privacy.html`.
- In Supabase (Authentication, then Sign In / Providers, then Google, or `PATCH /v1/projects/ngstaicldvasddmdypdp/config/auth` with `external_google_enabled`, `external_google_client_id` and `external_google_secret`): on, with that client's ID and secret, and "skip nonce check" off. The secret is never in the repo.
- Google always comes back through Supabase's callback, and Supabase then sends the leader to the address the app asked for, if it's in the redirect list above (otherwise to the site URL, where the home page passes the sign-in on to the sign-in screen). The sign-in screen picks the session up and opens the screen the leader was going to.
- `config.toml` lists Google as on, with `env()` for the client ID and secret, so a `supabase config push` (which we don't normally use) wouldn't switch it off.

## Leader accounts

Richard owns every group made before sign-in. Subin and the QA account (used by the automated browser checks) lead the test groups. Passwords are never in the repo: change one with "Forgot your password?" on the sign-in screen, or in Supabase under Authentication, then Users. Password reset emails come from Supabase's built-in email service, which only sends a few an hour and may only send to members of the Supabase team; set up custom SMTP (Authentication, then Emails) before real leaders rely on it.
