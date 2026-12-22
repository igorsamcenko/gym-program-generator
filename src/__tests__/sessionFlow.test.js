import { describe, expect, it } from 'vitest';
import { START_PROFILE } from '../appState.js';
import { programView } from '../clientStore.js';
import {
  fillFromPlan, nextSession, parseNumber, previousSets, recentlyActive, sessionPrescription, sessionProgress, startWeightItems, suggestSet, writeSet,
} from '../sessionFlow.js';

const view = programView({ profile: { ...START_PROFILE, age: 30, timeCap: 60 }, built: true });

describe('журнал по одній вправі', () => {
  it('підставляє вагу з плану, а повтори з того самого підходу минулого разу', () => {
    const base = { previous: [{ weight: 35, reps: 9 }, { weight: 35, reps: 7 }], load: 40, range: '6–10', loadable: true };
    expect(suggestSet({ ...base, index: 0 })).toEqual({ weight: 40, reps: 9 });
    expect(suggestSet({ ...base, index: 1, sets: [{ weight: 42.5, reps: 8, rir: 2 }] })).toEqual({ weight: 42.5, reps: 7 });
    expect(suggestSet({ ...base, index: 0, load: null })).toEqual({ weight: 35, reps: 9 });
    expect(suggestSet({ index: 0, range: '30–60 с', loadable: false })).toEqual({ reps: 30 });
  });

  it('записує підхід на своє місце й не губить решту', () => {
    expect(writeSet([{ reps: 8 }], 2, { reps: 6, rir: 0 }, 3)).toEqual([{ reps: 8 }, {}, { reps: 6, rir: 0 }]);
  });

  it('заповнення списком не вигадує запас і не змінює вписане', () => {
    expect(fillFromPlan({ sets: [{ weight: 30, reps: 5, rir: 1 }], load: 40, range: '6–10', loadable: true, planned: 2 }))
      .toEqual([{ weight: 30, reps: 5, rir: 1 }, { weight: 30, reps: 5 }]);
  });

  it('рахує записані підходи й знаходить незавершену вправу', () => {
    const rows = sessionPrescription({ view, weekIndex: 0, day: 0, anchors: {} });
    const full = Array.from({ length: rows[0].sets }, () => ({ reps: 8, rir: 2 }));
    expect(sessionProgress({ view, weekIndex: 0, day: 0, journal: { [`0:0:${rows[0].id}`]: { sets: full } } }))
      .toMatchObject({ logged: rows[0].sets, next: 1, done: false });
  });

  it('відкриває наступне тренування після останнього завершеного', () => {
    expect(nextSession({}, 5, 3)).toEqual({ week: 0, day: 0 });
    expect(nextSession({ 'session:0:2': { done: true } }, 5, 3)).toEqual({ week: 1, day: 0 });
    expect(nextSession({ 'session:4:2': { done: true } }, 5, 3)).toEqual({ week: 4, day: 2 });
  });

  it('минулий результат не бере із самої сесії, яку виправляють', () => {
    const history = [1, 2].map((n) => ({ id: 's' + n, completedAt: 'd' + n, exercises: [{ exerciseId: 'a', sets: [{ reps: n }] }] }));
    expect(previousSets(history).get('a').sets).toEqual([{ reps: 2 }]);
    expect(previousSets(history, 's2').get('a').sets).toEqual([{ reps: 1 }]);
  });

  it('повертає до недавнього запису, але не до завершеного чи давнього', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z');
    const journal = { '0:0:a': { updatedAt: '2026-12-22T11:00:00.000Z' } };
    expect(recentlyActive({ journal }, now)).toBe(true);
    expect(recentlyActive({ journal: { ...journal, 'session:0:0': { done: true } } }, now)).toBe(false);
    expect(recentlyActive({ journal }, now + 5 * 3600000)).toBe(false);
  });

  it('читає десяткову кому та відхиляє сміття', () => {
    expect(parseNumber('32,5', 1000, 2)).toBe(32.5);
    expect(parseNumber('8', 100)).toBe(8);
    for (const bad of ['', '-5', '1e9', 'abc']) expect(parseNumber(bad, 100)).toBeNull();
  });

  it('стартові ваги показує раз на вправу', () => {
    const ids = startWeightItems(view).map((item) => item.ex.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
