import { describe, it, expect } from 'vitest';
import { decodeSharePayload, encodeSharePayload, makeSharePayload, shareSummary } from '../appState.js';

const state = {
  profile: { age: 52, sex: 'f', limits: ['lowback'], avoid: ['floor'], goal: 'health' },
  anchors: { db_row: { weight: 18, reps: 10, rir: 2 } },
  swaps: {},
  coachEdits: {
    prescriptions: { '0:db_row': { sets: 3, load: 20, fixedLoad: true }, '0:goblet': { load: 16 } },
    customExercises: [{ id: 'c1', day: 0, name: 'Моя тяга', load: 12 }],
  },
};

describe('посилання на програму', () => {
  it('за замовчуванням передає те саме, що й раніше', () => {
    const payload = makeSharePayload(state);
    expect(payload.profile.sex).toBe('f');
    expect(payload.anchors.db_row.weight).toBe(18);
    expect(payload.coachEdits.prescriptions['0:db_row']).toMatchObject({ sets: 3, load: 20, fixedLoad: true });
  });

  it('прибирає всі робочі ваги, але зберігає решту правок тренера', () => {
    const payload = decodeSharePayload(encodeSharePayload(makeSharePayload(state, { weights: false })));
    expect(payload.anchors).toEqual({});
    expect(payload.coachEdits.prescriptions).toEqual({ '0:db_row': { sets: 3 } });
    expect(payload.coachEdits.customExercises[0]).not.toHaveProperty('load');
    expect(payload.coachEdits.customExercises[0].name).toBe('Моя тяга');
    expect(JSON.stringify(payload)).not.toMatch(/"load"|"weight"/);
  });

  it('може не передавати стать, але ніколи не прибирає вік і обмеження', () => {
    const payload = makeSharePayload(state, { weights: false, sex: false });
    expect(payload.profile).toMatchObject({ sex: 'x', age: 52, limits: ['lowback'], avoid: ['floor'] });
  });

  it('рахує, що саме потрапить у посилання', () => {
    expect(shareSummary(state)).toEqual({ weights: 4, sex: true, limits: 2 });
    expect(shareSummary(state, { weights: false, sex: false })).toEqual({ weights: 0, sex: false, limits: 2 });
  });
});
