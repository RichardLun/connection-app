# Connected compared with Network Canvas, NetworkX and Gephi

Valente suggested checking Connected against existing tools. This covers the
three references in Irene's next-steps doc: how
[Network Canvas](https://networkcanvas.com/) asks about relationships, whether
Connected's numbers match [NetworkX](https://networkx.org/), and how to load
Connected's networks into [Gephi](https://gephi.org/) to compare the pictures.

## Question design: Network Canvas

[Network Canvas](https://networkcanvas.com/) is free software for network
interviews. We read its documentation on 29 November 2026 and compared it
with Connected's check-in (`ui/checkin.js`) and question list
(`core/questions.js`). The survey draft isn't in this repository, so this
compares Network Canvas with the live tool only.

### How Network Canvas asks

- **Building blocks.** An interview is a series of screens ("stages"), each
  made from one [interface](https://documentation.networkcanvas.com/en/design-protocols/key-concepts/interfaces).
  A stage can hold several [prompts](https://documentation.networkcanvas.com/en/design-protocols/key-concepts/prompts),
  each a question shown to the participant.
- **Naming people.** "Name generators" create the people a participant knows.
  They can type names from memory ([quick add or forms](https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/name-generator-using-quick-add))
  or pick them from a list ([roster](https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/name-generator-roster)).
  A roster under 100 people shows everyone, in an order the researcher sets,
  and participants can re-sort it; a bigger roster needs a search first.
  Cards can show more than the name, to tell apart people with similar names.
- **Limits.** A stage can have a minimum and a maximum number of people.
  The participant sees "Minimum not reached" or "Maximum reached".
- **Several relationships.** A person picked from a roster becomes a node
  only once, so a later roster prompt doesn't list them again. Prompts can
  tag the people named with a true/false variable (for example
  `close_friend`), and on the typed name generators "side panels" bring back
  people named earlier so they can be named again for a new prompt.
- **Ties between other people.** The participant can draw lines between the
  people they named (Sociogram), answer yes or no for every pair
  ([Dyad Census](https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/dyad-census),
  one prompt per kind of tie, n(n-1)/2 pairs per prompt), rate each tie's
  strength (Tie-Strength Census) or sort people into categories (Ordinal and
  Categorical Bin).
- **Skip logic** shows or skips a whole stage depending on the answers so far
  ([shared options](https://documentation.networkcanvas.com/en/design-protocols/interface-documentation/shared)).
  It isn't about a participant skipping a question.
- **Whole-group studies.** Network Canvas is built around one person's own
  network (an "ego network"). For a whole class, its
  [roster guide](https://documentation.networkcanvas.com/en/design-protocols/tutorials/working-with-rosters#tips-for-rosters-in-sociocentric-studies)
  suggests an "identify yourself" stage (minimum and maximum of 1, tagged
  `is_ego`), then nominations from the roster. Everyone's nominations are
  combined into one network afterwards, outside Network Canvas.
- **Export** ([data export](https://documentation.networkcanvas.com/en/analyze-data/data-export)):
  one set of files per interview (or merged for all interviews), as CSV (one
  file for the participant, one per kind of person, one per kind of tie) or
  GraphML, with ids for every
  participant, person and tie. Unanswered optional questions are blank
  cells. Cells starting with `=`, `+`, `-` or `@` get an apostrophe, as in
  Connected.

### Side by side

| | Network Canvas | Connected | Verdict |
|---|---|---|---|
| Whose network | One participant's own network per interview; a whole group only by combining interviews afterwards | The whole group: every kid reports their own links to the others there, and Connected joins them at once | Different on purpose: Connected is about the group |
| Who is answering | "Identify yourself" stage from the roster | Tap your own name; survey-only groups skip names | Same idea |
| The list of names | Roster cards; the researcher sets the order and participants can re-sort; search for big rosters | Kids marked as here, in alphabetical order, in one list, no search. "Knew before" lists the whole group | Same idea. The fixed order is a risk (design question 3 below) |
| One question per relationship | A rostered person is listed once; later prompts tag or re-add them | Each who-question shows the full list again, so a kid can be tapped for "worked with" and "talked to" | Different on purpose: simpler for kids, like a paper roster with a column per question |
| Naming from memory | Possible (quick add, forms) | Not possible: only names on the list | Different on purpose: kids name others who were there |
| Naming nobody | The documentation describes no "nobody" answer: a prompt with no one named leaves no rows in the export, the same as moving on without answering. A minimum of 1 forces a name | A **Nobody** button. Moving on without a pick is saved as "skipped" and stays blank | Connected keeps the difference, which Network Canvas can't |
| Limits on names | Optional minimum and maximum per stage | No limit. Zero names needs Nobody or a skip | Different. The lack of a maximum is a risk (design question 4) |
| Ties between other kids | Sociogram, Dyad Census | Not asked: kids only report their own links | Different on purpose: less time, and kids don't report on each other |
| Strength of a tie | Tie-Strength Census, Ordinal Bin | Yes or no for each relationship | Different on purpose: kept short |
| A relationship from before | No special rule | "Knew before" is asked only at a kid's first check-in in the group | Connected's own rule; has gaps (design question 2) |
| How answers are stored | One kind of tie per prompt, each in its own file | One row for each kid a kid named (`ticks`), with three yes/no answers: worked with, talked to, knew before. Who named whom is kept | Same separation. Connected's numbers use "worked with or talked to", labelled as such |
| Export | Every answer, with ids, per interview | CSV of group-level numbers only (no names, ids or answers), and one undirected Gephi file per relationship with numbered kids | Different on purpose (privacy). Direction is lost in the Gephi file (design question 5) |

What Connected took from Network Canvas: one question per relationship,
each relationship stored and exported on its own and labelled, and an
explicit "identify yourself" step. What Connected does that Network Canvas
doesn't: an explicit **Nobody**, so "nobody" and "skipped" are never mixed
up (`docs/survey-comparison.md`, item 6).

### Design questions for Richard

None of these is a calculation error. Each could make the answers mean
something other than what the screens say. The first two were fixed on 30
November 2026 (gaps 1 and 2 in `docs/next-steps-status.md`); the other three
are still open.

1. **"Today" in the questions, but check-ins can be on another day.** The
   who-questions ask "Who did you work with today?" and "Who did you talk to
   today?", and "felt included" and "first time" also say "today". A session
   can be set to check in "Later (the same day or another day)"
   (`CHECK_IN_TIMINGS` in `core/settings.js`). A kid answering the next day
   would answer about the wrong day. *Fix:* don't offer "another day" when a
   session asks a "today" question, or add new question ids worded "during
   the activity" (the catalog rule: changed wording gets a new id).
   *Fixed:* new sessions offer "Later the same day" instead; sessions that
   already chose the old option keep it.
2. **"Knew before" can be missed or cut short.** It's asked only at a kid's
   first check-in in the group (`checkedInBefore` in `ui/checkin.js`), even if
   that check-in didn't include the question, so a group that adds it later
   never asks the kids who already checked in. Kids can also name group
   members who are away that day, but the network only keeps kids marked as
   here (`buildNetwork` in `core/network.js`), so those links are left out of
   the "knew before" Gephi file, and each session's file only has the kids
   who first checked in that session. It isn't used in any number yet.
   *Fix:* ask it at a kid's first check-in that includes the question; build
   the "knew before" network across all sessions, with every group member.
   *Fixed:* both, as suggested.
3. **Names are always in alphabetical order.** The same kids are at the top
   of every list, every session. On a long list, people tend to pick names
   near the top more often, so those kids could get more links just from
   their names. Network Canvas lets the researcher choose the order and lets
   participants re-sort. *Fix (pick one):* shuffle the list for each
   check-in; or keep alphabetical order for small groups and add a search
   box for large ones; or, after a trial, check whether a kid's place in the
   list predicts how often they were named.
4. **No maximum, and a link counts if either kid named the other.** One kid
   who taps everyone links to the whole group, which raises the group's
   density and centralization. *Fix:* keep no limit (a cap would lose real
   links), but show on the report how many kids named most of the group, or
   also show the number of links both kids named.
5. **Direction is lost in the export.** The database keeps who named whom,
   but the Gephi file is undirected, so nobody can check in Gephi whether
   links are returned (reciprocity), which a network researcher may want.
   *Fix:* with a partner's agreement, offer a directed file (still numbered,
   no names).

## Calculations: NetworkX

`tools/public-data/` runs Connected's own `core/` code, then rebuilds every
network separately with NetworkX (from the raw ticks, and straight from the
downloaded files for the public data) and compares every number. Run it with
the commands in `tools/public-data/README.md`. Results on 29 November 2026
(the same as on 23 November):

| Network | People | Links (Connected / NetworkX) | Density | Centralization | Degree 0: no reported connections + unknown = NetworkX isolates | Every degree matches |
|---|---|---|---|---|---|---|
| Known answer (made up, worked out by hand) | 6 | 2 / 2 | 0.1333 / 0.1333 | 0.4000 / 0.4000 | 1 + 2 = 3 | yes |
| Known answer, talked to only | 6 | 2 / 2 | 0.1333 / 0.1333 | 0.4000 / 0.4000 | 2 + 1 = 3 | yes |
| Tiny example from docs/build-steps.md | 6 | 3 / 3 | 0.2000 / 0.2000 | 0.3000 / 0.3000 | 1 + 1 = 2 | yes |
| Fake site, session 1 | 20 | 19 / 19 | 0.1000 / 0.1000 | 0.5322 / 0.5322 | 2 + 1 = 3 | yes |
| Fake site, session 2 | 16 | 22 / 22 | 0.1833 / 0.1833 | 0.6286 / 0.6286 | 2 + 1 = 3 | yes |
| SocioPatterns 2013: friendship named in a survey | 329 | 406 / 406 | 0.0075 / 0.0075 | 0.0446 / 0.0446 | 0 + 195 = 195 | yes |
| SocioPatterns 2013: contact reported in a diary | 329 | 348 / 348 | 0.0064 / 0.0064 | 0.0303 / 0.0303 | 0 + 209 = 209 | yes |
| SocioPatterns 2013: Facebook friends (where known; see below) | 329 | 1437 / 1437 | 0.0266 / 0.0266 | 0.1235 / 0.1235 | 0 + 173 = 173 | yes |
| SocioPatterns 2013: near each other (sensors) | 329 | 5818 / 5818 | 0.1078 / 0.1078 | 0.1584 / 0.1584 | 0 + 2 = 2 | yes |

Everything matches: number of people, links, density (`nx.density`), each
kid's number of links (`G.degree`), Freeman degree centralization worked out
from those degrees, and average links per kid. The known-answer group
(`tests/fixtures/known-answer.js`) was also worked out by hand, and
`npm test` checks Connected gets the hand-worked answers.

We also checked the downloaded files against the published paper
([Mastrandrea, Fournet & Barrat, 2015](https://doi.org/10.1371/journal.pone.0136497)):

- **Sensors:** 327 students, as in the paper. The file's 188,508 records of
  20 seconds add up to 3,770,160 seconds, exactly the paper's total contact
  time. The 5,818 pairs are what the file gives; we didn't find that number
  in the paper's text.
- **Diaries:** 120 students and 502 reports, as in the paper, which only
  kept contacts between students who returned a diary. 119 of them reported
  someone; the 120th only appears because others named them. The paper says
  129 pairs reported each other; the file has 154, which we can't explain.
- **Facebook:** 4,515 known pairs, 156 students and 1,437 Facebook links, as
  in the paper.
- **Friendship:** the file is a little smaller than the paper's network: 134
  students, 668 nominations and 406 links, against 135, 689 and 413 in the
  paper. Neither the paper nor the dataset page explains the difference. 133
  students named someone, so we can't tell from the file which of the 135
  who answered named nobody: exactly why Connected records "Nobody"
  separately from skipping.

The Facebook numbers are only a calculation check. Only 17 students shared
their Facebook network, and the paper says the data "can not be represented
as a network": for most pairs we don't know whether they are Facebook
friends. Connected, like NetworkX here, counts an unknown pair as no link, so
its density (0.0266) is far below the share of known pairs who are friends
(1,437 of 4,515, 0.32). `docs/public-data-notes.md` explains how each kind
of data was collected and what it can and can't show.

### Differences that are on purpose, not errors

- **Isolates.** NetworkX calls every person with no links an isolate.
  Connected splits them in two: "no reported connections" (they answered the
  who-questions, with names or Nobody, and nobody named them) and "unknown"
  (they skipped, were away, or didn't check in). The two always add up to
  NetworkX's count, as the table shows. This is why every SocioPatterns
  network has 0 "no reported connections": the friendship and diary files
  only show students who named someone (or were named), so a student who
  answered "nobody" can't be told apart from one who didn't answer, and
  everyone in the Facebook pairs is a Facebook friend of a student who
  shared. Connected won't guess, so students with no links are unknown.
- **Direction.** Kids' reports have a direction (Ana named Ben). Connected
  links a pair if either kid named the other, which is NetworkX's
  `to_undirected()` on the reports. It doesn't measure whether ties are
  returned (reciprocity).
- **Everyone is kept.** Every kid marked as here is a node, even with no
  links, so density and averages are out of the whole group. For the public
  data, that's the 329 students in the metadata (the nine classes had 379
  students; the other 50 aren't in any file).

No calculation errors were found. The only changes were the skipped-versus-
nobody rule and the labels, which were design problems rather than maths.
On 29 November 2026 we found and fixed one labelling error in the public-data
tool: all four SocioPatterns Gephi files said "Worked with (either kid said
so)", with `relation` set to `worked` on every edge. Each file now names its
own relationship (see below). The counts were not affected.

## Pictures: Gephi

The group report has a **Download GEXF** button for sessions that ask who
kids worked with or talked to. Each file holds one kind of connection (worked
with or talked to, worked with, talked to, or knew before), with everyone
marked as here as a node. Kids are numbered ("Kid 1", "Kid 2", ...), never
named. Groups with leader support also get each kid's status (connected, no
reported connections, unknown) as a node attribute; group-only groups don't.
`tools/public-data/` writes one file per SocioPatterns relationship
(`output/sociopatterns-*.gexf`). Each says which relationship it holds, when
it was collected and how to cite the data, its edges have `relation` set to
`friendship`, `diaries`, `facebook` or `proximity`, and its nodes are
"Student 1", "Student 2", and so on.

### Checked in Gephi Lite (24 November 2026)

We used the made-up test group "Fake site (test data)" on the live site,
session 1, without changing it. We downloaded all four GEXF files from its
report and opened each one in [Gephi Lite](https://lite.gephi.org) 1.1.2, the
free version of Gephi that runs in a web browser. There we worked out each
kid's degree (number of connections), sized the dots by degree, coloured them
by status and used the **Circular** layout, so the picture looks like
Connected's. We then read the same files with NetworkX (`nx.read_gexf`) and
compared all three with Connected's results screen.

| Session 1, worked with or talked to | Connected | Gephi Lite | NetworkX |
|---|---|---|---|
| Kids (nodes) | 20 | 20 | 20 |
| Connections (edges) | 19 | 19 | 19 |
| Kids with no connections (degree 0) | 3: 2 no reported connections + 1 not known | 3 | 3 isolates |
| Most connections for one kid | 11 (S01, the biggest dot) | 11 (Kid 4) | 11 |
| Connections per kid, on average | 1.9 | 1.9 (its degree column adds up to 38, over 20 kids) | 1.9 |

The files for the other kinds of connection also matched in all three:

| Session 1 file | Kids | Connections | Degree 0 (no reported connections + not known) | Most connections |
|---|---|---|---|---|
| Worked with (`...-worked.gexf`) | 20 | 18 | 3 (2 + 1) | 10 |
| Talked to (`...-talked.gexf`) | 20 | 18 | 5 (4 + 1) | 11 |
| Knew before joining (`...-knew.gexf`) | 20 | 0 | 20 (0 + 20) | 0 |

![Connected's picture of session 1, with names](images/gephi-check-connected.png)

![The same session's "worked with or talked to" file in Gephi Lite: circular layout, sized by degree, coloured by status](images/gephi-check-gephi-lite.png)

**What matched.** Beyond the counts, we compared the networks pair by pair.
Every line in Connected's picture joins the same two kids as an edge in the
file, in Gephi Lite's edge table and in NetworkX, and every kid has the same
number of connections and the same status everywhere. The kids with no
connections are dots on their own in both pictures (S15 and S16, no reported
connections, and S14, not known, are Kid 11, Kid 18 and Kid 20 in the file),
and bigger dots mean more connections in both. The kinds stay apart: each
file holds one kind, every edge says which (`relation` is `either`, `worked`,
`talked` or `knew`), and the full wording, such as "Worked with or talked to
(either kid said so)", is in the file's description, which Gephi Lite shows
under the pencil next to the file name. The worked-with and talked-to files
together give exactly the combined file (17 pairs said both, 1 only worked
together and 1 only talked). All four files are valid GEXF 1.3, checked
against the official schema. Session 2 (16 kids, 22 connections) matched in
the same way, and the four SocioPatterns files gave the same counts in Gephi
Lite as in the NetworkX table above (329 nodes; 406, 348, 1,437 and 5,818
edges).

**What differed, and why it isn't an error.**

- **Labels.** Connected's picture shows names, because this group has leader
  support. The file never includes names, so Gephi shows "Kid 1", "Kid 2",
  ..., numbered in the order of the kids' hidden database ids: here S01 is
  Kid 4. The numbers match across one session's files, but the same kid can
  have a different number in another session.
- **Positions.** Connected goes clockwise from the top in name order. Gephi
  Lite's circle starts on the right and goes anticlockwise in file order. The
  shapes look different, but the pairs are the same.
- **Colours and sizes.** Gephi Lite picks its own colour for each status (and
  may pick different ones next time); Connected uses blue, orange and a grey
  ring. Both make dots bigger for more connections, on different scales.
- **"Mixed graph" for an empty file.** Gephi Lite guesses the kind of graph
  from the first edge, so a file with no edges shows as "Mixed graph" and its
  edge table has no `relation` column. The file says undirected, and NetworkX
  reads it that way. Here the knew-before file is empty because none of these
  made-up October check-ins has a knew-before answer, so every kid is "not
  known" rather than "knew nobody".
- **Numbers Gephi Lite doesn't have.** It has no density or centralization.
  Those are checked with NetworkX in the section above.

No errors were found in the export or the picture, so nothing in Connected
was changed.

### How to repeat it

1. On the group report, under **Network file for Gephi**, pick the kind of
   connection and press **Download GEXF**.
2. Go to [lite.gephi.org](https://lite.gephi.org). It's free, and it opens
   the file in your browser without uploading it. Choose **Open a local
   file**, pick the file and press **Open**.
3. At the top left, **Nodes** and **Edges** should match **Kids here** and
   **Connections** on the results screen (for the "worked with or talked to"
   file).
4. Choose **Metrics > Degree > Compute metric**, then the **Data** tab, and
   sort by `degree`. The kids with 0 have no connections. For groups with
   leader support, `status` says which of them answered (`isolate`, shown as
   "no reported connections" in Connected) and which are `unknown`. The
   highest degree should match the biggest dot in Connected's picture.
5. For a picture like Connected's: under **Appearance > Nodes**, set the size
   from `degree` and the colour from `status`, then choose **Layout >
   Circular > Apply**.

The Gephi desktop app (also free) works the same way: **File > Open** the
file and keep it undirected. **Statistics > Average Degree** should match
"Connections per kid, on average" and **Graph Density** should match "Share
of possible pairs who connected". Use **Layout > Circular Layout** and colour
by `status` (**Appearance > Nodes > Partition**).
