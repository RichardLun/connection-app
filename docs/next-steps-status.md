# Next steps: where each item stands

Checked on 29 November 2026 against Irene's "Next Steps for Tool" doc. For
every "Richard:" item, and the "Before any Connected trial" line in step 8,
we looked at the code, the screens, the tests and the docs on `main`, which
is what the live site runs (its files match `main`). For Subin's items, the
table says which ones need GFM and which she can do now.

**Status:** **Done**, **Partly** (done, with a gap listed below), **Not
built on purpose** (Irene's doc says to wait), or **Waits on GFM**
(Subin's conversations with GFM or another partner).

How it was checked: `npm test` (96 tests pass), the public-data check
(`tools/public-data/`, every number matches NetworkX), and reading the code
behind each screen. The step 6 and 7 write-ups were also redone:
`docs/reference-comparison.md` and `docs/public-data-notes.md`.

## In short

- **Every "Richard:" item is built.** Five rows below are only partly done,
  because of the gaps listed under "Gaps found in this check" or the missing
  survey draft.
- **Before any trial with real kids**, the database has to be locked down:
  every table can still be read and changed by anyone with the app's public
  key (`docs/trials.md`, section 8). Leader sign-in is being built in a
  separate change. Until then, "group-only" is a promise about what the
  screens show, not about who can read the data.
- **Two of Subin's items don't need GFM** and have drafts ready for her:
  the question labels (step 1) and the notes on the public data (step 7).
  The survey draft's exact wording (step 4) also doesn't need GFM: whoever
  has the draft can paste it in.

## Step 1. Keep three kinds of questions separate

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: label each question and result with **what it asks** | Done | Every question's wording, kind, answer options, scoring and source are in `core/questions.js`. Report: "What was asked" lists each question's wording with its kind, and each result shows the wording, a short label, and whether it's research-tested (`ui/report.js`). Results screen: kind tags on the interaction and belonging sections, and each rating's label and scale (`ui/results.js`). Compare: kind tag, label and scale for each rating. CSV: kind, question id and wording on every question row (`reportCsv` in `core/exports.js`) |
| ... **which group or activity** it refers to | Partly (gap 6) | Group name, session or activity number, date and activity type at the top of the results, report and compare screens; the Gephi file's description has the group, session and date. The CSV has them only in its first rows, not on every row |
| ... and **when it was answered** | Partly (gap 7) | Results and report show when the first and last check-ins came in ("Answered 3 Nov, 4:05 pm to 4:20 pm") and the check-in timing (right after the activity, end of session or later). The CSV has `first_check_in_at`, `last_check_in_at` and `check_in_timing`. Compare shows each session's date and warns when timing differs, but not the check-in times |
| No combined "connection score" | Done | Each rating has its own average and scale (`core/numbers.js`, `core/report.js`); compare says each question is "never added up into one score"; the AI overview is told never to combine measures (`api/overview.js`) |
| Subin: mark the current questions as interaction, belonging or learning, and flag unclear ones | Draft ready, doesn't need GFM | `docs/question-labels.md` labels all 12 questions and flags "knew before", "stayed the whole session" and "first time" as purpose unclear. Subin to review and agree |

## Step 2. Agree on a few questions for GFM's survey

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: let future partners use Connected for a **single activity** | Done | "A single activity" when adding a group (`GROUP_TYPES` in `core/settings.js`): one activity and one report, with no repeat sessions or compare screen (`ui/group.js`). It starts with the three possible GFM questions |
| Leave **skipped answers blank**, not "no" or "none" | Done | At check-in, moving on without picking is saved as "skipped" for the who-questions and left blank for everything else (`ui/checkin.js`). Skipped ratings stay out of averages (`core/numbers.js`). The report counts answered and skipped for every question (`core/report.js`). A kid with no links is "unknown", not "no reported connections", unless they answered the who-questions (`core/network.js`). Tested in `tests/next-steps.test.js` |
| The three possible questions | Done; answer options to agree | In `core/questions.js`: "felt included" (1 to 5, a placeholder scale), "worked with someone new" (with "There wasn't an opportunity to") and "easier next time" (pick all that fit). `docs/survey-comparison.md` rows 10 to 12 |
| Subin: what GFM offered; activity, ages and timing; the questions; sharing a summary; next check-in | Waits on GFM | |

## Step 3. A clear learning question

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: optional **activity-goal** field | Done | "Activity goal" on the session screen (`ui/session.js`), shown on the report and in the CSV (`activity_goal`) |
| A **separate place for learning answers** | Done | An optional learning question per session, shown at check-in only when there is one, and locked once anyone has checked in. Answers go in their own table and their own "Learning" section of the report, under the wording kids were given (`core/report.js`, `core/responses.js`) |
| No full Bloom's taxonomy dashboard | Not built on purpose | `docs/trials.md`, section 7 |
| Subin: ask GFM what students should learn, and write one question | Waits on GFM | Once agreed, the question is typed into the session's learning question box |

## Step 4. Check our existing measures

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: **compare the live tool with our survey draft** and flag differences | Partly: done as far as possible without the draft | `docs/survey-comparison.md` lists 15 differences, from what Irene's doc says about the draft. The draft itself isn't in the repository, so rows 1 to 4, 8 and 9 are marked **Check**: they need the draft's exact wording for teen Q4, teen Q5 and younger-child Q3. Pasting those in doesn't need GFM |
| Once agreed, use **that exact wording, answer options, scoring and timing** | The way to do it is built; waits on the agreed list | The wording, options and scoring live only in `core/questions.js`. Each session saves which questions it asked, and a changed question gets a new id, so old answers keep the wording they were given (`docs/question-labels.md`). Timing is saved for every session and starts as the last session's; compare warns when questions or timing differ. Identification is asked from 1 to 7, as in the draft; the old 1-to-5 belonging question is retired and never mixed with it. Not built yet: the younger-child circles question, which needs the draft's wording |
| Alternative: the Anderson-Butcher and Conroy Belonging Scale | Not built on purpose | Only if it fits a partner better (`docs/trials.md`, section 7) |
| Subin: review the survey questions with GFM | Waits on GFM | |

## Step 5. Reports that help staff decide what to do next

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: a **simple report for the group as a whole** | Done | "Group report" for each session or activity (`ui/report.js`, `core/report.js`): the activity, date and goal; what was asked, with each question's kind; attended, checked in and didn't check in; answered and skipped for every question; a section for each kind that was asked; staff notes for "What will we try next?" and, later, "How did it go?"; a print button |
| **Report only what was collected** | Done | Kinds that weren't asked get no section. Without the who-questions, the report says belonging answers alone can't show who is connected to whom. Tested ("a survey without names reports only what was collected") |
| An **export staff can use** | Partly (gap 6) | "Download CSV": group-level numbers only, no names or ids, safe to open in a spreadsheet. A Gephi file for the network. See gap 6 for what the CSV leaves out |
| Subin: ask GFM what staff learned and might change | Waits on GFM | |

## Step 6. Compare existing tools

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: compare **question design** with Network Canvas | Done (rewritten 29 November) | `docs/reference-comparison.md`, "Question design": from Network Canvas's own documentation, side by side with Connected's check-in, plus five design questions for Richard (two are gaps 1 and 2 below) |
| Compare **calculations** with NetworkX | Done | Number of kids, links, density, each kid's links, centralization and average links all match, for three made-up groups and four public networks (`tools/public-data/`, re-run 29 November) |
| Compare **diagrams** with Gephi | Done | The made-up "Fake site" group, checked in Gephi Lite on 24 November: same kids, links, degrees and empty dots; pictures in `docs/images/` |
| **Fix differences caused by errors** | Done | No calculation errors. One labelling error, fixed on 29 November: the public-data tool's four SocioPatterns Gephi files all said "Worked with". Each now names its own relationship |
| Keep **different types of connection clearly labelled** | Done | Every network number says "Worked with or talked to (either kid said so)". Each Gephi file holds one kind of connection, named in the file and on every link |

## Step 7. Test with public data

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: first test **a small made-up group where you know the correct result** | Done | `tests/fixtures/known-answer.js`, worked out by hand in its comments, checked by `npm test` and by NetworkX |
| Then **public data, compared with NetworkX and Gephi** | Done | SocioPatterns high school 2013: every number matches NetworkX, and the Gephi Lite counts match too |
| **One type at a time, labelled** | Done | Friendship, diaries, Facebook and sensors are four separate networks, each with its own label in the results table and its own Gephi file |
| **Keep the full participant list** | Done | All 329 students in the data are kept, with or without links. In the app, every kid marked as here is in the network |
| **Skipped or absent isn't "none"** | Done | In the app: Nobody and Skip are different answers; "no reported connections" and "unknown" are counted apart. In the public data, students whose answer isn't in the file are unknown (195 for friendship, 209 for diaries, 173 for Facebook, 2 for the sensors); no student can be shown to have answered "none" |
| Subin: read how the data was collected; a research question | Draft ready, doesn't need GFM | `docs/public-data-notes.md`, with five possible research questions |

## Step 8. What each partner can collect and share

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: a **report based only on survey answers** for a partner that can't collect names or ask who interacted with whom | Done | Check-in modes "Names, survey questions only" and "No names, survey questions only" (`CHECK_IN_MODES` in `core/settings.js`). A group without names types in how many attended. The report then has no network sections |
| **Build a data import only after the partner agrees** | Not built on purpose | `docs/trials.md`, section 7 |
| **Belonging answers alone can't tell us who is connected to whom** | Done | Said on the results and report screens and in the CSV for groups without the who-questions |
| **Before any trial, fix the conflict** between promising group-only reports and identifying kids who need support | Partly: done in the app, database still open | Each group has an explicit report-privacy setting (`core/settings.js`). New groups are group-only unless the leader picks leader support. Group-only groups show no names or flags on results, compare, the report or the AI overview. A group can only switch to leader support before anyone has checked in. Exports never have names or ids. Still to do: lock down the database (see "In short"), and gaps 3 and 4 |
| Subin: ask GFM what its survey and permissions allow, and what can be shared or published | Waits on GFM | |

## Step 9. Single activities and regular groups

| Item | Status | Evidence, and where to see it |
|---|---|---|
| Richard: support **single activities and groups that meet regularly** | Done | The group type, chosen when adding a group |
| For repeated surveys, **keep questions and timing comparable** | Done | A new session starts with the last session's questions and timing; compare warns when either differs |
| **Show who attended and how many answered**; a different group of respondents can change the average | Done | Compare: "Who came and who answered" for both sessions and how many answered both times; each average for everyone and for kids who answered both times; a warning that a different set of kids can change the average. Anonymous groups get a warning that kids can't be paired |
| Subin: keep looking for a partner that meets regularly | Waits on a partner | |

## Gaps found in this check

Nothing in the app was changed; Richard to decide. Most important first.

1. **"Today" questions can be asked on another day.** "Who did you work
   with today?", "Who did you talk to today?", "During today's activity, I
   felt included" and "Was today your first time" all say "today", but a
   session can check in "Later (the same day or another day)". *Suggested
   fix:* don't offer "another day" for sessions that ask a "today" question,
   or add new questions worded "during the activity" (new ids, as the
   question rules require).
2. **"Knew before" can be missed, and some answers are left out of its
   Gephi file.** It's asked only at a kid's first check-in in the group,
   even if that check-in didn't include it, so kids who checked in before a
   leader added it are never asked. Kids can name group members who are away
   that day, but the network only keeps kids marked as here, so those links
   aren't in the "knew before" Gephi file. Not used in any number yet.
   *Suggested fix:* ask it at the first check-in that includes it, and build
   the "knew before" network across all sessions with every group member.
3. **Two sentences promise more than the Gephi file keeps.** The results
   screen says "Who to check on" is "never in exports", and the report's
   export box says "no names, no ids and no individual answers". The Gephi
   file has no names or ids, but it does have every link between numbered
   kids, and for leader-support groups each kid's status (connected, no
   reported connections, unknown). `docs/trials.md` describes this
   correctly. *Suggested fix:* reword both sentences, or leave the status
   out of the Gephi file.
4. **The database still makes new groups leader support by default.** The
   new screens always choose group-only unless the leader picks otherwise,
   so this only matters for anything that adds a group another way. It was
   kept for the old group screen, which is no longer live. *Suggested fix:*
   switch the database default to group-only (a one-line migration).
5. **More anonymous check-ins than kids who attended isn't flagged.** If a
   leader types 10 attended and 12 check-ins come in, the report shows
   "Didn't check in: 0" with no warning. *Suggested fix:* say that some kids
   may have checked in twice, or that the attendance number is wrong.
6. **The CSV loses context when files are combined.** The group, session
   and date are only in the first rows, so rows pasted together from several
   CSVs can't be told apart. It also leaves out "didn't check in", the
   activity note and the learning answers' text (the last may be on
   purpose: they're individual answers). *Suggested fix:* add group, session
   and date columns to every row, and a `not_checked_in` row.
7. **Compare doesn't say when each session's check-ins happened**, only the
   dates and whether the timing setting differs. *Suggested fix:* show the
   same "Answered ... to ..." line as the results screen under each session.

Three more design questions from the Network Canvas comparison are in
`docs/reference-comparison.md`: names always in alphabetical order, no
maximum number of names together with "either kid said so", and the Gephi
file losing who named whom.

## Waiting on

- **GFM, through Subin:** whether anything beyond survey questions was
  offered; the activity, ages and survey timing; which questions to ask and
  their answer options; the activity's learning goal; what summaries or
  staff feedback GFM can share, and whether they can be used in a paper or
  presentation; the next check-in.
- **The survey draft's exact wording** (Irene or Subin): teen Q4, teen Q5
  and younger-child Q3, for `docs/survey-comparison.md`.
- **Subin's review** of `docs/question-labels.md` and
  `docs/public-data-notes.md`, and her choice of research question.
- **Richard:** the database lock-down (leader sign-in, in progress), and
  decisions on the gaps above.
- **A partner** that meets regularly and agrees to try Connected.
