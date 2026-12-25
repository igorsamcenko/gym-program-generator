import { sanitizeHistory } from './journalAnalytics.ts';
import { sanitizeClientProfiles, sanitizeCoachEdits } from './coachTools.ts';
import { DEFAULT_PROFILE, sanitizeProfile } from './engine.js';
import { cleanProgram } from './savedProgram.js';
import { cleanBody } from './bodyLog.js';

export const START_PROFILE = { ...DEFAULT_PROFILE, level: 'beg', sex: 'x' };
export const APP_STATE_VERSION = 8;
export const SHARE_PREFIX = '#p=';

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

export function hasSavedWork(state) {
  if (!state) return false;
  return state.built !== false || !!state.screeningRequired || !!state.clientName || state.autoAdjust === false
    || !!state.pendingAdaptation || [state.anchors, state.swaps, state.journal, state.history, state.body, state.clients,
      state.revisions, state.coachEdits?.prescriptions, state.coachEdits?.customExercises]
      .some((value) => value && Object.keys(value).length > 0)
    || ![START_PROFILE, DEFAULT_PROFILE].some(base =>
      JSON.stringify(sanitizeProfile(state.profile)) === JSON.stringify(sanitizeProfile(base)));
}

// Рішення прогресії поруч із робочою вагою. Пошкоджений запис просто відкидаємо:
// тоді план рахує вагу з максимуму, як раніше.
function cleanNext(raw) {
  if (!isObject(raw)) return null;
  const [weight, low, high, rir, reps] = ['weight', 'low', 'high', 'rir', 'reps'].map((field) => (raw[field] == null ? NaN : Number(raw[field])));
  if (!(weight > 0 && weight <= 1000 && low > 0 && high >= low && high <= 100 && rir >= 0 && rir <= 10)) return null;
  return { weight, low, high, rir, ...(reps > 0 && reps <= 100 ? { reps } : {}) };
}

export function cleanAnchors(value) {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, raw]) => {
    if (typeof raw === 'number' || typeof raw === 'string') {
      const weight = Number(raw);
      return Number.isFinite(weight) && weight > 0 ? [[id, weight]] : [];
    }
    if (!isObject(raw)) return [];
    const weight = Number(raw.weight), reps = Number(raw.reps), rir = Number(raw.rir);
    if (!Number.isFinite(weight) || weight <= 0) return [];
    const next = cleanNext(raw.next);
    return [[id, {
      weight,
      reps: Number.isFinite(reps) && reps > 0 ? reps : 8,
      rir: Number.isFinite(rir) && rir >= 0 ? rir : 2,
      ...(next ? { next } : {}),
    }]];
  }));
}

export function cleanJournal(value) {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key, raw]) => {
    if (!isObject(raw)) return [];
    const entry = { done: !!raw.done };
    ['weight', 'reps', 'rir', 'pain', 'sessionRpe', 'readiness', 'moderateMinutes', 'vigorousMinutes', 'balanceSessions', 'mobilitySessions', 'aerobicSession0', 'aerobicSession1', 'aerobicSession2', 'aerobicSession3', 'aerobicSession4'].forEach((field) => {
      if (raw[field] == null || raw[field] === '') return;
      const number = Number(raw[field]);
      if (Number.isFinite(number) && number >= 0) entry[field] = number;
    });
    if (Array.isArray(raw.sets)) {
      entry.sets = raw.sets.slice(0, 12).map((set) => {
        if (!isObject(set)) return {};
        const clean = {};
        ['weight', 'reps', 'rir'].forEach((field) => {
          const number = Number(set[field]);
          if (set[field] != null && String(set[field]).trim() && Number.isFinite(number) && number >= 0) clean[field] = number;
        });
        return clean;
      });
      while (entry.sets.length && !Object.keys(entry.sets.at(-1)).length) entry.sets.pop();
      if (!entry.sets.length) delete entry.sets;
    }
    if (typeof raw.note === 'string' && raw.note.trim()) entry.note = raw.note.trim().slice(0, 1000);
    if (typeof raw.updatedAt === 'string') entry.updatedAt = raw.updatedAt;
    if (typeof raw.sessionId === 'string' && raw.sessionId) entry.sessionId = raw.sessionId.slice(0, 120);
    if (Number.isInteger(raw.minutes) && raw.minutes > 0 && raw.minutes <= 360) entry.minutes = raw.minutes;
    if (raw.manualLight === true && /^session:\d+:\d+$/u.test(key)) entry.manualLight = true;
    if (raw.light === true) entry.light = true;
    // Заміни лише на це тренування: вправа з програми -> що брали замість неї, по черзі.
    if (isObject(raw.swaps) && /^session:\d+:\d+$/u.test(key)) {
      const swaps = Object.fromEntries(Object.entries(raw.swaps).slice(0, 20).flatMap(([id, chain]) => {
        const ids = (Array.isArray(chain) ? chain : []).filter((item) => typeof item === 'string' && item).slice(0, 12).map((item) => item.slice(0, 100));
        return ids.length ? [[id.slice(0, 100), ids]] : [];
      }));
      if (Object.keys(swaps).length) entry.swaps = swaps;
    }
    return entry.done || Object.keys(entry).length > 1 ? [[key, entry]] : [];
  }));
}

