import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, MACRO, RULES, buildPlan, loadFor, nextStep, repsFor, rirFor, sessionMinutes, setsFor, weeklyVolume, MIN_WEEKLY_SETS } from '../engine.js';
import { packProgram, restorePlan } from '../savedProgram.js';
import { keepProgram, openWorkspace, packState, programView } from '../clientStore.js';
import { decodeSharePayload, encodeSharePayload, makeProgramSnapshot, makeSharePayload, diffProgramSnapshots } from '../appState.js';
import { blockFinished, pairStep, sessionPrescription, startWeightItems } from '../sessionFlow.js';
import { anchorsFromSession, sessionTargets } from '../journalSession.js';
import { cleanAnchors } from '../appState.js';
import { sanitizeHistory } from '../journalAnalytics.ts';

const profile = (patch = {}) => ({ ...DEFAULT_PROFILE, age: 35, place: 'gym', rules: RULES, ...patch });
const shape = (plan) => plan.days.map((day) => day.items.map((item) => [item.ex.id, item.base, item.max || 0, item.pair || 0]));
const PROFILES = ['beg', 'int', 'adv'].flatMap((level) => [2, 3, 4, 5, 6].flatMap((days) => [45, 60, 75, 90].map((timeCap) => profile({ level, days, timeCap, weekdays: undefined }))));

describe('готова програма зберігається, а не складається щоразу заново', () => {
  it('після запису й читання програма та сама', () => {
    [...PROFILES, profile({ rules: 2 }), profile({ rules: undefined, age: 68 }), profile({ place: 'home', homeEquipment: ['dumbbell', 'band'] }), profile({ goal: 'strength', focus: 'width' })].forEach((source) => {
      const plan = buildPlan(source), back = restorePlan(source, JSON.parse(JSON.stringify(packProgram(plan))));
      expect(shape(back)).toEqual(shape(plan));
      expect(back.weeks.map((week) => [week.mult, week.rb, week.ri, week.heavy, !!week.deload, week.tag])).toEqual(plan.weeks.map((week) => [week.mult, week.rb, week.ri, week.heavy, !!week.deload, week.tag]));
      back.days.forEach((day, di) => day.items.forEach((item, i) => back.weeks.forEach((week, wi) =>
        expect(setsFor(item, week, back, false)).toBe(setsFor(plan.days[di].items[i], plan.weeks[wi], plan, false)))));
    });
  });

  it('збережений склад переважає над тим, що склав би застосунок зараз', () => {
    const source = profile(), saved = packProgram(buildPlan(source));
    saved.days[0].items.reverse();
    saved.days[0].items[0][1] = 3;
    const state = { ...packState({ profile: source, built: true, program: saved }) };
    expect(shape(programView(state))[0]).toEqual(saved.days[0].items);
    const shared = decodeSharePayload(encodeSharePayload(makeSharePayload({ profile: source, program: saved })));
    expect(shape(restorePlan(shared.profile, shared.program))[0]).toEqual(saved.days[0].items);
  });

  it('інша анкета або зіпсований запис дають нову програму', () => {
    const source = profile(), saved = packProgram(buildPlan(source));
    saved.days[0].items.reverse();
    const fresh = shape(buildPlan(profile({ days: 4, weekdays: undefined })));
    expect(shape(restorePlan(profile({ days: 4, weekdays: undefined }), saved))).toEqual(fresh);
    [null, {}, { ...saved, days: 'x' }, { ...saved, days: [{ name: '', items: [['немає-такої', 2, 0, 0]] }, saved.days[1], saved.days[2]] }].forEach((broken) =>
      expect(shape(restorePlan(source, broken))).toEqual(shape(buildPlan(source))));
    expect(shape(restorePlan({ ...source, fatigue: true, sex: 'x', weekdays: [1, 3, 5] }, saved))[0]).toEqual(saved.days[0].items);
  });

  it('старі записи отримують програму під час відкриття, а порівняння версій її не показує', () => {
    const old = { profile: profile({ rules: 2 }), built: true, clientName: 'Клієнт А' };
    expect(keepProgram(old).program.days).toHaveLength(3);
    const { clients, live } = openWorkspace({ ...old, clientId: 'a', clients: [{ id: 'a', name: 'Клієнт А', savedAt: new Date().toISOString(), state: old }] });
    expect(live.program).toEqual(clients[0].state.program);
    expect(diffProgramSnapshots(makeProgramSnapshot(old), makeProgramSnapshot(live))).toEqual([]);
  });
});

