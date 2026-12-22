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
const bestSet = (exercise) => exercise.sets.filter((set) => Number(set.weight) > 0 && Number(set.reps) > 0 && Number(set.reps) <= 15 && set.rir != null && Number(set.rir) <= 5)
  .sort((a, b) => (Number(b.weight) * (1 + (Number(b.reps) + Number(b.rir || 0)) / 30))
    - (Number(a.weight) * (1 + (Number(a.reps) + Number(a.rir || 0)) / 30)))[0];

export function anchorsFromSession(current, exercises, skip = false) {
  const next = { ...current };
  exercises.forEach((exercise) => {
    if (Number(exercise.pain) > 0 || skip) return;
    const best = bestSet(exercise);
    if (best) next[exercise.exerciseId] = { weight: Number(best.weight), reps: Number(best.reps), rir: Number(best.rir || 0) };
  });
  return next;
}

// Завершену сесію виправили: якщо робоча вага прийшла саме з неї, а нового повного
// підходу немає, повертаємо вагу з попередньої сесії або прибираємо її.
export function anchorsAfterEdit(current, before, exercises, earlier = [], skip = false) {
  if (skip) return current;
  const next = { ...current };
  (before?.exercises || []).forEach((old) => {
    const best = bestSet(old), now = next[old.exerciseId];
    if (!best || typeof now !== 'object' || !now) return;
    if (now.weight !== Number(best.weight) || now.reps !== Number(best.reps) || now.rir !== Number(best.rir || 0)) return;
    delete next[old.exerciseId];
    for (const session of earlier) {
      const previous = (session.exercises || []).filter((item) => item.exerciseId === old.exerciseId);
      Object.assign(next, anchorsFromSession({}, previous));
    }
  });
  return anchorsFromSession(next, exercises);
}
