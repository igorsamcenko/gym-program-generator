import { describe, it, expect } from 'vitest';
import { buildPlan, DEFAULT_PROFILE } from '../engine.js';
import { reviewPlan } from '../planReview.js';
import { homeFeasibility } from '../homeFeasibility.js';

const profile = (overrides = {}) => ({
  ...DEFAULT_PROFILE, mode: 'auto', priority: [], seed: 0, timeCap: 45,
  place: 'home', homeEquipment: [], bar: false, avoid: ['floor'], limits: ['lowback'], ...overrides,
});
const levels = ['beg', 'int', 'adv'];

describe('перевірка домашніх умов до генерації', () => {
  it('мовчить, коли план повний: зал, гантелі вдома або без жорстких обмежень', () => {
    expect(homeFeasibility(profile({ place: 'gym', homeEquipment: [], bar: true }))).toBeNull();
    expect(homeFeasibility(profile({ homeEquipment: ['dumbbell'] }))).toBeNull();
    expect(homeFeasibility(profile({ avoid: [], limits: [], homeEquipment: ['band'] }))).toBeNull();
  });

  it('знаходить відсутність спини без інвентарю та лише з резинкою без анкера', () => {
    for (const level of levels) for (const kit of [[], ['band']]) for (const days of [2, 3, 4, 5, 6]) {
      const result = homeFeasibility(profile({ level, days, homeEquipment: kit }));
      expect(result, `${level}/${kit}/${days}`).not.toBeNull();
      expect(result.noBack).toBe(true);
    }
  });

  it('пропонує лише розклад, який справді прибирає порожні дні, і не знімає обмежень', () => {
    for (const level of levels) for (const days of [5, 6]) {
      const p = profile({ level, days });
      const result = homeFeasibility(p);
      expect(result.empty.length).toBeGreaterThan(0);
      expect(result.schedule.length).toBe(1);
      const patched = { ...p, ...result.schedule[0].patch };
      expect(patched.avoid).toEqual(['floor']);
      expect(patched.limits).toEqual(['lowback']);
      expect(reviewPlan(buildPlan(patched)).empty).toEqual([]);
    }
  });

  it('кожне запропоноване обладнання дає спину без порожніх днів, а повна тяга йде першою', () => {
    for (const level of levels) for (const kit of [[], ['band']]) for (const days of [2, 3, 6]) {
      const p = profile({ level, days, homeEquipment: kit });
      const { equipment } = homeFeasibility(p);
      expect(equipment.length).toBeGreaterThan(0);
      expect(equipment[0].pull).toBe(true);
      for (const option of equipment) {
        expect(option.patch.homeEquipment).toEqual(expect.arrayContaining(kit));
        const review = reviewPlan(buildPlan({ ...p, ...option.patch }));
        expect(review.empty).toEqual([]);
        expect(review.involved.back).toBeGreaterThan(0);
        expect(review.pull).toBe(option.pull);
      }
    }
  });

  it('не пропонує обладнання, яке вже позначене', () => {
    const { equipment } = homeFeasibility(profile({ homeEquipment: ['band'] }));
    expect(equipment.map(option => option.add)).not.toContainEqual(['band', 'anchor']);
    expect(equipment.map(option => option.add)).toContainEqual(['anchor']);
  });
});