describe('правила 3: час, порядок і пари', () => {
  const clash = (day) => day.items.some((item, index) => index && item.ex.t === 'comp' && day.items[index - 1].ex.t === 'comp' && item.ex.m === day.items[index - 1].ex.m);
  it('жодне тренування не довше за обраний час', () => {
    PROFILES.forEach((source) => {
      const plan = buildPlan(source);
      plan.days.forEach((day, index) => plan.weeks.forEach((week) => expect(sessionMinutes(day, week, plan, index)).toBeLessThanOrEqual(source.timeCap)));
    });
  });

  it('за 75 хвилин майже в усіх програмах кожна група має 4 підходи, а за тих самих умов раніше бракувало', () => {
    const thin = (rules) => PROFILES.filter((source) => source.timeCap === 75).filter((source) => {
      const plan = buildPlan({ ...source, rules });
      const usual = plan.weeks.find((week) => !week.deload && !week.entry && week.mult >= 1);
      return Object.values(weeklyVolume(plan, usual).byMuscle).some((value) => value < MIN_WEEKLY_SETS);
    }).length;
    expect(thin(RULES)).toBeLessThanOrEqual(1);
    expect(thin(2)).toBeGreaterThan(thin(RULES));
  });

  it('дві базові вправи на ту саму групу не стоять поспіль, якщо їх є чим розділити', () => {
    const days = PROFILES.flatMap((source) => buildPlan(source).days);
    expect(days.filter(clash).length / days.length).toBeLessThan(0.03);
  });

  it('у пари стають лише ізоляційні вправи на різні групи', () => {
    const pairs = PROFILES.flatMap((source) => buildPlan(source).days).flatMap((day) => day.items.flatMap((item, index) =>
      (item.pair && day.items[index + 1]?.pair === item.pair ? [[item, day.items[index + 1]]] : [])));
    expect(pairs.length).toBeGreaterThan(5);
    pairs.forEach(([a, b]) => { expect([a.ex.t, b.ex.t]).toEqual(['iso', 'iso']); expect(a.ex.m).not.toBe(b.ex.m); });
    [profile({ age: 68, timeCap: 45 }), profile({ age: 16, timeCap: 45 }), profile({ balance: 'support', timeCap: 45 })].forEach((source) =>
      expect(buildPlan(source).days.flatMap((day) => day.items).some((item) => item.pair)).toBe(false));
  });

  it('у парі пауза йде після обох вправ', () => {
    const rows = [{ id: 'a', sets: 3, item: { pair: 1 } }, { id: 'b', sets: 2, item: { pair: 1 } }, { id: 'c', sets: 2, item: {} }];
    const log = (n) => ({ sets: Array.from({ length: n }, () => ({ reps: 10 })) });
    expect(pairStep(rows, { a: log(1) }, 0)).toEqual({ to: 1, rest: false });
    expect(pairStep(rows, { a: log(1), b: log(1) }, 1)).toEqual({ to: 0, rest: true });
    expect(pairStep(rows, { a: log(3), b: log(2) }, 0)).toEqual({ to: 0, rest: true });
    expect(pairStep(rows, { c: log(1) }, 2)).toEqual({ to: 2, rest: true });
  });
});

