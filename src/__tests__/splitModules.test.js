import { describe, it, expect } from 'vitest';
import { buildPlan, DEFAULT_PROFILE } from '../engine.js';
import { programTextLines } from '../exportProgram.js';
import { anchorsFromSession, sessionExercises, sessionSnapshot } from '../journalSession.js';

const profile = { ...DEFAULT_PROFILE, level: 'beg', days: 3, timeCap: 60 };

describe('винесені модулі конструктора', () => {
  it('текст програми містить кожен тиждень і кожну вправу', () => {
    const plan = buildPlan(profile);
    const lines = programTextLines({ view: plan, profile: plan.profile });
    expect(lines[0]).toMatch(new RegExp(`^Тренувальний блок ${plan.weeks.length} тижнів`));
    expect(lines.filter((line) => line.startsWith('ТИЖДЕНЬ'))).toHaveLength(plan.weeks.length);
    const perWeek = plan.days.reduce((sum, day) => sum + day.items.length, 0);
    expect(lines.filter((line) => /^ {3}\d+\. /.test(line))).toHaveLength(perWeek * plan.weeks.length);
  });

  it('збирає підходи сесії з журналу без порожніх записів', () => {
    const items = [{ ex: { id: 'goblet', n: 'Гоблет' } }, { ex: { id: 'db_row', n: 'Тяга' } }];
    const journal = { '0:1:goblet': { sets: [{ reps: 10, weight: 16 }, {}], pain: 0 } };
    expect(sessionExercises({ items, journal, week: 0, day: 1 })).toEqual([
      { exerciseId: 'goblet', name: 'Гоблет', sets: [{ reps: 10, weight: 16 }], pain: 0 },
      { exerciseId: 'db_row', name: 'Тяга', sets: [] },
    ]);
  });

  it('знімок сесії нумерує тиждень і день з одиниці та переносить оцінки', () => {
    const snap = sessionSnapshot({ exercises: [], completedSets: 3, plannedSets: 9, week: 1, day: 2, dayName: 'Фулбоді C', goal: 'hyper',
      sessionLog: { readiness: 4, note: 'ок' }, completedAt: '2026-12-21T10:00:00.000Z' });
    expect(snap).toMatchObject({ id: '2026-12-21T10:00:00.000Z:1:2', week: 2, day: 3, completedSets: 3, plannedSets: 9, readiness: 4, note: 'ок' });
    expect(snap).not.toHaveProperty('sessionRpe');
  });

  it('оновлює робочу вагу лише з повного підходу без болю і не чіпає її на розвантаженні', () => {
    const exercises = [
      { exerciseId: 'a', sets: [{ weight: 20, reps: 10, rir: 2 }, { weight: 22, reps: 8, rir: 2 }] },
      { exerciseId: 'b', pain: 3, sets: [{ weight: 50, reps: 5, rir: 1 }] },
      { exerciseId: 'c', sets: [{ weight: 30, reps: 20, rir: 1 }] },
    ];
    const next = anchorsFromSession({ b: 40 }, exercises);
    expect(next).toEqual({ a: { weight: 22, reps: 8, rir: 2 }, b: 40 });
    expect(anchorsFromSession({ b: 40 }, exercises, true)).toEqual({ b: 40 });
  });
});
