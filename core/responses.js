// Which check-ins count for a session, and how many kids took part.
// This file must not import from lib/ or core/data.js, so Node can test it.

// Named check-ins only count for kids marked as here, the same way the
// network ignores ticks from kids who weren't. Anonymous check-ins all count.
export function checkIns(group, session) {
  if (group.checkInMode === "anonymous_survey") return session.anonymousAnswers ?? [];
  return session.answers.filter((answer) => session.present.includes(answer.personId));
}

// When the check-ins that count were answered: the first and last times,
// or null before anyone checks in.
export function answeredWindow(group, session) {
  const times = checkIns(group, session).map((answer) => answer.answeredAt).filter(Boolean).sort();
  return { from: times[0] ?? null, to: times.at(-1) ?? null };
}

// How many attended: the kids ticked as here, or for a group without names,
// the number the leader typed in (null until they do).
export function attendedCount(group, session) {
  if (group.checkInMode === "anonymous_survey") return session.attendedCount ?? null;
  return session.present.length;
}

// How many more check-ins came in than kids took part. Only groups without
// names can go over: the leader types the number in, and nothing stops a
// kid checking in twice. 0 until the number is typed in.
export function extraCheckIns(group, session) {
  const attended = attendedCount(group, session);
  return attended === null ? 0 : Math.max(checkIns(group, session).length - attended, 0);
}

// What the session, results and report screens say when there are extra
// check-ins, so "didn't check in" isn't quietly 0. Null when there aren't.
export function extraCheckInsWarning(extra) {
  if (!extra) return null;
  return `${extra === 1 ? "1 more check-in" : `${extra} more check-ins`} than kids who took part. ` +
    "Some kids may have checked in twice, or the number who took part is wrong, " +
    "so the number who didn't check in may be wrong too.";
}

// Learning answers from the check-ins that count.
export function learningAnswers(group, session) {
  const all = session.learningAnswers ?? [];
  if (group.checkInMode === "anonymous_survey") return all;
  const counted = new Set(checkIns(group, session).map((answer) => answer.personId));
  return all.filter((row) => counted.has(row.personId));
}
