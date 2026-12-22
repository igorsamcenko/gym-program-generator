import { describe, expect, it } from 'vitest';
import { EX } from '../data/exercises.js';
import { buildPlan, DEFAULT_PROFILE, isAutoSelectable, isExerciseAllowed } from '../engine.js';
import { isLoadable } from '../prescription.js';

// Каталог має складатися з рухів, які людина зробить удома зі звичайним інвентарем
// або в типовому залі. Ці тести фіксують заміни маловідомих і рідкісних вправ.
const byId = (id) => EX.find((exercise) => exercise.id === id);
const profile = (overrides = {}) => ({
  ...DEFAULT_PROFILE, age: 39, level: 'int', mode: 'auto', place: 'gym', bar: true,
  priority: [], limits: [], avoid: [], customDays: [], ...overrides,
});
const planIds = (p) => buildPlan(p).days.flatMap((day) => day.items.map((item) => item.ex.id));

describe('звичні вправи замість маловідомих', () => {
  it('прибирає рідкісні або маловідомі варіанти', () => {
    ['bw_lat_hold', 'band_calf', 'machine_pullover'].forEach((id) => expect(byId(id), id).toBeUndefined());
  });

  it('махи в сторони з пляшками не потребують інвентарю', () => {
    const raise = byId('bottle_lat_raise');
    expect(raise.p).toBe('side_delt');
    expect(raise.u).toBeUndefined();
    expect(isExerciseAllowed(raise, profile({ place: 'home', homeEquipment: [], level: 'beg' }))).toBe(true);
  });

  it('розгинання ноги з резинкою на стільці не потребує анкера', () => {
    const ext = byId('band_leg_ext');
    expect(ext.needs).toBeUndefined();
    expect(isExerciseAllowed(ext, profile({ place: 'home', homeEquipment: ['band'] }))).toBe(true);
  });

  it('підтягування зворотним хватом потребують лише турніка й базової підготовки', () => {
    const chinup = byId('chinup');
    expect(chinup.p).toBe('biceps');
    const home = profile({ place: 'home', homeEquipment: ['pullupbar'] });
    expect(isExerciseAllowed(chinup, home)).toBe(true);
    expect(isExerciseAllowed(chinup, { ...home, level: 'beg' })).toBe(false);
    expect(isExerciseAllowed(chinup, { ...home, limits: ['shoulder'] })).toBe(false);
    expect(isExerciseAllowed(chinup, { ...home, avoid: ['pullups'] })).toBe(false);
    expect(isLoadable(chinup)).toBe(false);
  });

  it('віджимання на брусах вагою тіла доступні з базовою підготовкою, а не лише просунутим', () => {
    const dips = byId('dips');
    const gym = profile();
    expect(isAutoSelectable(dips, gym)).toBe(true);
    expect(isExerciseAllowed(dips, { ...gym, level: 'beg' })).toBe(false);
    expect(isExerciseAllowed(dips, { ...gym, limits: ['shoulder'] })).toBe(false);
    expect(isExerciseAllowed(dips, { ...gym, avoid: ['dips'] })).toBe(false);
    expect(isExerciseAllowed(dips, { ...gym, balance: 'support' })).toBe(false);
    expect(isExerciseAllowed(dips, profile({ place: 'home', homeEquipment: ['dumbbell', 'pullupbar'] }))).toBe(false);
    expect(isLoadable(dips)).toBe(false);
    expect(isAutoSelectable(byId('weighted_dips'), gym)).toBe(false);
  });

  it('скручування й ролик для преса поважають виключення підлоги та обмеження для попереку', () => {
    const crunch = byId('crunch');
    const wheel = byId('ab_wheel');
    expect(isExerciseAllowed(crunch, profile({ place: 'home', homeEquipment: [], level: 'beg' }))).toBe(true);
    expect(isExerciseAllowed(crunch, profile({ avoid: ['floor'] }))).toBe(false);
    expect(isExerciseAllowed(wheel, profile())).toBe(true);
    expect(isExerciseAllowed(wheel, profile({ place: 'home', homeEquipment: ['dumbbell', 'band', 'pullupbar'] }))).toBe(false);
    expect(isExerciseAllowed(wheel, profile({ limits: ['lowback'] }))).toBe(false);
    expect(isExerciseAllowed(wheel, profile({ avoid: ['floor'] }))).toBe(false);
    expect(isExerciseAllowed(wheel, profile({ level: 'beg' }))).toBe(false);
  });

  it('назви без англійських термінів', () => {
    EX.forEach((exercise) => expect(exercise.n, exercise.id).not.toMatch(/[A-Za-z]{3,}/));
  });
});

describe('у залі програма складається із залових вправ', () => {
  const homeOnlyInGym = new Set(['bw_squat', 'band_squat', 'glute_bridge', 'band_face_pull', 'band_abduct', 'bw_sl_rdl',
    'slider_rollout', 'bottle_lat_raise', 'band_leg_ext', 'band_row', 'band_row_chair', 'band_ohp', 'band_curl']);

  it('початківець у залі не отримує домашніх варіантів, коли є тренажер чи вільна вага', () => {
    for (const goal of ['hyper', 'strength', 'fatloss', 'health']) for (const days of [2, 3, 4, 5]) for (const age of [16, 39, 67]) {
      const ids = planIds(profile({ level: 'beg', goal, days, age }));
      ids.forEach((id) => expect(homeOnlyInGym.has(id), `${goal}/${days}/${age}: ${id}`).toBe(false));
    }
  });

  it('у залі розкочування на рушнику поступається ролику для преса', () => {
    for (const goal of ['hyper', 'strength', 'fatloss']) for (const days of [2, 3, 4, 5]) for (let seed = 0; seed < 3; seed++) {
      expect(planIds(profile({ level: 'adv', goal, days, seed })), `${goal}/${days}`).not.toContain('slider_rollout');
    }
  });

  it('зведення в кросовері або «метелик» потрапляють у залові програми', () => {
    const seen = new Set();
    for (const level of ['beg', 'int', 'adv']) for (const days of [2, 3, 4, 5, 6]) for (let seed = 0; seed < 4; seed++) {
      planIds(profile({ level, days, seed })).forEach((id) => seen.add(id));
    }
    expect(seen.has('cable_fly') || seen.has('pec_deck')).toBe(true);
    expect(seen.has('straight_arm')).toBe(true);
  });
});
