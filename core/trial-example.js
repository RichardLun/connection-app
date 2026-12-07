export const SAMPLE_GROUP_ID = "sample";

// Fictional check-ins, separate from anything the visitor creates or saves.
export function sampleGroup() {
  const people = ["Jules", "Kai", "Remy", "Sage", "Sky"].map((name, i) => ({ id: `sample-${i}`, name }));
  const ids = people.map((person) => person.id);
  const learningQuestion = "What could you do to help someone join your activity?";

  function session(number, { date, activityType, activityNote, worked, talked, ratings, tryNext }) {
    const answeredAt = `${date}T16:30:00Z`;
    const answers = ratings.map(([q4, identification], i) => ({
      personId: ids[i],
      q4,
      identification,
      answeredAt,
      workedWithStatus: worked[i].length ? "named" : "none",
      talkedToStatus: talked[i] === null ? "skipped" : talked[i].length ? "named" : "none",
    }));
    const ticks = answers.flatMap(({ personId }, i) => {
      const conversations = talked[i] ?? [];
      return [...new Set([...worked[i], ...conversations])].map((j) => ({
        from: personId, to: ids[j], workedWith: worked[i].includes(j), talkedTo: conversations.includes(j),
      }));
    });
    return {
      id: `sample-session-${number}`, number, date, activityType, activityNote, tryNext,
      activityGoal: "Name one way to help someone join an activity.",
      learningQuestion,
      questions: ["worked_with", "talked_to", "iis_circles", "identification", "learning"],
      checkInTiming: "end_of_session",
      present: [...ids],
      answers,
      ticks,
      anonymousAnswers: [],
      learningAnswers: [
        { personId: ids[0], question: learningQuestion, answer: "Invite them to be my partner.", answeredAt },
        { personId: ids[1], question: learningQuestion, answer: "Show them how to get started.", answeredAt },
      ],
    };
  }

  return {
    id: SAMPLE_GROUP_ID,
    name: "Riverside Art Club (sample)",
    ageRange: "11-13",
    programType: "arts",
    groupType: "regular",
    checkInMode: "names_and_interactions",
    reportPrivacy: "group_only",
    people,
    sessions: [
      session(1, {
        date: "2026-11-18", activityType: "small_groups_kids_chose", activityNote: "Made paper collages.",
        worked: [[1], [0], [3], [2], []], talked: [[1], [0], [3], [2], []],
        ratings: [[5, 5], [4, 4], [4, 4], [5, 5], [3, null]],
        tryNext: "Pair people up across tables next time.",
      }),
      session(2, {
        date: "2026-11-25", activityType: "pairs", activityNote: "Drew a shared picture in pairs.",
        worked: [[2], [3], [0, 4], [1]], talked: [[1, 2], [0, 3], [0, 4], null],
        ratings: [[6, 6], [5, 5], [6, 6], [5, 5]],
        tryNext: "Leave time for pairs to show each other what they made.",
      }),
    ],
  };
}