export function serializeSwaps(swaps) {
  if (!isObject(swaps)) return {};
  return Object.fromEntries(Object.entries(swaps).flatMap(([key, exercise]) => {
    const id = typeof exercise === 'string' ? exercise : exercise && exercise.id;
    return typeof id === 'string' && id ? [[key, id]] : [];
  }));
}

export function hydrateSwaps(value, exercises) {
  if (!isObject(value)) return {};
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  return Object.fromEntries(Object.entries(value).flatMap(([key, raw]) => {
    const id = typeof raw === 'string' ? raw : raw && raw.id;
    const exercise = byId.get(id);
    return exercise ? [[key, exercise]] : [];
  }));
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

function base64ToBytes(encoded) {
  const normalized = encoded.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeSharePayload(payload) {
  return bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)));
}

export const decodeBase64Json = (encoded) => JSON.parse(new TextDecoder().decode(base64ToBytes(encoded)));

export function decodeSharePayload(encoded) {
  const value = decodeBase64Json(encoded);
  if (!isObject(value) || !isObject(value.profile)) throw new Error('Invalid shared program link');
  return value;
}

// Вік, виключення й чутливі зони завжди лишаються в посиланні: від них залежать
// захисні правила програми. Робочі ваги та стать можна прибрати без зміни вправ.
export const SHARE_DEFAULTS = { weights: true, sex: true };

const withoutLoads = ({ prescriptions, customExercises }) => ({
  prescriptions: Object.fromEntries(Object.entries(prescriptions).flatMap(([key, item]) => {
    const rest = { ...item };
    delete rest.load;
    delete rest.fixedLoad;
    return Object.keys(rest).length ? [[key, rest]] : [];
  })),
  customExercises: customExercises.map((item) => {
    const rest = { ...item };
    delete rest.load;
    return rest;
  }),
});

// ref - випадковий код профілю без імені. За ним звіт клієнта знаходить свій журнал у тренера.
// Готова програма поруч з анкетою. Старі записи її не мають.
export const programPart = (value) => { const program = cleanProgram(value); return program ? { program } : {}; };

export function makeSharePayload({ profile, anchors, swaps, coachEdits, program, ref }, include = SHARE_DEFAULTS) {
  const options = { ...SHARE_DEFAULTS, ...include };
  const edits = sanitizeCoachEdits(coachEdits);
  return {
    version: APP_STATE_VERSION,
    profile: options.sex ? profile : { ...profile, sex: 'x' },
    anchors: options.weights ? cleanAnchors(anchors) : {},
    swaps: serializeSwaps(swaps),
    coachEdits: options.weights ? edits : withoutLoads(edits),
    built: true,
    ...programPart(program),
    ...(ref ? { ref } : {}),
  };
}

// Короткий перелік того, що отримувач побачить у посиланні.
export function shareSummary({ profile, anchors, coachEdits }, include = SHARE_DEFAULTS) {
  const payload = makeSharePayload({ profile, anchors, swaps: {}, coachEdits }, include);
  const loads = Object.values(payload.coachEdits.prescriptions).filter((item) => item.load !== undefined).length
    + payload.coachEdits.customExercises.filter((item) => item.load !== undefined).length;
  return {
    weights: Object.keys(payload.anchors).length + loads,
    sex: payload.profile.sex !== 'x',
    limits: (profile.limits || []).length + (profile.avoid || []).length,
  };
}

export function makeProgramSnapshot({ profile, anchors, swaps, coachEdits, program }) {
  return {
    profile: sanitizeProfile(profile),
    anchors: cleanAnchors(anchors),
    swaps: serializeSwaps(swaps),
    coachEdits: sanitizeCoachEdits(coachEdits),
    ...programPart(program),
  };
}

