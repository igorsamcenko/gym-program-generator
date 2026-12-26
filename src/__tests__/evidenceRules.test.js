import { describe, expect, it, vi, afterEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReserveHelp from '../components/ReserveHelp.jsx';
import {
  MACRO, MUSCLE_CAP, RULES, MIN_WEEKLY_SETS, buildPlan, estimated1RM, isHeavy, isLoadable, loadFor, repsFor, restFor, rirFor, sanitizeProfile, setsFor, targetFor, techMarks, weeklyVolume,
} from '../engine.js';
import { makeProgramSnapshot, makeSharePayload } from '../appState.js';

const GOALS = ['hyper', 'strength', 'fatloss', 'health'];
const LEVELS = ['beg', 'int', 'adv'];
const make = (patch) => buildPlan({ age: 35, level: 'int', goal: 'hyper', days: 3, place: 'gym', timeCap: 75, rules: RULES, ...patch });
const anchor = { weight: 100, reps: 8, rir: 2 };
const exact = (item, week, plan) => loadFor({ ...item, coach: { loadStep: 0.01 } }, week, false, { [item.ex.id]: anchor }, plan);
const loadable = (plan, type) => plan.days.flatMap((day) => day.items).find(({ ex }) => ex.t === type && isLoadable(ex));
afterEach(() => vi.unstubAllGlobals());

describe('правила за звіркою з дослідженнями', () => {
  it('від 65 років: запас від 2, база 8–12, без дроп-сетів і важких підходів', () => {
    for (const goal of GOALS) for (const level of LEVELS) for (const age of [65, 70]) {
      const plan = make({ age, goal, level });
      plan.weeks.forEach((week) => {
        expect(week.heavy || week.test || week.tech).toBeFalsy();
        expect(week.note + week.tag).not.toMatch(/важк(?:ий|а|у) (?:блок|вправ)|один повтор/iu);
        expect(Math.min(week.rb, week.ri)).toBeGreaterThanOrEqual(2);
        plan.days.forEach((day, dayIndex) => {
          expect(techMarks(day, week, plan).size).toBe(0);
          day.items.forEach((item, index) => {
            expect(rirFor(item, week, plan)).toBeGreaterThanOrEqual(2);
            expect(isHeavy(dayIndex, index, week, plan)).toBe(false);
            if (item.ex.t === 'comp' && item.ex.u !== 'time') expect(repsFor(item, goal, week, false, plan)).toBe('8–12');
          });
        });
      });
    }
    expect(make({ age: 64, level: 'adv' }).weeks.some((week) => week.heavy)).toBe(true);
  });

  it('підліток-новачок перші два тижні має до 2 підходів, 8–12 повторів і до 60 % максимуму', () => {
    for (const goal of GOALS) {
      const plan = make({ age: 15, level: 'beg', goal });
      expect(plan.weeks.map((week) => !!week.entry)).toEqual([true, true, false, false, false]);
      plan.weeks.filter((week) => !week.deload).forEach((week) => plan.days.flatMap((day) => day.items).forEach((item) => {
        if (week.entry) {
          expect(setsFor(item, week, plan)).toBeLessThanOrEqual(2);
          if (item.ex.t === 'comp' && item.ex.u !== 'time') expect(repsFor(item, goal, week, false, plan)).toBe('8–12');
        }
        if (isLoadable(item.ex)) expect(exact(item, week, plan) / estimated1RM(anchor)).toBeLessThanOrEqual(week.entry ? 0.601 : 0.8);
      }));
    }
    expect(make({ age: 15, level: 'int' }).weeks.some((week) => week.entry)).toBe(false);
  });

  it('нижній орієнтир росту дорівнює 10 і не перевищує його для жодної групи', () => {
    for (const level of ['int', 'adv']) {
      Object.keys(MUSCLE_CAP).forEach((muscle) => expect(targetFor(level, muscle, false, 'x')[0]).toBeLessThanOrEqual(10));
      expect(targetFor(level, 'chest', false, 'x')[0]).toBe(10);
    }
    expect([targetFor('int', 'chest', false, 'x')[1], targetFor('adv', 'chest', false, 'x')[1]]).toEqual([20, 24]);
  });

  it('кожна група має щонайменше 4 підходи або застосунок каже, що їх бракує', () => {
    for (const goal of GOALS) for (const level of LEVELS) for (const days of [2, 3, 4, 5, 6]) for (const timeCap of [45, 75, 90]) {
      const plan = make({ goal, level, days, timeCap });
      const usual = plan.weeks.find((week) => !week.deload && week.mult >= 1);
      const volume = weeklyVolume(plan, usual).byMuscle;
      Object.keys(MUSCLE_CAP).forEach((muscle) => {
        expect((volume[muscle] || 0) >= MIN_WEEKLY_SETS, `${goal} ${level} ${days} ${timeCap} ${muscle}`).toBe(plan.volumeMinimum[muscle] === undefined);
      });
      expect(plan.volumeOverCap).toEqual({});
      plan.days.forEach((day) => expect(day.overCap).toBe(false));
    }
  });

  it('литки не зникають із програми середнього рівня на 3 дні по 75 хв', () => {
    for (let seed = 0; seed < 11; seed++) {
      expect(make({ seed }).days.some((day) => day.items.some(({ ex }) => ex.m === 'calves')), `варіант ${seed}`).toBe(true);
    }
  });

  it('два легкі тижні ніколи не йдуть поспіль, зокрема під час повтору програми', () => {
    LEVELS.forEach((level) => {
      const twice = [...MACRO[level], ...MACRO[level]];
      twice.slice(1).forEach((week, index) => expect(!!week.deload && !!twice[index].deload).toBe(false));
    });
  });

  it('розвантаження легше приблизно на чверть і в тексті, і в розрахунку', () => {
    for (const level of LEVELS) for (const type of ['comp', 'iso']) {
      const plan = make({ level }), item = loadable(plan, type);
      const usual = plan.weeks.find((week) => !week.deload && week.mult === 1), light = plan.weeks.at(-1);
      const drop = 1 - exact(item, light, plan) / exact(item, usual, plan);
      expect(drop).toBeGreaterThan(0.2);
      expect(drop).toBeLessThan(0.28);
      expect(light.load).toBe(0.75);
      expect(plan.weeks.map((week) => week.note).join(' ')).not.toMatch(/40 %|60–65 %/u);
    }
  });

  it('паузи: зниження ваги 60–90 с в ізоляції, сила новачка 2–3 хв у базі', () => {
    const rest = (plan, type) => restFor(plan.days.flatMap((day) => day.items).find(({ ex }) => ex.t === type), plan, false);
    expect(rest(make({ goal: 'fatloss' }), 'iso')).toBe('60–90 с');
    expect(rest(make({ goal: 'strength', level: 'beg' }), 'comp')).toBe('2–3 хв');
    expect(rest(make({ goal: 'strength' }), 'comp')).toBe('3–4 хв');
  });

  it('пояснення запасу каже про похибку, а перевірку до відмови показує лише там, де дозволено', () => {
    const html = (check) => renderToStaticMarkup(createElement(ReserveHelp, { check }));
    expect(html(false)).toContain('помилитися на один повтор');
    expect(html(false)).not.toContain('Як перевірити себе');
    expect(html(true)).toContain('Як перевірити себе');
  });
});

describe('програми, створені раніше', () => {
  it('версія правил переживає копію й посилання, а стара програма її не отримує', () => {
    for (let version = 2; version <= RULES; version += 1) expect(sanitizeProfile({ rules: version }).rules).toBe(version);
    expect('rules' in sanitizeProfile({ level: 'int' })).toBe(false);
    expect('rules' in sanitizeProfile({ rules: 99 })).toBe(false);
    expect(makeProgramSnapshot({ profile: { rules: RULES } }).profile.rules).toBe(RULES);
    expect(makeSharePayload({ profile: { rules: RULES } }).profile.rules).toBe(RULES);
  });

  it('стара програма зберігає паузи й кількість тижнів, від яких залежить журнал', () => {
    const old = make({ goal: 'fatloss', rules: undefined });
    expect(restFor(old.days.flatMap((day) => day.items).find(({ ex }) => ex.t === 'iso'), old, false)).toBe('45–75 с');
    expect(LEVELS.map((level) => make({ level, rules: undefined }).weeks.length)).toEqual([5, 7, 11]);
  });
});