describe('правила 3: повтори й обережніший вибір', () => {
  it('вправи з вагою тіла та еспандером ідуть майже до відмови в ширшому діапазоні', () => {
    const plan = buildPlan(profile({ place: 'home', homeEquipment: ['band'], level: 'int' })), week = plan.weeks[1];
    plan.days.flatMap((day) => day.items).filter((item) => item.ex.u !== 'time').forEach((item) => {
      expect(repsFor(item, 'hyper', week, false, plan)).toBe(item.ex.t === 'comp' ? '8–25' : '12–25');
      expect(rirFor(item, week, plan)).toBeLessThanOrEqual(2);
    });
  });

  it('за чутливих зон і після 65 років програма бере обережніші варіанти', () => {
    const ids = (patch) => ['beg', 'int', 'adv'].flatMap((level) => [2, 3, 4, 5].flatMap((days) => [0, 1, 2].map((seed) => buildPlan(profile({ level, days, seed, weekdays: undefined, ...patch })))));
    ids({ limits: ['knee'] }).flatMap((plan) => plan.days.flatMap((day) => day.items)).forEach(({ ex }) => expect(['goblet', 'hack_squat']).not.toContain(ex.id));
    ids({ limits: ['lowback'] }).flatMap((plan) => plan.days.flatMap((day) => day.items)).forEach(({ ex }) => expect(ex.id).not.toBe('hyperext'));
    ids({ age: 68 }).flatMap((plan) => plan.days.flatMap((day) => day.items)).forEach(({ ex }) => expect(ex.id).not.toBe('weighted_dips'));
  });

  it('важкі 3–6 повторів лише там, де їх обмежує сила', () => {
    const plan = buildPlan(profile({ goal: 'strength', level: 'adv' })), week = plan.weeks[1];
    plan.days.flatMap((day) => day.items).filter(({ ex }) => ex.t === 'comp' && (ex.p === 'lunge' || ex.eq === 'dumbbell'))
      .forEach((item) => expect(repsFor(item, 'strength', week, false, plan)).toBe('6–10'));
  });
});

describe('додаткова вага в підтягуваннях і на брусах', () => {
  const plan = buildPlan(profile({ level: 'adv', days: 4, weekdays: undefined }));
  const item = { base: 3, ex: { id: 'pullup', eq: 'pullupbar', t: 'comp', m: 'back', p: 'v_pull' } }, week = MACRO.adv[1];
  const view = { ...plan, weeks: [week, week], days: [{ name: 'А', items: [item], heavyA: -1, heavyB: -1 }] };
  const sets = (weight, reps) => Array.from({ length: setsFor(item, week, view, false) }, () => ({ ...(weight ? { weight } : {}), reps, rir: 3 }));
  it('без ваги на поясі порожнє поле означає нуль, а далі додається 2,5 кг', () => {
    expect(nextStep(sets(0, 10), { item, week, heavy: false, plan: view })).toMatchObject({ kind: 'up', weight: 2.5 });
    const targets = sessionTargets(view, 0, 0);
    const anchors = cleanAnchors(anchorsFromSession({}, [{ exerciseId: 'pullup', sets: sets(0, 10) }], false, targets));
    expect(loadFor(item, week, false, anchors, view)).toBe(2.5);
    expect(anchorsFromSession(anchors, [{ exerciseId: 'pullup', sets: sets(2.5, 4) }], false, targets)).toEqual({});
    expect(anchorsFromSession({}, [{ exerciseId: 'pullup', sets: sets(0, 7) }], false, targets)).toEqual({});
  });
  it('стартової ваги для них не питають, а в журналі поле є', () => {
    expect(startWeightItems(view)).toEqual([]);
    expect(sessionPrescription({ view, weekIndex: 0, day: 0, anchors: {} })[0]).toMatchObject({ loadable: true, added: true });
  });
});

describe('новий блок і довга історія', () => {
  it('блок завершено після останнього тренування', () => {
    expect(blockFinished({ 'session:4:1': { done: true } }, 5, 3)).toBe(false);
    expect(blockFinished({ 'session:4:2': { done: true } }, 5, 3)).toBe(true);
    expect(blockFinished({ 'session:4:1': { done: true } }, 5, 3, (day) => day === 2)).toBe(true);
  });
  it('історія не обрізається на двохсотому тренуванні', () => {
    const at = (index) => new Date(Date.UTC(2024, 0, 1 + index)).toISOString();
    expect(sanitizeHistory(Array.from({ length: 450 }, (_, index) => ({ completedAt: at(index), exercises: [] })))).toHaveLength(450);
  });
});
