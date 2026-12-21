// Журнал сесії: що записати в історію та які робочі ваги оновити після завершення.
import { journalKey } from './appState.js';
import { snapshotVolume } from './journalAnalytics.ts';

export function sessionExercises({ items, journal, week, day }) {
  return items.map((item) => {
    const log = journal[journalKey(week, day, item.ex.id)] || {};
    const sets = Array.isArray(log.sets) ? log.sets.filter((set) => Object.keys(set).length) : [];
    return {
      exerciseId: item.ex.id,
      name: item.ex.n,
      sets,
      ...(log.pain == null ? {} : { pain: log.pain }),
    };
  });
}

export function sessionSnapshot({ exercises, completedSets, plannedSets, week, day, dayName, goal, sessionLog, completedAt = new Date().toISOString() }) {
  return {
    id: `${completedAt}:${week}:${day}`,
    completedAt,
    week: week + 1,
    day: day + 1,
    dayName,
    goal,
    exercises,
    volume: snapshotVolume(exercises),
    completedSets,
    plannedSets,
    ...(sessionLog.readiness == null ? {} : { readiness: sessionLog.readiness }),
    ...(sessionLog.sessionRpe == null ? {} : { sessionRpe: sessionLog.sessionRpe }),
    ...(sessionLog.note ? { note: sessionLog.note } : {}),
  };
}

// Нова робоча вага береться з найкращого повного підходу без болю.
// На розвантаженні, під час корекції та за втоми ваги не змінюються.
export function anchorsFromSession(current, exercises, skip = false) {
  const next = { ...current };
  exercises.forEach((exercise) => {
    if (Number(exercise.pain) > 0 || skip) return;
    const best = exercise.sets.filter((set) => Number(set.weight) > 0 && Number(set.reps) > 0 && Number(set.reps) <= 15 && set.rir != null && Number(set.rir) <= 5)
      .sort((a, b) => (Number(b.weight) * (1 + (Number(b.reps) + Number(b.rir || 0)) / 30))
        - (Number(a.weight) * (1 + (Number(a.reps) + Number(a.rir || 0)) / 30)))[0];
    if (best) next[exercise.exerciseId] = { weight: Number(best.weight), reps: Number(best.reps), rir: Number(best.rir || 0) };
  });
  return next;
}
