// Профілі людей на цьому пристрої: автозбереження, перехід зі старого формату,
// об'єднання резервних копій. Чиста логіка без React.
//
// Стан у сховищі лишається у форматі версії 8: угорі відкрита людина, у clients - усі.
// Додано лише clientId, тож старі записи відкриваються, а старий застосунок прочитає нові.
import { EX } from './data/exercises.js';
import { applySwapsToPlan, isHeavy, sanitizeProfile, setsFor } from './engine.js';
import { cleanBody, mergeBody } from './bodyLog.js';
import { packProgram, restorePlan } from './savedProgram.js';
import { applyCoachEdits, sanitizeClientProfiles, sanitizeCoachEdits } from './coachTools.ts';
import { completedSetCount, sanitizeHistory } from './journalAnalytics.ts';
import { replacedLogs, sessionExercises, sessionSnapshot } from './journalSession.js';
import {
  APP_STATE_VERSION, cleanAnchors, cleanJournal, cleanPendingAdaptation, cleanRevisions, hasSavedWork, hydrateSwaps, programPart, serializeSwaps,
} from './appState.js';

export const UNNAMED = 'Без імені';
export const newClientId = () => 'client-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const lower = (value) => String(value || '').trim().toLocaleLowerCase('uk-UA');
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export function packState(live) {
  return {
    version: APP_STATE_VERSION,
    personal: live.personal === true,
    profile: live.profile,
    anchors: cleanAnchors(live.anchors),
    swaps: serializeSwaps(live.swaps),
    journal: cleanJournal(live.journal),
    history: sanitizeHistory(live.history),
    body: cleanBody(live.body),
    coachEdits: sanitizeCoachEdits(live.coachEdits),
    revisions: cleanRevisions(live.revisions),
    clientName: text(live.clientName, 120),
    autoAdjust: live.autoAdjust !== false,
    pendingAdaptation: cleanPendingAdaptation(live.pendingAdaptation),
    built: !!live.built,
    screeningRequired: live.screeningRequired === true,
    ageConfirmed: live.ageConfirmed !== false,
    ...programPart(live.program),
    ...(live.coachRef ? { coachRef: text(live.coachRef, 100) } : {}),
  };
}

// Чи є що берегти в самій людині, без огляду на список інших.
export const hasOwnWork = (state) => !!state && !!state.profile && hasSavedWork({ ...state, clients: [] });

const content = (state) => JSON.stringify(packState(state));

// Записує відкриту людину у список. Порожню анкету не зберігає.
export function syncClient(clients, id, live, now = new Date().toISOString()) {
  const existing = clients.find((client) => client.id === id);
  if (!id || (!existing && !hasOwnWork(live))) return clients;
  const state = packState(live);
  const name = state.clientName.trim() || UNNAMED;
  if (existing && existing.name === name && content(existing.state) === JSON.stringify(state)) return clients;
  const saved = { id, name, savedAt: now, state };
  return existing ? clients.map((client) => (client.id === id ? saved : client)) : [...clients, saved];
}

export function uniqueName(clients, name) {
  const taken = new Set(clients.map((client) => lower(client.name)));
  if (!taken.has(lower(name))) return name;
  let number = 2;
  while (taken.has(lower(`${name} (${number})`))) number += 1;
  return `${name} (${number})`;
}

// Чи нічого зі збереженого профілю не зникне, якщо його замінить новіший стан.
function covers(live, stored) {
  const a = packState(live), b = packState(stored);
  const sessions = new Set(a.history.map((session) => session.id));
  const days = new Set(a.body.map((entry) => entry.date));
  return b.history.every((session) => sessions.has(session.id)) && b.body.every((entry) => days.has(entry.date))
    && Object.keys(b.journal).every((key) => key in a.journal)
    && Number(a.profile?.age) === Number(b.profile?.age) && a.profile?.sex === b.profile?.sex;
}

// Записи, зроблені до появи готової програми: складаємо її один раз і далі не змінюємо.
export function keepProgram(state) {
  if (!state?.profile || state.built === false || state.program) return state;
  try { return { ...state, program: packProgram(restorePlan(sanitizeProfile(state.profile))) }; }
  catch { return state; }
}

// Відкриває запис зі сховища. У старому форматі відкрита людина не мала id і могла
// розійтися зі збереженим профілем із тим самим іменем: тоді лишаємо обидва записи.
export function openWorkspace(saved) {
  const clients = sanitizeClientProfiles(saved?.clients).map((client) => {
    const state = keepProgram(client.state);
    return state === client.state ? client : { ...client, state };
  });
  if (!saved) return { clients, clientId: newClientId(), live: null };
  const live = keepProgram({ ...saved, clients: undefined });
  if (typeof saved.clientId === 'string' && saved.clientId) {
    const id = saved.clientId.slice(0, 100);
    return { clients: syncClient(clients, id, live), clientId: id, live };
  }
  const id = newClientId();
  if (!hasOwnWork(live)) return { clients, clientId: id, live };
  const name = text(saved.clientName, 120).trim();
  const same = name && clients.find((client) => lower(client.name) === lower(name));
  if (same && covers(live, same.state)) return { clients: syncClient(clients, same.id, live), clientId: same.id, live };
  const own = same ? { ...live, clientName: uniqueName(clients, name) } : live;
  return { clients: syncClient(clients, id, own), clientId: id, live: own };
}

