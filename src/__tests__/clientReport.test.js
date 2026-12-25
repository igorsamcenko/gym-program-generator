import { describe, expect, it } from 'vitest';
import { START_PROFILE } from '../appState.js';
import { applyReport, decodeReport, encodeReport, makeReport, reportConflicts } from '../clientReport.js';
import { programView } from '../clientStore.js';
import { anchorsAfterEdit, sessionSnapshot } from '../journalSession.js';

const coach = { profile: { ...START_PROFILE, age: 30, timeCap: 60 }, clientName: 'Клієнт А', built: true, anchors: {}, swaps: {}, journal: {}, history: [], autoAdjust: true };
const view = programView(coach);
const items = view.days[0].items;
const make = (completedAt, { weight = 40, pain, day = 0 } = {}) => {
  const exercises = view.days[day].items.map((item) => ({ exerciseId: item.ex.id, name: item.ex.n, sets: [{ weight, reps: 10, rir: 2 }], ...(pain ? { pain } : {}) }));
  return sessionSnapshot({ exercises, completedSets: exercises.length, plannedSets: 17, week: 0, day, dayName: 'A', goal: 'hyper', sessionLog: { readiness: 4, note: 'Особисте' }, completedAt });
};
const one = make('2026-12-20T10:00:00.000Z');
const journal = { 'session:0:0': { done: true, sessionId: one.id }, [`0:0:${items[0].ex.id}`]: { note: 'Коліно ок' } };
const roundTrip = (report) => decodeReport(encodeReport(report));

describe('звіт клієнта', () => {
  it('несе сесію й нотатки, але не анкету та ім’я', () => {
    const report = roundTrip(makeReport({ ref: 'client-1', sessions: [one], journal }));
    expect(report.ref).toBe('client-1');
    expect(report.sessions[0].notes).toEqual({ [items[0].ex.id]: 'Коліно ок' });
    expect(JSON.stringify(report)).not.toMatch(/"profile"|"clientName"|"age"/);
    expect(JSON.stringify(makeReport({ sessions: [one], journal }, { notes: false }))).not.toMatch(/Особисте|Коліно/);
  });

  it('відхиляє чужі й порожні посилання', () => {
    expect(() => decodeReport('invalid!')).toThrow();
    expect(() => decodeReport(encodeReport({ profile: {} }))).toThrow(/немає завершеного/);
    expect(() => decodeReport(encodeReport({ kind: 'training-report', sessions: [{ completedAt: 'x', exercises: [] }] }))).toThrow();
  });

  it('додає тренування до журналу, історії та робочих ваг лише один раз', () => {
    const report = roundTrip(makeReport({ sessions: [one], journal }));
    const first = applyReport(coach, report, { view });
    expect(first).toMatchObject({ added: 1, updated: 0 });
    expect(first.state.history).toHaveLength(1);
    expect(first.state.journal['session:0:0']).toMatchObject({ done: true, sessionId: one.id, readiness: 4 });
    expect(first.state.journal[`0:0:${items[0].ex.id}`]).toMatchObject({ done: true, note: 'Коліно ок', sets: [{ weight: 40, reps: 10, rir: 2 }] });
    expect(first.state.anchors[items[0].ex.id]).toEqual({ weight: 40, reps: 10, rir: 2, next: { weight: 40, low: 6, high: 10, rir: 3 } });
    const again = applyReport(first.state, report, { view });
    expect(again).toMatchObject({ added: 0, unchanged: 1 });
    expect(again.state.history).toHaveLength(1);
  });

  it('виправлений звіт замінює попередній', () => {
    const first = applyReport(coach, roundTrip(makeReport({ sessions: [one] })), { view });
    const fixed = { ...make(one.completedAt, { weight: 30 }) };
    const next = applyReport(first.state, roundTrip(makeReport({ sessions: [fixed] })), { view });
    expect(next).toMatchObject({ added: 0, updated: 1 });
    expect(next.state.history).toHaveLength(1);
    expect(next.state.anchors[items[0].ex.id].weight).toBe(30);
  });

  it('не затирає запис тренера без згоди', () => {
    const own = make('2026-12-20T12:00:00.000Z', { weight: 50 });
    const state = { ...coach, history: [own], journal: { 'session:0:0': { done: true, sessionId: own.id } } };
    const report = roundTrip(makeReport({ sessions: [one] }));
    expect(reportConflicts(state, report, view)).toHaveLength(1);
    expect(applyReport(state, report, { view })).toMatchObject({ added: 0, skipped: 1 });
    const replaced = applyReport(state, report, { view, replace: true });
    expect(replaced.state.history.map((item) => item.id)).toEqual([one.id]);
  });

  it('чужу програму записує лише в історію', () => {
    const other = { ...one, exercises: one.exercises.map((exercise, index) => ({ ...exercise, exerciseId: 'zzz' + index })) };
    const result = applyReport(coach, roundTrip(makeReport({ sessions: [other] })), { view });
    expect(result.state.history).toHaveLength(1);
    expect(result.state.journal).toEqual({});
  });

  it('біль у звіті планує полегшення, а полегшена сесія не змінює робочі ваги', () => {
    const pain = applyReport(coach, roundTrip(makeReport({ sessions: [make('2026-12-20T10:00:00.000Z', { pain: 5 })] })), { view });
    expect(pain.state.pendingAdaptation).toMatchObject({ week: null, decision: { level: 'reduce' } });
    expect(pain.state.anchors).toEqual({});
    const light = applyReport(coach, roundTrip(makeReport({ sessions: [one], isLight: () => true })), { view });
    expect(light.state.anchors).toEqual({});
  });

  it('після видалення помилкового підходу повертає вагу з попередньої сесії', () => {
    const exercise = (weight) => [{ exerciseId: 'a', name: 'А', sets: weight ? [{ weight, reps: 8, rir: 2 }] : [] }];
    const anchors = { a: { weight: 800, reps: 8, rir: 2 }, b: 40 };
    expect(anchorsAfterEdit(anchors, { exercises: exercise(800) }, exercise(0), [{ exercises: exercise(75) }])).toEqual({ a: { weight: 75, reps: 8, rir: 2 }, b: 40 });
    expect(anchorsAfterEdit(anchors, { exercises: exercise(800) }, exercise(0))).toEqual({ b: 40 });
    expect(anchorsAfterEdit(anchors, { exercises: exercise(800) }, exercise(80)).a.weight).toBe(80);
  });
});