function cleanProgramSnapshot(value) {
  if (!isObject(value) || !isObject(value.profile)) return null;
  return makeProgramSnapshot(value);
}

export function cleanRevisions(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-30).flatMap((raw) => {
    if (!isObject(raw) || typeof raw.summary !== 'string') return [];
    const at = typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at)) ? raw.at : new Date(0).toISOString();
    const snapshot = cleanProgramSnapshot(raw.snapshot);
    const item = {
      id: typeof raw.id === 'string' ? raw.id.slice(0, 100) : `revision-${at}`,
      at, summary: raw.summary.trim().slice(0, 240),
      ...(snapshot ? { snapshot } : {}),
    };
    return item.summary ? [item] : [];
  });
}

const displayValue = (value) => {
  if (value === undefined) return '—';
  const encoded = JSON.stringify(value);
  return encoded.length > 80 ? encoded.slice(0, 77) + '…' : encoded;
};

export function diffProgramSnapshots(from, to) {
  const flatten = (value, prefix = '', result = {}) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => flatten(item, `${prefix}[${index}]`, result));
    } else if (isObject(value)) {
      Object.keys(value).sort().forEach((key) => flatten(value[key], prefix ? `${prefix}.${key}` : key, result));
    } else if (prefix) result[prefix] = value;
    return result;
  };
  const visible = (value) => { const rest = { ...cleanProgramSnapshot(value) }; delete rest.program; return rest; };
  const before = flatten(visible(from));
  const after = flatten(visible(to));
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap((path) =>
    JSON.stringify(before[path]) === JSON.stringify(after[path]) ? [] : [{ path, before: displayValue(before[path]), after: displayValue(after[path]) }]);
}

export function cleanPendingAdaptation(value) {
  if (!isObject(value) || !isObject(value.decision)) return null;
  const unassigned = value.week == null && value.day == null;
  const partialTarget = (value.week == null) !== (value.day == null);
  const week = unassigned ? null : Number(value.week), day = unassigned ? null : Number(value.day);
  const decision = value.decision;
  if (partialTarget || (!unassigned && (!Number.isInteger(week) || week < 0 || week > 10 || !Number.isInteger(day) || day < 0 || day > 5))) return null;
  if (!['reduce', 'recover'].includes(decision.level)) return null;
  return {
    week, day,
    sourceId: typeof value.sourceId === 'string' ? value.sourceId.slice(0, 120) : '',
    decision: {
      level: decision.level,
      setFactor: Math.min(1, Math.max(0.4, Number(decision.setFactor) || 1)),
      loadFactor: Math.min(1, Math.max(0.5, Number(decision.loadFactor) || 1)),
      message: typeof decision.message === 'string' ? decision.message.slice(0, 500) : '',
    },
  };
}

export function assignPendingAdaptation(value, week, day, sessionDone = false) {
  const current = cleanPendingAdaptation(value);
  if (!current || current.week != null || sessionDone) return current;
  const targetWeek = Number(week), targetDay = Number(day);
  if (!Number.isInteger(targetWeek) || targetWeek < 0 || targetWeek > 10 || !Number.isInteger(targetDay) || targetDay < 0 || targetDay > 5) return current;
  return { ...current, week: targetWeek, day: targetDay };
}

export function cancelPendingAdaptation(value, sourceId) {
  const current = cleanPendingAdaptation(value);
  return current?.sourceId && current.sourceId === sourceId ? null : current;
}

export function makeBackupPayload({ profile, anchors, swaps, coachEdits, program, journal, body, history, revisions, clientName, clients, autoAdjust, pendingAdaptation, built }) {
  return {
    ...makeSharePayload({ profile, anchors, swaps, coachEdits, program }),
    journal: cleanJournal(journal),
    history: sanitizeHistory(history),
    body: cleanBody(body),
    revisions: cleanRevisions(revisions),
    clientName: typeof clientName === 'string' ? clientName.trim().slice(0, 120) : '',
    clients: sanitizeClientProfiles(clients),
    autoAdjust: autoAdjust !== false,
    pendingAdaptation: cleanPendingAdaptation(pendingAdaptation),
    built: !!built,
    exportedAt: new Date().toISOString(),
  };
}

export function journalKey(weekIndex, dayIndex, exerciseId) {
  return `${weekIndex}:${dayIndex}:${exerciseId}`;
}