const lastTouch = (client) => {
  const state = client.state || {};
  const times = [client.savedAt, ...(state.history || []).map((session) => session.completedAt), ...Object.values(state.journal || {}).map((entry) => entry?.updatedAt)];
  return Math.max(0, ...times.map((value) => Date.parse(value)).filter(Number.isFinite));
};
const program = (state) => JSON.stringify([sanitizeProfile(state.profile), serializeSwaps(state.swaps), keepProgram(state).program?.days]);
const byDate = (a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt);

// Дві версії тієї самої людини: основа новіша, завершені тренування беремо з обох.
export function mergeClient(local, incoming) {
  const [base, other] = lastTouch(incoming) > lastTouch(local) ? [incoming, local] : [local, incoming];
  const ids = new Set((base.state.history || []).map((session) => session.id));
  const extra = (other.state.history || []).filter((session) => !ids.has(session.id));
  const history = sanitizeHistory([...(base.state.history || []), ...extra].sort(byDate));
  const journal = program(base.state) === program(other.state)
    ? { ...cleanJournal(other.state.journal), ...cleanJournal(base.state.journal) }
    : cleanJournal(base.state.journal);
  return { ...base, id: local.id, state: { ...base.state, history, journal, body: mergeBody(base.state.body, other.state.body) } };
}

// Люди з файлу резервної копії разом із тією, що була відкрита вгорі.
export function backupClients(raw) {
  const listed = sanitizeClientProfiles(raw?.clients);
  const top = { ...raw, clients: undefined };
  if (!hasOwnWork(top)) return { clients: listed, openId: null };
  const name = text(raw.clientName, 120).trim();
  const same = typeof raw.clientId === 'string' && raw.clientId
    ? listed.find((client) => client.id === raw.clientId)
    : name && listed.find((client) => lower(client.name) === lower(name) && covers(top, client.state));
  const id = same?.id || (typeof raw.clientId === 'string' && raw.clientId.slice(0, 100)) || newClientId();
  return { clients: syncClient(listed, id, top, typeof raw.exportedAt === 'string' ? raw.exportedAt : undefined), openId: id };
}

// Додає людей із копії до наявних. Нікого не видаляє і не замінює чужим записом.
export function mergeBackup(current, raw) {
  const incoming = backupClients(raw);
  let clients = current, openId = null, added = 0, merged = 0;
  incoming.clients.forEach((client) => {
    // A legacy file without any identifiers may only have one person's name.
    // Never conflate different identified profiles even when demographics match.
    const legacy = !raw.clientId && !raw.clients?.length;
    const local = clients.find((item) => item.id === client.id)
      || (legacy && client.name !== UNNAMED && clients.find((item) => lower(item.name) === lower(client.name)
        && Number(item.state.profile?.age) === Number(client.state.profile?.age) && item.state.profile?.sex === client.state.profile?.sex));
    let id = client.id;
    if (local) {
      const next = mergeClient(local, client);
      clients = clients.map((item) => (item.id === local.id ? next : item));
      id = local.id;
      merged += 1;
    } else {
      const name = client.name === UNNAMED ? UNNAMED : uniqueName(clients, client.name);
      clients = [...clients, { ...client, name, state: name === UNNAMED ? client.state : { ...client.state, clientName: name } }];
      added += 1;
    }
    if (client.id === incoming.openId) openId = id;
  });
  return { clients, openId, added, merged };
}

// Програма людини так, як її бачить журнал: із замінами й правками тренера.
export function programView(state) {
  if (!state?.profile || (state.built === false && !state.screeningRequired)) return null;
  const plan = restorePlan(sanitizeProfile(state.profile), state.program);
  return applyCoachEdits(applySwapsToPlan(plan, hydrateSwaps(state.swaps, EX)), state.coachEdits);
}

const isSessionKey = (key) => /^(?:session:)?\d+:\d+/u.test(key);
export const hasSessionLogs = (journal) => Object.keys(journal || {}).some(isSessionKey);

// Перед новою програмою записані, але не завершені тренування йдуть в історію,
// бо ключі журналу (тиждень, день) належать попередній програмі.
export function archiveJournal(state) {
  const journal = cleanJournal(state.journal);
  const history = [...sanitizeHistory(state.history)];
  const view = programView(state);
  if (!view) return { history, journal };
  view.weeks.forEach((week, wi) => view.days.forEach((day, di) => {
    const sessionLog = journal[`session:${wi}:${di}`] || {};
    if (sessionLog.done) return;
    const exercises = sessionExercises({ items: day.items, journal, week: wi, day: di });
    const completedSets = completedSetCount(exercises);
    if (!completedSets) return;
    const replaced = replacedLogs({ items: day.items, journal, week: wi, day: di }).map(({ log }) => log.updatedAt);
    const times = [...replaced, ...day.items.map((item) => journal[`${wi}:${di}:${item.ex.id}`]?.updatedAt)].filter(Boolean).sort();
    history.push(sessionSnapshot({
      exercises, completedSets, week: wi, day: di, dayName: day.name, goal: view.profile.goal, sessionLog,
      plannedSets: day.items.reduce((sum, item, index) => sum + setsFor(item, week, view, isHeavy(di, index, week, view)), 0),
      ...(times.length ? { completedAt: times.at(-1) } : {}),
    }));
  }));
  return { history: sanitizeHistory(history.sort(byDate)), journal: {} };
}
