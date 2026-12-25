import { describe, expect, it } from 'vitest';
import * as engine from '../engine.js';
import * as flow from '../sessionFlow.js';
import * as journalSession from '../journalSession.js';
import { START_PROFILE, cleanAnchors, cleanJournal, journalKey } from '../appState.js';
import { reviewPlan } from '../planReview.js';
import { reviewSummary } from '../components/PlanReview.jsx';
import { archiveJournal, programView } from '../clientStore.js';

const { RULES, buildPlan, isHeavy, isLoadable, loadFor, progressionSuggestion, repsFor, rirFor, setsFor } = engine;
const make = (patch) => buildPlan({ ...START_PROFILE, age: 35, level: 'int', goal: 'hyper', days: 3, place: 'gym', timeCap: 75, rules: RULES, ...patch });
const START_WEIGHT = { barbell: 80, dumbbell: 20, machine: 50, cable: 50, dipstation: 50, pullupbar: 10 };

// Одна вправа одного дня: що записала людина, що їй порадили і що стоятиме в плані.
function outcome(plan, weekIndex, day, item, index, weight, reps, reserve) {
  const week = plan.weeks[weekIndex], heavy = isHeavy(day, index, week, plan), rir = reserve ?? rirFor(item, week, plan), id = item.ex.id;
  const log = { sets: Array.from({ length: setsFor(item, week, plan, heavy) }, () => ({ weight, reps, rir })) };
  const targets = journalSession.sessionTargets?.(plan, weekIndex, day);
  const anchors = journalSession.anchorsFromSession({}, [{ exerciseId: id, sets: log.sets }], false, targets);
  const upcoming = journalSession.upcomingLoad?.({ view: plan, weekIndex, day, id, log, anchors: {} });
  const next = plan.weeks[weekIndex + 1];
  return { text: progressionSuggestion(log, item, week, plan, heavy, upcoming), load: loadFor(item, next, isHeavy(day, index, next, plan), anchors, plan), upcoming, anchors };
}
const eachLift = (plan, run) => plan.days.forEach((entry, day) => entry.items.forEach((item, index) => {
  if (isLoadable(item.ex) && item.ex.u !== 'time') run(item, index, day);
}));

