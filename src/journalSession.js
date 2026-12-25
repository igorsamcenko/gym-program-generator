// Журнал сесії: що записати в історію та які робочі ваги оновити після завершення.
import { EX } from './data/exercises.js';
import { isAddedLoad, isHeavy, loadFor, nextStep, repsFor } from './engine.js';
import { journalKey } from './appState.js';
import { snapshotVolume } from './journalAnalytics.ts';

const NAMES = new Map(EX.map((ex) => [ex.id, ex.n]));

// Вправи, які замінили посеред тренування: у плані дня їх уже немає, а підходи записано.
export function replacedLogs({ items, journal, week, day }) {
  const current = new Set(items.map((item) => item.ex.id)), prefix = journalKey(week, day, '');
  return Object.entries(journal).flatMap(([key, log]) => {
    if (!key.startsWith(prefix) || !(log?.sets || []).some((set) => Number(set.reps) > 0)) return [];
    const id = key.slice(prefix.length);
    return current.has(id) ? [] : [{ id, name: NAMES.get(id) || 'Попередня вправа', log }];
  });
}

export function sessionExercises({ items, journal, week, day }) {
  const entry = (exerciseId, name, log) => ({
    exerciseId,
    name,
    sets: Array.isArray(log.sets) ? log.sets.filter((set) => Object.keys(set).length) : [],
    ...(log.pain == null ? {} : { pain: log.pain }),
    ...(log.note ? { note: log.note } : {}),
  });
  return [
    ...replacedLogs({ items, journal, week, day }).map(({ id, name, log }) => entry(id, name, log)),
    ...items.map((item) => entry(item.ex.id, item.ex.n, journal[journalKey(week, day, item.ex.id)] || {})),
  ];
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

// Що було заплановано для вправи того дня. Без цього рішення про вагу не ухвалити.
export function sessionTargets(view, weekIndex, day) {
  const week = view?.weeks[weekIndex], items = view?.days[day]?.items || [];
  return (id) => {
    const index = week ? items.findIndex((item) => item.ex.id === id) : -1;
    return index < 0 ? null : { item: items[index], week, heavy: isHeavy(day, index, week, view), plan: view };
  };
}

export function anchorsFromSession(current, exercises, skip = false, targetFor = () => null) {
  const next = { ...current };
  exercises.forEach((exercise) => {
    if (Number(exercise.pain) > 0 || skip) return;
    const target = targetFor(exercise.exerciseId);
    const step = target && nextStep(exercise.sets, target);
    if (step && isAddedLoad(target.item.ex)) {
      // Без додаткової ваги зберігати нічого: наступного разу знову власна вага.
      if (!(step.weight > 0)) { delete next[exercise.exerciseId]; return; }
      const top = exercise.sets.find((set) => Number(set.reps) > 0);
      next[exercise.exerciseId] = {
        weight: Number(top.weight) || step.weight, reps: Number(top.reps), rir: Number(top.rir || 0),
        next: { weight: step.weight, low: step.low, high: step.high, rir: step.rir },
      };
      return;
    }
    // Понад 15 повторів максимум не рахуємо, але вагу для плану знаємо й так.
    const best = bestSet(exercise) || (step && exercise.sets.filter((set) => Number(set.weight) > 0 && Number(set.reps) > 0 && set.rir != null)[0]);
    if (!best) return;
    next[exercise.exerciseId] = {
      weight: Number(best.weight), reps: Number(best.reps), rir: Number(best.rir || 0),
      ...(step ? { next: { weight: step.weight, low: step.low, high: step.high, rir: step.rir, ...(step.reps ? { reps: step.reps } : {}) } } : {}),
    };
  });
  return next;
}

// Коли ця вправа буде знову і з якою вагою, якщо зараз завершити тренування.
export function upcomingLoad({ view, weekIndex, day, id, log, anchors, skip = false }) {
  const target = sessionTargets(view, weekIndex, day)(id);
  if (!target) return null;
  const after = anchorsFromSession(anchors, [{ exerciseId: id, sets: log?.sets || [], pain: log?.pain }], skip, () => target);
  const plan = { ...view, adaptation: undefined }, count = view.days.length;
  for (let slot = weekIndex * count + day + 1; slot < view.weeks.length * count; slot += 1) {
    const next = sessionTargets(plan, Math.floor(slot / count), slot % count)(id);
    if (next) {
      const range = ({ item, week, heavy }) => repsFor(item, plan.profile.goal, week, heavy, plan);
      return { load: loadFor(next.item, next.week, next.heavy, after, plan), range: range(next), current: range(target), deload: !!next.week.deload };
    }
  }
  return null;
}

// Завершену сесію виправили: якщо робоча вага прийшла саме з неї, а нового повного
// підходу немає, повертаємо вагу з попередньої сесії або прибираємо її.
// targetsOf(сесія) повертає те, що було заплановано на той день.
export function anchorsAfterEdit(current, before, exercises, earlier = [], skip = false, targetsOf = () => undefined) {
  if (skip) return current;
  const next = { ...current };
  (before?.exercises || []).forEach((old) => {
    const best = bestSet(old), now = next[old.exerciseId];
    if (!best || typeof now !== 'object' || !now) return;
    if (now.weight !== Number(best.weight) || now.reps !== Number(best.reps) || now.rir !== Number(best.rir || 0)) return;
    delete next[old.exerciseId];
    for (const session of earlier) {
      const previous = (session.exercises || []).filter((item) => item.exerciseId === old.exerciseId);
      Object.assign(next, anchorsFromSession({}, previous, false, targetsOf(session)));
    }
  });
  return anchorsFromSession(next, exercises, false, targetsOf(before));
}
