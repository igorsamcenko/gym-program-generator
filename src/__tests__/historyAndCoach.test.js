import { describe, expect, it, vi } from 'vitest';
import { addBody, cleanBody, localDay } from '../bodyLog.js';
import { clientStatus, editSession, exerciseSeries, needsBackup } from '../progress.js';
import { keepMotions } from '../offlineMotion.js';
import { mergeClient, packState } from '../clientStore.js';
import { makeBackupPayload, makeSharePayload } from '../appState.js';
import { decodeReport, encodeReport, makeReport } from '../clientReport.js';
import { sanitizeHistory } from '../journalAnalytics.ts';
import { DEFAULT_PROFILE } from '../engine.js';
import { EX } from '../data/exercises.js';

const session = (id, at, exercises, extra = {}) => ({ id, completedAt: at, week: 1, day: 1, dayName: 'А', goal: 'hyper', exercises, ...extra });
const lift = (sets, extra = {}, id = 'bench') => ({ exerciseId: id, name: 'Жим', sets, ...extra });

describe('вага та обміри', () => {
  it('один запис на день, зайве й неможливе відкидається', () => {
    expect(cleanBody([{ date: '2026-12-02', weight: '81.24', waist: 900 }, { date: '2026-12-01', weight: 82 }, { date: 'вчора', weight: 80 }, { date: '2026-12-03' }, null]))
      .toEqual([{ date: '2026-12-01', weight: 82 }, { date: '2026-12-02', weight: 81.2 }]);
    expect(addBody([{ date: '2026-12-01', weight: 82 }], { date: '2026-12-01', waist: 90 })).toEqual([{ date: '2026-12-01', weight: 82, waist: 90 }]);
  });
  it('зберігаються в копії та об’єднуються, але не йдуть у посилання', () => {
    const state = (body) => ({ profile: DEFAULT_PROFILE, built: true, history: [], journal: {}, body });
    const own = [{ date: '2026-12-01', weight: 82 }], other = [{ date: '2026-12-05', weight: 81 }];
    expect(packState(state(own)).body).toEqual(own);
    expect(makeBackupPayload(state(own)).body).toEqual(own);
    expect(JSON.stringify(makeSharePayload(state(own)))).not.toContain('"body"');
    const merged = mergeClient({ id: 'a', savedAt: '2026-12-01T00:00:00Z', state: state(own) }, { id: 'a', savedAt: '2026-12-05T00:00:00Z', state: state(other) });
    expect(merged.state.body).toEqual([...own, ...other]);
  });
});

describe('прогрес у вправі та виправлення записів', () => {
  it('бере найкращий підхід дня й розрізняє вагу, додаткову вагу та повтори', () => {
    const history = [
      session('1', '2026-12-01T10:00:00Z', [lift([{ weight: 80, reps: 8, rir: 2 }, { weight: 60, reps: 8, rir: 2 }]), lift([{ reps: 9 }], {}, 'pullup'), lift([{ reps: 15 }], {}, 'pushup')]),
      session('2', '2026-12-04T10:00:00Z', [lift([{ weight: 82.5, reps: 8, rir: 2 }]), lift([{ weight: 5, reps: 6 }], {}, 'pullup'), lift([], {}, 'pushup')]),
    ];
    const series = Object.fromEntries(exerciseSeries(history).map((item) => [item.id, item]));
    expect(series.bench).toMatchObject({ kind: 'max', points: [{ value: 106.7 }, { value: 110 }] });
    expect(series.pullup).toMatchObject({ kind: 'added', points: [{ value: 0 }, { value: 5 }] });
    expect(series.pushup).toMatchObject({ kind: 'reps', points: [{ value: 15 }] });
  });
  it('дата змінюється без зсуву часу, ідентифікатор лишається', () => {
    const at = new Date(2026, 11, 10, 18, 30).toISOString(), before = session('x', at, [lift([{ weight: 80, reps: 8 }])], { note: 'стара' });
    const after = editSession(before, { date: '2026-12-08', note: ' ' });
    expect(after.id).toBe('x');
    expect(localDay(after.completedAt)).toBe('2026-12-08');
    expect(new Date(after.completedAt).getHours()).toBe(18);
    expect('note' in after).toBe(false);
    expect(editSession(before, { date: localDay(at) }).completedAt).toBe(at);
  });
  it('нотатка до вправи лишається в історії, а у звіт іде лише з дозволу', () => {
    const [saved] = sanitizeHistory([session('n', '2026-12-01T10:00:00Z', [lift([{ weight: 80, reps: 8 }], { note: 'тягне плече' })])]);
    expect(saved.exercises[0].note).toBe('тягне плече');
    const open = decodeReport(encodeReport(makeReport({ sessions: [saved] })));
    expect(open.sessions[0].notes).toEqual({ bench: 'тягне плече' });
    expect(JSON.stringify(makeReport({ sessions: [saved] }, { notes: false }))).not.toContain('плече');
  });
});

describe('екран тренера й нагадування', () => {
  const now = new Date(2026, 11, 23, 12); // середа
  const client = (daysAgo, extra = {}) => ({ built: true, profile: { weekdays: [0, 2, 4] },
    history: daysAgo == null ? [] : [session('1', new Date(now.getTime() - daysAgo * 86400000).toISOString(), [lift([{ reps: 8 }], extra)])] });
  it('показує, хто тренується сьогодні, хто зник і в кого болить', () => {
    expect(clientStatus(client(2), now)).toMatchObject({ today: true, behind: false, pain: 0 });
    expect(clientStatus(client(0), now)).toMatchObject({ today: false, doneToday: true });
    expect(clientStatus(client(9, { pain: 5 }), now)).toMatchObject({ behind: true, idle: 9, pain: 5 });
    expect(clientStatus(client(null), now)).toMatchObject({ today: true, behind: false, idle: null });
    expect(clientStatus({ ...client(9), screeningRequired: true }, now)).toMatchObject({ today: false, behind: false });
  });
  it('про копію нагадує після трьох тренувань і раз на два тижні', () => {
    const at = now.getTime(), ago = (days) => new Date(at - days * 86400000).toISOString();
    expect(needsBackup(2, { now: at })).toBe(false);
    expect(needsBackup(3, { now: at })).toBe(true);
    expect(needsBackup(30, { stamp: ago(3), now: at })).toBe(false);
    expect(needsBackup(30, { stamp: ago(15), now: at })).toBe(true);
    expect(needsBackup(30, { stamp: ago(15), later: ago(-2), now: at })).toBe(false);
  });
  it('ролики програми кладе в сховище один раз і лише за підключення', async () => {
    const kept = new Map(), store = { open: async () => ({ match: async (url) => kept.get(url), put: async (url, value) => { kept.set(url, value); } }) };
    const load = vi.fn(async () => ({ status: 200 })), items = EX.slice(0, 5).map((ex) => ({ ex }));
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
    const first = await keepMotions(items, { store, load, base: '/' });
    expect(first).toBeGreaterThan(0);
    expect(await keepMotions(items, { store, load, base: '/' })).toBe(0);
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} }, connection: { saveData: true } });
    kept.clear();
    expect(await keepMotions(items, { store, load, base: '/' })).toBe(0);
    vi.unstubAllGlobals();
  });
});