describe('порада й планова вага - одне рішення', () => {
  it('жодна порада не розходиться з вагою наступного тижня', () => {
    let up = 0, keep = 0;
    for (const level of ['beg', 'int', 'adv']) for (const goal of ['hyper', 'strength', 'fatloss', 'health']) {
      const plan = make({ level, goal, timeCap: 90 });
      eachLift(plan, (item, index, day) => plan.weeks.slice(0, -1).forEach((week, w) => {
        const next = plan.weeks[w + 1];
        if (week.deload || next.deload || isHeavy(day, index, week, plan) || isHeavy(day, index, next, plan)) return;
        const [low, high] = repsFor(item, goal, week, false, plan).match(/\d+/gu).map(Number), weight = START_WEIGHT[item.ex.eq];
        for (let reps = low; reps <= high; reps += 1) {
          const { text, load } = outcome(plan, w, day, item, index, weight, reps);
          const added = text.match(/час додати ([\d,]+) кг/u);
          if (added) up += 1; else keep += 1;
          expect(load, `${item.ex.n} ${weight}×${reps}: ${text}`).toBe(weight + (added ? Number(added[1].replace(',', '.')) : 0));
        }
      }));
    }
    expect(up).toBeGreaterThan(100);
    expect(keep).toBeGreaterThan(100);
  });

  it('завеликий крок просить конкретні повтори, і після них вага справді зростає', () => {
    const plan = make({}), found = [];
    eachLift(plan, (item, index, day) => { if (item.ex.eq === 'machine' && item.ex.t === 'comp') found.push([item, index, day]); });
    const [item, index, day] = found[0];
    const first = outcome(plan, 1, day, item, index, 40, 10);
    expect(first.text).toContain('крок завеликий');
    expect(first.load).toBe(40);
    const { reps } = first.anchors[item.ex.id].next;
    expect(first.text).toContain(`по ${reps} повторів`);
    expect(outcome(plan, 1, day, item, index, 40, reps).load).toBe(45);
  });

  it('помітно завелика вага знижується, а різниця в один повтор ні', () => {
    const plan = make({}), item = plan.days[0].items.find(({ ex }) => ex.t === 'comp' && isLoadable(ex)), index = plan.days[0].items.indexOf(item);
    const weight = START_WEIGHT[item.ex.eq];
    expect(outcome(plan, 1, 0, item, index, weight, 6, 2).load).toBe(weight);
    const heavy = outcome(plan, 1, 0, item, index, weight, 4, 0);
    expect(heavy.load).toBeLessThan(weight);
    expect(heavy.text).toContain('Вага поки завелика');
    expect(heavy.text).toContain(String(heavy.load).replace('.', ','));
  });

  it('перед розвантаженням порада називає легшу вагу, а після нього повертає набрану', () => {
    const plan = make({ level: 'adv' }), deload = plan.weeks.findIndex((week) => week.deload);
    eachLift(plan, (item, index, day) => {
      if (isHeavy(day, index, plan.weeks[deload - 1], plan)) return;
      const range = repsFor(item, 'hyper', plan.weeks[deload - 1], false, plan), high = Number(range.match(/\d+/gu).at(-1));
      const { anchors, upcoming, text } = outcome(plan, deload - 1, day, item, index, START_WEIGHT[item.ex.eq], high);
      const { weight } = anchors[item.ex.id].next;
      expect(upcoming.deload).toBe(true);
      expect(upcoming.load).toBeLessThan(weight);
      expect(text).toContain('розвантажувальне');
      expect(loadFor(item, plan.weeks[deload + 1], isHeavy(day, index, plan.weeks[deload + 1], plan), anchors, plan)).toBe(weight);
    });
  });

  it('рішення переживає збереження, а старі робочі ваги відкриваються без змін', () => {
    const next = { weight: 55, low: 6, high: 10, rir: 3 };
    expect(cleanAnchors({ a: { weight: 50, reps: 10, rir: 3, next } }).a.next).toEqual(next);
    expect(cleanAnchors({ a: { weight: 50, reps: 10, rir: 3, next: { weight: 'x' } }, b: '40' })).toEqual({ a: { weight: 50, reps: 10, rir: 3 }, b: 40 });
    const plan = make({}), item = plan.days[0].items.find(({ ex }) => isLoadable(ex));
    expect(loadFor(item, plan.weeks[1], false, { [item.ex.id]: { weight: 50, reps: 8, rir: 2 } }, plan)).toBeGreaterThan(0);
  });
});

