# The SocioPatterns high-school data: how it was collected and what it shows

**Draft for Subin to build on.** This is for step 7 of Irene's next-steps
doc: "Read how the data was collected and note what it actually shows. Could
use that to develop a research question the data can answer, without
treating proximity or friendship as proof of belonging." Please check it
against the paper, change anything that reads wrong, and pick (or rewrite) a
research question at the end.

Sources:

- The dataset page: [High school contact and friendship networks](https://sociopatterns.org/datasets/high-school-contact-and-friendship-networks/), SocioPatterns.
- The paper that describes the data: R. Mastrandrea, J. Fournet and A.
  Barrat, *Contact patterns in a high school: a comparison between data
  collected using wearable sensors, contact diaries and friendship surveys*,
  PLoS ONE 10(9): e0136497 (2015). <https://doi.org/10.1371/journal.pone.0136497>
  ("the paper" below).
- Our own counts from the downloaded files, made on 29 November 2026 with
  `tools/public-data/` (`tools/public-data/README.md` says how to run it).

## Who took part

- **Where and when:** Lycée Thiers, Marseille, France, the week of Monday 2
  to Friday 6 December 2013.
- **Who:** students in nine *classes préparatoires*: two years of study after
  high school that prepare students for competitive entrance exams to
  higher-education schools. All nine were second-year classes (three maths
  and physics, two physics and chemistry, one engineering, three biology).
  **Every student was at least 18.** They are young adults at a selective
  school, not children or teenagers in a youth group.
- **How many:** 379 students in the nine classes. The public metadata lists
  329 of them, with their class and gender (176 male, 146 female, 7 not
  given); class sizes in the file run from 29 to 44. The other 50 aren't in
  any file.
- **A fairly closed group:** these classes are in their own part of the
  building and usually eat lunch separately, so most of their school
  contacts are with each other.
- **Consent:** students and teachers were told about the study beforehand,
  every participant signed a consent form, and France's data-protection
  authority (CNIL) and the school approved it. Some students used the data
  for their own exam projects, which the authors say helped participation.

## How each relationship was collected

The data has four different relationships, each collected in its own way.
Connected checks each one separately and never mixes them.

| | Near each other (sensors) | Contact diaries | Friendship survey | Facebook friends |
|---|---|---|---|---|
| **How** | Each student wore a badge on their chest. Badges exchange radio signals only when two people are within about 1 to 1.5 m and facing each other | A paper form: "list the students you had close face-to-face contact with today at school", with a rough total time for each | A survey asking students to give the names of their friends at the school | 17 students used an app (Netvizz) that lists the friendships among their own Facebook friends |
| **When** | All week, 2 to 6 December 2013, only on school grounds | Filled in at the end of one day, Thursday 5 December, about that day | During the same week | The paper doesn't say |
| **Who** | 327 of the 379 students (86%) | 120 returned a diary | 135 returned the survey | The 17 students' Facebook friends among the participants: 156 students |
| **Detail** | Every 20 seconds: a contact is recorded if the badges picked each other up at least once in that 20 seconds (detected more than 99% of the time) | Time in four bands: up to 5 min, 5 to 15 min, 15 min to 1 hour, more than 1 hour | Yes or no: no strength of friendship was asked | Friends or not, for the pairs where it's known |
| **In the file** | 188,508 records of 20 seconds (3,770,160 seconds, as in the paper), between 5,818 pairs | 502 reports between 348 pairs. Only contacts between students who returned a diary were kept | 668 nominations between 406 pairs; 262 pairs named each other | 4,515 pairs whose Facebook link is known: 1,437 friends, 3,078 not |
| **A link means** | The two were face to face, close, at least once for 20 seconds that week | At least one of the two remembered and wrote down contact that day | At least one of the two called the other a friend | They were Facebook friends |
| **It doesn't show** | Whether they talked, worked together or like each other; contact outside school or with students not wearing a badge | Contact on the other four days; the short contacts students forgot | How close the friendship is; friends outside the school | Anything about the pairs that aren't known, which is most of them |

The metadata file only has class and gender. The paper also collected each
student's class the year before, whether they smoked and whether they were
repeating the year, but those aren't public.

## What the paper found

In short (from the paper's abstract and results):

- **Diaries miss most short contacts.** Long contacts were usually written
  down, short ones mostly weren't, and students tended to overestimate how
  long their contacts lasted. For the 109 students who wore a badge and
  returned a diary, 202 of the 488 links the badges recorded were also in
  the diaries.
- **Friends aren't always near each other, but long contacts are friends.**
  Pairs of friends could have contacts of any length, but all the longest
  contacts were between students who had reported a friendship.
- **Facebook friends aren't the same as friends.** Facebook links that
  weren't also named in the friendship survey mostly went with short
  contacts. About half (52%) of the Facebook links matched a sensor contact.
- **Fewer students filled in the forms than wore badges** (120 and 135,
  against 327), so the sensors reached more students.
- **The overall pattern still shows up.** Even with fewer links, the diaries
  and the friendship survey showed the same mix between classes as the
  sensors: they capture the strongest contacts, a kind of backbone of the
  network.

Some of our own counts from the files support this: 88% of diary links and
75% of friendship links were between students in the same class, against
69% for any sensor contact and 88% for pairs near each other for 5 minutes
or more over the week. Only 49% of Facebook links were within a class.

## What this data can and can't tell us

- **Four different relationships.** Being near someone, remembering contact
  with them, calling them a friend and being Facebook friends are different
  things. Use one at a time and say which.
- **None of them is belonging.** Nobody was asked whether they felt accepted
  or included. A student with few contacts may still feel they belong, and a
  student with many may not. To study belonging we would need belonging
  questions, such as the circles and identification questions Connected
  asks.
- **Missing isn't "none".** In the friendship and diary files, a student who
  answered and named nobody looks exactly like one who didn't answer, so
  Connected counts them as unknown (195 of the 329 students for friendship,
  209 for diaries). This changes the numbers a lot: friendship density is
  0.0075 out of all 329 students, but 0.046 among the 134 students in the
  file. This is why Connected has a separate Nobody button.
- **Facebook isn't a full network.** Only 17 students shared their data, and
  the paper says it "can not be represented as a network": for most pairs
  we don't know. Connected counts an unknown pair as no link, so its
  Facebook numbers are only a calculation check.
- **"Near" depends on where the line is drawn.** Connected links a pair after
  a single 20-second contact: 5,818 pairs. Only 3,337 pairs were near each
  other for a minute or more in total over the week, and 1,435 for 5 minutes
  or more. Passing in a corridor counts the same as working side by side.
- **The same week, different days.** The diaries cover one day, the sensors
  five, the survey sometime that week.
- **Small differences from the paper.** The public friendship file is a
  little smaller than the network in the paper (134 students, 668
  nominations and 406 links, against 135, 689 and 413), and has more diary
  pairs who reported each other (154, against the paper's 129). Neither
  source explains this. Use the file's numbers and say so.
- **A different population.** French students aged 18 or over at a selective
  school in 2013. Patterns found here may not hold for children or teenagers
  in a youth group.

## Research questions the data can answer

Each of these is about who was near whom or who named whom. None treats a
link as proof that a student belongs.

1. **How much do students' own reports miss?** Of the contacts the sensors
   recorded, what share did students write in their diary or survey, for
   short and long contacts? This tells us how much a question like "Who did
   you talk to today?" might miss.
2. **How much does the threshold change the picture?** How do the number of
   links, density and the number of students with no links change if a
   sensor link needs 20 seconds, 1 minute, 5 minutes or an hour of contact?
3. **How far do the relationships overlap?** How many friendship pairs were
   also near each other (348 of 406 at least once, 227 for 5 minutes or
   more), and how many pairs near each other were friends? This shows that
   being near and being friends are different.
4. **Do students mostly mix within their class?** Compare within-class and
   between-class links for each relationship on its own, as the paper did.
5. **What does missing data do to the numbers?** Compare the friendship
   numbers for all 329 students with those for the students who answered.
   This is the same question Connected faces when kids skip or don't check
   in.

Question 1 or 3 would fit the next-steps doc best: they test the kind of
answers Connected collects, against a measure that doesn't depend on memory.

## Licence and credit

The data is © SocioPatterns, shared under
[Creative Commons Attribution-NonCommercial-ShareAlike 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/):
free for non-commercial use, with credit, and anything made from it must be
shared the same way. When using it in a paper, presentation or picture, cite
Mastrandrea, Fournet and Barrat (2015) above. The raw files are downloaded
by `tools/public-data/` when it runs and are never committed to this
repository.
