// Pure functions that turn saved sessions into the numbers the progress dashboard shows.

const DAY = 86_400_000;
export const MIN_CHECKED = 3;

export function dayKey(timestamp) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Minutes of a session, measured to its last activity so a forgotten open tab does not count. */
export function sessionMinutes(session) {
  return Math.min(120, Math.max(1, Math.round((session.lastActivityAt - session.startedAt) / 60_000)));
}

/** Share of the learner's checked lines that needed no correction, or null when none were checked. */
export function accuracy(sessions) {
  let checked = 0;
  let clean = 0;
  for (const session of sessions) {
    for (const turn of session.turns) {
      if (!turn.corrections) continue;
      checked++;
      if (turn.corrections.length === 0) clean++;
    }
  }
  return checked ? { pct: Math.round((clean / checked) * 100), checked, clean } : null;
}

export function computeStats(sessions, now = Date.now()) {
  const ordered = [...sessions].sort((a, b) => a.startedAt - b.startedAt);
  const minutesByDay = new Map();
  const sessionsByDay = new Map();
  for (const session of ordered) {
    const key = dayKey(session.startedAt);
    minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + sessionMinutes(session));
    sessionsByDay.set(key, (sessionsByDay.get(key) ?? 0) + 1);
  }

  const daily = [];
  for (let back = 13; back >= 0; back--) {
    const date = new Date(now - back * DAY);
    daily.push({ date, key: dayKey(date), minutes: minutesByDay.get(dayKey(date)) ?? 0, sessions: sessionsByDay.get(dayKey(date)) ?? 0 });
  }

  // The streak counts back from today, or from yesterday when today has no practice yet.
  let streak = 0;
  for (let back = minutesByDay.has(dayKey(now)) ? 0 : 1; minutesByDay.has(dayKey(now - back * DAY)); back++) streak++;

  const practice = ordered.filter((session) => session.mode === "practice");
  const perSession = practice
    .map((session) => ({ session, result: accuracy([session]) }))
    // A session with one or two lines says little: a single slip swings it from 100% to 50%.
    .filter((entry) => entry.result && entry.result.checked >= MIN_CHECKED)
    .slice(-12)
    .map(({ session, result }) => ({ startedAt: session.startedAt, title: session.title, ...result }));

  const errors = new Map();
  for (const session of practice) {
    for (const turn of session.turns) {
      for (const fix of turn.corrections ?? []) {
        const key = `${fix.original.toLowerCase()}|${fix.corrected.toLowerCase()}`;
        const entry = errors.get(key) ?? { ...fix, count: 0 };
        entry.count++;
        entry.explanation = fix.explanation;
        errors.set(key, entry);
      }
    }
  }

  return {
    totalSessions: ordered.length,
    totalMinutes: ordered.reduce((sum, session) => sum + sessionMinutes(session), 0),
    streak,
    daysThisWeek: daily.slice(-7).filter((day) => day.minutes > 0).length,
    recentAccuracy: accuracy(practice.slice(-7)),
    daily,
    perSession,
    topErrors: [...errors.values()].sort((a, b) => b.count - a.count).slice(0, 6),
    history: ordered.slice(-10).reverse(),
  };
}
