// Запис тренування по одній вправі: що підставити, що далі, чи все записано.
import { isHeavy, isLoadable, loadFor, loadStepFor, repsFor, setsFor } from './engine.js';
import { journalKey } from './appState.js';

// Ціль підходу словами. Число запасу приходить з плану, тут лише текст.
export function reserveGoal(target) {
  if (target === 0) return 'Закінчи, коли ще один повтор із правильною технікою вже не вийде.';
  return `Закінчи, коли відчуєш, що вийшло б ще ${target} ${target === 1 ? 'повтор' : target < 5 ? 'повтори' : 'повторів'}.`;
}

export const isLogged = (set) => Number(set?.reps) > 0;
export const loggedCount = (log) => (log?.sets || []).filter(isLogged).length;

export function sessionPrescription({ view, weekIndex, day, anchors }) {
  const week = view.weeks[weekIndex];
  return view.days[day].items.map((item, index) => {
    const heavy = isHeavy(day, index, week, view);
    return {
      item, heavy, index, id: item.ex.id,
      sets: setsFor(item, week, view, heavy),
      range: repsFor(item, view.profile.goal, week, heavy, view),
      load: isLoadable(item.ex) ? loadFor(item, week, heavy, anchors, view) : null,
      loadable: isLoadable(item.ex),
      timed: item.ex.u === 'time',
      step: loadStepFor(item),
    };
  });
}

const firstNumber = (range) => Number(String(range).match(/\d+/u)?.[0]) || 0;

// Вага: з попереднього підходу цієї сесії, далі з плану, далі з минулого разу.
// Повтори: з того самого підходу минулого разу, інакше нижня межа плану.
export function suggestSet({ index, sets = [], previous = [], load, range, loadable }) {
  const before = sets.slice(0, index).filter(isLogged).at(-1);
  const last = previous[index] || previous.at(-1);
  const weight = before?.weight ?? load ?? last?.weight;
  return {
    ...(loadable && weight != null ? { weight } : {}),
    reps: last?.reps || before?.reps || firstNumber(range),
  };
}

export function writeSet(sets = [], index, value, planned) {
  const next = Array.from({ length: Math.max(planned, sets.length, index + 1) }, (_, i) => ({ ...(sets[i] || {}) }));
  next[index] = { ...value };
  return next;
}

// Заповнює лише порожні вагу й повтори. Запас людина ставить сама: його не можна вгадати.
export function fillFromPlan({ sets = [], previous, load, range, loadable, planned }) {
  return Array.from({ length: Math.max(planned, sets.length) }, (_, index) => {
    const current = sets[index] || {};
    const hint = suggestSet({ index, sets, previous, load, range, loadable });
    return { ...hint, ...current };
  });
}

export function sessionProgress({ view, weekIndex, day, journal }) {
  const rows = sessionPrescription({ view, weekIndex, day, anchors: {} });
  let planned = 0, logged = 0, next = -1;
  rows.forEach((row, index) => {
    const count = Math.min(row.sets, loggedCount(journal[journalKey(weekIndex, day, row.id)]));
    planned += row.sets;
    logged += count;
    if (next < 0 && count < row.sets) next = index;
  });
  return { planned, logged, next, done: !!journal[`session:${weekIndex}:${day}`]?.done };
}

// Наступна незавершена сесія після останньої завершеної.
export function nextSession(journal, weeks, days) {
  let last = -1;
  for (let i = 0; i < weeks * days; i += 1) {
    if (journal[`session:${Math.floor(i / days)}:${i % days}`]?.done) last = i;
  }
  for (let i = last + 1; i < weeks * days; i += 1) return { week: Math.floor(i / days), day: i % days };
  return { week: weeks - 1, day: days - 1 };
}

// Останній раз кожної вправи з історії, крім самої сесії.
export function previousSets(history, exceptId) {
  const result = new Map();
  history.forEach((session) => {
    if (exceptId && session.id === exceptId) return;
    session.exercises.forEach((exercise) => {
      const sets = exercise.sets.filter(isLogged);
      if (sets.length) result.set(exercise.exerciseId, { sets, at: session.completedAt });
    });
  });
  return result;
}

// Незавершений запис, до якого торкались недавно: застосунок відкриває його одразу.
export function recentlyActive(state, now = Date.now(), hours = 3) {
  return Object.entries(state?.journal || {}).some(([key, entry]) => {
    const match = key.match(/^(\d+):(\d+):/u);
    const touched = Date.parse(entry?.updatedAt);
    return match && touched <= now && now - touched < hours * 3600000 && !state.journal[`session:${match[1]}:${match[2]}`]?.done;
  });
}

// Унікальні вправи програми, для яких має сенс стартова вага.
export function startWeightItems(view) {
  const seen = new Set();
  return view.days.flatMap((day) => day.items).filter(({ ex }) => {
    if (!isLoadable(ex) || ex.u === 'time' || seen.has(ex.id)) return false;
    seen.add(ex.id);
    return true;
  });
}

export function parseNumber(value, max, decimals = 0) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(?:\.\d*)?$|^\.\d+$/u.test(text)) return null;
  const number = Number(text), scale = 10 ** decimals;
  return Math.min(max, Math.round(number * scale) / scale);
}
export const showNumber = (value) => (value == null ? '' : String(value).replace('.', ','));