describe('заміна вправи посеред тренування', () => {
  const state = { profile: { ...START_PROFILE, age: 35, days: 3, timeCap: 75 }, built: true };
  const view = programView(state), plan = buildPlan(view.profile);
  const at = plan.days[0].items.findIndex((_, index) => flow.swapOptions?.({ view, plan, day: 0, index }).length);
  const index = Math.max(0, at), old = plan.days[0].items[index].ex.id;
  const written = { [journalKey(0, 0, old)]: { sets: [{ weight: 40, reps: 8, rir: 2 }] } };

  it('підходи вправи, якої вже немає в плані, лишаються в тренуванні', () => {
    const items = view.days[0].items.filter((item) => item.ex.id !== old);
    const exercises = journalSession.sessionExercises({ items, journal: written, week: 0, day: 0 });
    expect(exercises.find((item) => item.exerciseId === old)?.sets).toEqual([{ weight: 40, reps: 8, rir: 2 }]);
    const without = { ...view, days: view.days.map((day, i) => (i ? day : { ...day, items })) };
    expect(flow.sessionProgress({ view: without, weekIndex: 0, day: 0, journal: written }).logged).toBe(1);
  });

  it('заміна на сьогодні діє лише на цей день і віддає новій вправі решту підходів', () => {
    const replacement = flow.swapOptions({ view, plan, day: 0, index })[0];
    const journal = cleanJournal({ ...written, 'session:0:0': { swaps: { [old]: [replacement.id] } } });
    const today = flow.sessionView({ view, plan, swaps: {}, coachEdits: {}, journal, week: 0, day: 0 });
    const planned = setsFor(view.days[0].items[index], view.weeks[0], view, isHeavy(0, index, view.weeks[0], view));
    expect(today.days[0].items[index].ex.id).toBe(replacement.id);
    expect(flow.sessionPrescription({ view: today, weekIndex: 0, day: 0, anchors: {} })[index].sets).toBe(Math.max(1, planned - 1));
    expect(flow.sessionView({ view, plan, swaps: {}, coachEdits: {}, journal, week: 1, day: 0 })).toBe(view);
    const before = flow.sessionProgress({ view, weekIndex: 0, day: 0, journal: written }), after = flow.sessionProgress({ view: today, weekIndex: 0, day: 0, journal });
    expect(after.logged).toBe(before.logged);
    expect(after.planned).toBe(before.planned);
  });

  it('можна повернути вправу з програми', () => {
    const replacement = flow.swapOptions({ view, plan, day: 0, index })[0];
    const journal = { ...written, 'session:0:0': { swaps: { [old]: [replacement.id, old] } } };
    const item = flow.sessionView({ view, plan, swaps: {}, coachEdits: {}, journal, week: 0, day: 0 }).days[0].items[index];
    expect(item.ex.id).toBe(old);
    expect(item.setsBefore).toBe(0);
  });

  it('архів старої програми теж не губить таких підходів', () => {
    const { history } = archiveJournal({ ...state, journal: { [journalKey(0, 0, 'custom-gone')]: { sets: [{ weight: 40, reps: 8 }], updatedAt: '2026-12-20T10:00:00.000Z' } } });
    expect(history).toHaveLength(1);
    expect(history[0].completedSets).toBe(1);
  });
});

describe('наступне тренування', () => {
  it('після пропуску йде далі, але пропущене лишається видимим', () => {
    const journal = { 'session:0:2': { done: true } };
    expect(flow.nextSession(journal, 5, 3)).toEqual({ week: 1, day: 0 });
    expect(flow.missedSessions(journal, 5, 3)).toEqual([{ week: 0, day: 0 }, { week: 0, day: 1 }]);
    expect(flow.missedSessions({ ...journal, 'session:1:0': { done: true } }, 5, 3)).toEqual([]);
  });
  it('оминає дні без вправ', () => {
    expect(flow.nextSession({ 'session:0:0': { done: true } }, 5, 3, (day) => day === 1)).toEqual({ week: 0, day: 2 });
  });
});

describe('правдиві тексти', () => {
  it('опис тижня не обіцяє відсотка ваги, якого немає в плані', () => {
    for (const level of ['beg', 'int', 'adv']) {
      const plan = make({ level });
      expect(plan.weeks[0].note).not.toMatch(/85 %|навмисно легка/u);
      expect(plan.weeks.map((week) => week.note).join(' ')).not.toMatch(/Повна робоча вага|в рази сильніше/u);
    }
  });
  it('«Програма готова» лише тоді, коли жодна група не залишилася майже без роботи', () => {
    const weak = reviewPlan(make({ days: 2, timeCap: 45 }));
    expect(weak.thin.length).toBeGreaterThan(0);
    expect(reviewSummary(weak).title).not.toBe('Програма готова');
    const full = reviewPlan(make({ level: 'beg', days: 3, timeCap: 75 }));
    expect(full.thin).toEqual([]);
    expect(reviewSummary(full).title).toBe('Програма готова');
  });
});
