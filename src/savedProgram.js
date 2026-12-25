// Готова програма зберігається разом з анкетою: дні, вправи, підходи й тижні.
// Тому зміни в правилах добору вправ не чіпають програм, за якими вже тренуються.
import { EX } from './data/exercises.js';
import { buildPlan, isExerciseAllowed, markHeavy, sanitizeProfile } from './engine.js';

// Від цих відповідей залежить склад програми. Стать, втома й дні тижня його не змінюють.
const FIELDS = ['age', 'level', 'days', 'mode', 'programStyle', 'place', 'homeEquipment', 'goal', 'focus', 'balance', 'priority', 'avoid', 'limits', 'timeCap', 'customDays', 'seed', 'rules'];
const WEEK = ['mult', 'rb', 'ri', 'load', 'heavy', 'deload', 'entry', 'tech', 'test'];
const DAY = { cut: 'timeCompromised', trim: 'trimmed' };
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const pickFields = (source, fields) => Object.fromEntries(fields.flatMap((field) => (source[field] === undefined || source[field] === false ? [] : [[field, source[field]]])));

function profileKey(profile) {
  const safe = sanitizeProfile(profile), text = JSON.stringify(FIELDS.map((field) => (Array.isArray(safe[field]) && field !== 'customDays' ? [...safe[field]].sort() : safe[field] ?? null)));
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

export function packProgram(plan) {
  return {
    key: profileKey(plan.profile),
    weeks: plan.weeks.map((week) => pickFields(week, WEEK)),
    days: plan.days.map((day) => ({
      name: day.name,
      items: day.items.map((item) => [item.ex.id, item.base, item.max || 0, item.pair || 0]),
      ...Object.fromEntries(Object.entries(DAY).flatMap(([short, field]) => (day[field] ? [[short, day[field]]] : []))),
    })),
  };
}

const count = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
// Файл чи посилання могли зіпсуватися: неповний запис відкидаємо, і програма складається з анкети.
export function cleanProgram(raw) {
  if (!isObject(raw) || typeof raw.key !== 'string' || !Array.isArray(raw.weeks) || !Array.isArray(raw.days)) return null;
  if (!raw.weeks.length || raw.weeks.length > 12 || !raw.days.length || raw.days.length > 7) return null;
  const weeks = raw.weeks.map((week) => (isObject(week) && week.mult > 0 && week.mult <= 2 && count(week.rb, 10) && count(week.ri, 10) ? pickFields(week, WEEK) : null));
  const days = raw.days.map((day) => {
    if (!isObject(day) || !Array.isArray(day.items) || day.items.length > 20) return null;
    const items = day.items.map((item) => (Array.isArray(item) && typeof item[0] === 'string' && count(item[1], 12) && item[1] > 0 && count(item[2] || 0, 12) && count(item[3] || 0, 9)
      ? [item[0].slice(0, 100), item[1], item[2] || 0, item[3] || 0] : null));
    if (items.includes(null)) return null;
    return {
      name: typeof day.name === 'string' ? day.name.slice(0, 120) : '', items,
      ...(day.cut === true ? { cut: true } : {}), ...(count(day.trim, 99) && day.trim ? { trim: day.trim } : {}),
    };
  });
  return weeks.includes(null) || days.includes(null) ? null : { key: raw.key.slice(0, 20), weeks, days };
}

const BY_ID = new Map(EX.map((ex) => [ex.id, ex]));

// Програма для анкети. Збережену беремо лише тоді, коли вона складена саме для цих відповідей.
export function restorePlan(profile, raw) {
  const plan = buildPlan(profile), saved = cleanProgram(raw);
  if (!saved || saved.key !== profileKey(plan.profile) || saved.days.length !== plan.days.length) return plan;
  const allowed = (id) => BY_ID.has(id) && isExerciseAllowed(BY_ID.get(id), plan.profile);
  if (!saved.days.every((day) => day.items.every(([id]) => allowed(id)))) return plan;
  const weeks = saved.weeks.map((week, index) => ({ ...(plan.weeks[index] || plan.weeks.at(-1)), ...Object.fromEntries(WEEK.map((field) => [field, undefined])), ...week }));
  const days = plan.days.map((day, index) => {
    const from = saved.days[index], fresh = new Map(day.items.map((item) => [item.ex.id, item]));
    const items = from.items.map(([id, base, max, pair]) => {
      const known = fresh.get(id) || { boost: plan.profile.priority.includes(BY_ID.get(id).m), why: ['вправа з твоєї збереженої програми'] };
      return { ...known, ex: BY_ID.get(id), base, max: max || undefined, pair: pair || undefined };
    });
    return markHeavy({ ...day, name: from.name || day.name, items, trimmed: from.trim || 0, timeCompromised: from.cut === true });
  });
  return { ...plan, weeks, days };
}
