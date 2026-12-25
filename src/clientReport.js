// Звіт клієнта тренерові посиланням #r=. Передає лише завершені сесії,
// без анкети, скринінгу та імені.
import { cleanJournal, decodeBase64Json, encodeSharePayload, journalKey } from './appState.js';
import { sanitizeHistory } from './journalAnalytics.ts';
import { anchorsAfterEdit, anchorsFromSession, sessionTargets } from './journalSession.js';
import { trainingAdaptation } from './trainingAdaptation.ts';

export const REPORT_PREFIX = '#r=';
const MAX_SESSIONS = 12;
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

function cleanSession(raw) {
  const [session] = sanitizeHistory([raw]);
  if (!session || !session.completedSets || Number.isNaN(Date.parse(session.completedAt)) || session.week > 11 || session.day > 6) return [];
  const notes = isObject(raw.notes) ? Object.fromEntries(Object.entries(raw.notes).slice(0, 20).flatMap(([id, note]) =>
    (typeof note === 'string' && note.trim() ? [[id.slice(0, 100), note.trim().slice(0, 1000)]] : []))) : {};
  return [{ ...session, ...(raw.light === true ? { light: true } : {}), ...(Object.keys(notes).length ? { notes } : {}) }];
}

// light: вага не мала оновлюватися (розвантаження, корекція або втома).
export function makeReport({ ref, sessions, journal = {}, isLight = () => false }, { notes = true } = {}) {
  return {
    v: 1, kind: 'training-report', ...(ref ? { ref } : {}),
    sessions: sessions.slice(-MAX_SESSIONS).flatMap((session) => {
      const current = journal[`session:${session.week - 1}:${session.day - 1}`]?.sessionId === session.id;
      const texts = notes ? Object.fromEntries(session.exercises.flatMap(({ exerciseId, note: old }) => {
        const note = (current && journal[journalKey(session.week - 1, session.day - 1, exerciseId)]?.note) || old;
        return note ? [[exerciseId, note]] : [];
      })) : {};
      const exercises = session.exercises.map((exercise) => { const copy = { ...exercise }; delete copy.note; return copy; });
      const copy = { ...session, exercises, light: isLight(session), notes: texts };
      if (!notes) delete copy.note;
      return cleanSession(copy);
    }),
  };
}

export const encodeReport = encodeSharePayload;

export function decodeReport(encoded) {
  const value = decodeBase64Json(encoded);
  const sessions = isObject(value) && value.kind === 'training-report' && Array.isArray(value.sessions)
    ? value.sessions.slice(-MAX_SESSIONS).flatMap(cleanSession) : [];
  if (!sessions.length) throw new Error('У посиланні немає завершеного тренування');
  return { ref: typeof value.ref === 'string' ? value.ref.slice(0, 100) : '', sessions };
}

const byDate = (a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt);
const slot = (session) => `session:${session.week - 1}:${session.day - 1}`;

// Чи день програми тренера той самий, що в клієнта: інакше запис іде лише в історію.
const sameDay = (view, session) => {
  const day = view?.days[session.day - 1];
  if (!day || session.week > view.weeks.length) return false;
  const ids = new Set(day.items.map((item) => item.ex.id));
  return session.exercises.filter((exercise) => ids.has(exercise.exerciseId)).length * 2 >= session.exercises.length;
};

// Сесії, які тренер уже записав сам на той самий день.
export function reportConflicts(state, report, view) {
  const journal = cleanJournal(state.journal);
  const known = new Set((state.history || []).map((session) => session.id));
  return report.sessions.filter((session) => !known.has(session.id) && sameDay(view, session)
    && (journal[slot(session)]?.done
      || Object.entries(journal).some(([key, entry]) => key.startsWith(`${session.week - 1}:${session.day - 1}:`) && entry.sets?.length)));
}

// Додає сесії до журналу однієї людини. Повторне відкриття того самого посилання нічого не дублює.
export function applyReport(state, report, { view = null, replace = false } = {}) {
  let journal = cleanJournal(state.journal), anchors = { ...state.anchors }, history = sanitizeHistory(state.history);
  const conflicts = new Set(reportConflicts(state, report, view).map((session) => session.id));
  const result = { added: 0, updated: 0, unchanged: 0, skipped: 0 };
  let changed = null;
  const targetsOf = (session) => (sameDay(view, session) ? sessionTargets(view, session.week - 1, session.day - 1) : undefined);
  [...report.sessions].sort(byDate).forEach((session) => {
    const { light, notes = {}, ...plain } = session;
    const snapshot = { ...plain, exercises: plain.exercises.map((exercise) => (notes[exercise.exerciseId] ? { ...exercise, note: notes[exercise.exerciseId] } : exercise)) };
    const known = history.find((item) => item.id === session.id);
    if (known && JSON.stringify(known) === JSON.stringify(snapshot)) { result.unchanged += 1; return; }
    if (conflicts.has(session.id) && !replace) { result.skipped += 1; return; }
    const own = conflicts.has(session.id) && journal[slot(session)]?.sessionId;
    const before = known || (own && history.find((item) => item.id === own));
    history = sanitizeHistory([...history.filter((item) => item.id !== session.id && item.id !== own), snapshot].sort(byDate));
    if (sameDay(view, session)) {
      const prefix = `${session.week - 1}:${session.day - 1}:`;
      journal = Object.fromEntries(Object.entries(journal).filter(([key]) => !key.startsWith(prefix)));
      session.exercises.forEach((exercise) => {
        journal[prefix + exercise.exerciseId] = {
          done: exercise.sets.some((set) => set.reps > 0), sets: exercise.sets, updatedAt: session.completedAt,
          ...(exercise.pain == null ? {} : { pain: exercise.pain }),
          ...(notes[exercise.exerciseId] ? { note: notes[exercise.exerciseId] } : {}),
        };
      });
      journal[slot(session)] = {
        done: true, sessionId: session.id, updatedAt: session.completedAt, ...(light ? { light: true } : {}),
        ...(session.readiness == null ? {} : { readiness: session.readiness }),
        ...(session.sessionRpe == null ? {} : { sessionRpe: session.sessionRpe }),
        ...(session.note ? { note: session.note } : {}),
      };
      journal = cleanJournal(journal);
    }
    const later = history.some((item) => Date.parse(item.completedAt) > Date.parse(session.completedAt));
    if (before) {
      const earlier = history.filter((item) => Date.parse(item.completedAt) < Date.parse(session.completedAt));
      anchors = anchorsAfterEdit(anchors, before, later ? [] : session.exercises, earlier, light, targetsOf);
    } else if (!later) anchors = anchorsFromSession(anchors, session.exercises, light, targetsOf(session));
    if (!later) changed = session;
    result[known ? 'updated' : 'added'] += 1;
  });
  let pendingAdaptation = state.pendingAdaptation || null;
  if (changed && state.autoAdjust !== false) {
    const decision = trainingAdaptation(history);
    pendingAdaptation = decision.level === 'normal' ? null : { week: null, day: null, sourceId: changed.id, decision };
  }
  return { ...result, state: { ...state, journal, history, anchors, pendingAdaptation } };
}
