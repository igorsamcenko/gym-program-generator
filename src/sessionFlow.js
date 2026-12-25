// Запис тренування по одній вправі: що підставити, що далі, чи все записано.
import { applySwapsToPlan, canSwap, isAddedLoad, isHeavy, isLoadable, loadFor, loadStepFor, repsFor, setsFor } from './engine.js';
import { applyCoachEdits } from './coachTools.ts';
import { EX } from './data/exercises.js';
import { hydrateSwaps, journalKey } from './appState.js';
import { replacedLogs } from './journalSession.js';

// Ціль підходу словами. Число запасу приходить з плану, тут лише текст.
export function reserveGoal(target) {
  if (target === 0) return 'Працюй до останнього чистого повтору.';
  return `Зупинись за ${target} ${target === 1 ? 'повтор' : target < 5 ? 'повтори' : 'повторів'} до відмови.`;
}

// Друга вправа пари: поки одна група працює, інша відпочиває.
export const pairMate = (rows, at) => (rows[at]?.item.pair ? rows.findIndex((row, index) => index !== at && row.item.pair === rows[at].item.pair) : -1);

// Куди перейти після записаного підходу в парі та чи час відпочивати.
export function pairStep(rows, logs, at) {
  const mate = pairMate(rows, at);
  if (mate < 0) return { to: at, rest: true };
  const mine = loggedCount(logs[rows[at].id]), theirs = loggedCount(logs[rows[mate].id]);
  if (theirs < mine && theirs < rows[mate].sets) return { to: mate, rest: false };
  return { to: theirs < rows[mate].sets ? mate : at, rest: true };
}

export const isLogged = (set) => Number(set?.reps) > 0;
export const loggedCount = (log) => (log?.sets || []).filter(isLogged).length;

const stretchFor = (item, load, anchors) => {
  const next = anchors?.[item.ex.id]?.next;
  return next?.reps && next.weight === load ? next.reps : null;
};

export function sessionPrescription({ view, weekIndex, day, anchors }) {
  const week = view.weeks[weekIndex];
  return view.days[day].items.map((item, index) => {
    const heavy = isHeavy(day, index, week, view);
    const load = isLoadable(item.ex) ? loadFor(item, week, heavy, anchors, view) : null;
    return {
      item, heavy, index, id: item.ex.id,
      sets: setsFor(item, week, view, heavy),
      range: repsFor(item, view.profile.goal, week, heavy, view),
      load,
      loadable: isLoadable(item.ex),
      added: isAddedLoad(item.ex),
      // Скільки повторів треба, щоб великий крок ваги був посильним.
      stretch: stretchFor(item, load, anchors),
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
  // Підходи замінених вправ уже зроблено, тож вони входять і в план, і в записане.
  replacedLogs({ items: view.days[day].items, journal, week: weekIndex, day }).forEach(({ log }) => {
    planned += loggedCount(log);
    logged += loggedCount(log);
  });
  return { planned, logged, next, done: !!journal[`session:${weekIndex}:${day}`]?.done };
}

const slotDone = (journal, slot, days) => !!journal[`session:${Math.floor(slot / days)}:${slot % days}`]?.done;
const lastDone = (journal, total, days) => {
  for (let slot = total - 1; slot >= 0; slot -= 1) if (slotDone(journal, slot, days)) return slot;
  return -1;
};
const place = (slot, days) => ({ week: Math.floor(slot / days), day: slot % days });

// Блок закінчено, коли зроблено останнє тренування останнього тижня.
export function blockFinished(journal, weeks, days, isEmpty = () => false) {
  let last = weeks * days - 1;
  while (last > 0 && isEmpty(last % days)) last -= 1;
  return slotDone(journal, last, days);
}

// Єдине правило для всього застосунку: наступне тренування йде після останнього завершеного.
// Пропущене не зникає, його показує missedSessions. Дні без вправ оминаємо.
export function nextSession(journal, weeks, days, isEmpty = () => false) {
  for (let slot = lastDone(journal, weeks * days, days) + 1; slot < weeks * days; slot += 1) {
    if (!isEmpty(slot % days)) return place(slot, days);
  }
  return { week: weeks - 1, day: days - 1 };
}

// Незроблені дні того тижня, на якому людина зараз: їх ще є сенс надолужити.
export function missedSessions(journal, weeks, days, isEmpty = () => false) {
  const last = lastDone(journal, weeks * days, days), missed = [];
  for (let slot = last - (last % days); slot < last; slot += 1) {
    if (!slotDone(journal, slot, days) && !isEmpty(slot % days)) missed.push(place(slot, days));
  }
  return missed;
}

// Програма з замінами, зробленими лише на це тренування. Решта тижнів не змінюється.
export function sessionView({ view, plan, swaps, coachEdits, journal, week, day }) {
  const today = journal[`session:${week}:${day}`]?.swaps;
  if (!today) return view;
  const latest = hydrateSwaps(Object.fromEntries(Object.entries(today).map(([id, chain]) => [day + ':' + id, chain.at(-1)])), EX);
  const next = applyCoachEdits(applySwapsToPlan(plan, { ...swaps, ...latest }), coachEdits);
  const originals = plan.days[day].items;
  next.days = next.days.map((entry, index) => (index !== day ? entry : {
    ...entry,
    items: entry.items.map((item, at) => {
      const id = originals[at]?.ex.id;
      if (!today[id]) return item;
      const usual = view.days[day].items[at].ex;
      const before = new Set([usual.id, ...today[id]]);
      before.delete(item.ex.id);
      const setsBefore = [...before].reduce((sum, old) => sum + loggedCount(journal[journalKey(week, day, old)]), 0);
      return { ...item, setsBefore, insteadOf: item.ex.id === usual.id ? null : usual.n };
    }),
  }));
  return next;
}

// Чим можна замінити вправу саме сьогодні: та сама робота, дозволена анкетою, ще не в цьому дні.
export function swapOptions({ view, plan, day, index }) {
  const original = plan.days[day].items[index], current = view.days[day].items[index];
  if (!original || !current || current.ex.id.startsWith('custom-')) return [];
  const taken = new Set([...plan.days[day].items.filter((item) => item !== original), ...view.days[day].items].map((item) => item.ex.id));
  return EX.filter((ex) => !taken.has(ex.id) && canSwap(original.ex, ex, plan.profile))
    .sort((a, b) => Number(b.rg === current.ex.rg) - Number(a.rg === current.ex.rg));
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
    if (!isLoadable(ex) || isAddedLoad(ex) || ex.u === 'time' || seen.has(ex.id)) return false;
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
