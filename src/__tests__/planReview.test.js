import { it, expect } from 'vitest';
import { EX } from '../data/exercises.js';
import { POSITIONS } from '../data/positions.js';
import { buildPlan, DEFAULT_PROFILE, isExerciseAllowed, weeklyVolume, warmup, progressionSuggestion } from '../engine.js';
import { reviewPlan } from '../planReview.js';
import { nutritionPreview, isTrainingBackup } from '../nutrition.js';
import { START_PROFILE, hasSavedWork } from '../appState.js';

const profile = { ...DEFAULT_PROFILE, timeCap: 45, days: 2 };
const exercise = id => EX.find(ex => ex.id === id);

it('пояснює кожну ілюстрацію за двома положеннями', () => {
  for (const ex of EX) {
    expect(POSITIONS[ex.id]).toHaveLength(2);
    expect(POSITIONS[ex.id].every(s => !!s.trim())).toBe(true);
  }
});
it('відділяє дані раціону від резервних копій і скринінгу', () => {
  const input = { v: 2, settings: {}, days: [], profile: { age: 35, sex: 'f', goal: 'gain', training: 0.1, name: 'private', symptoms: true } };
  expect(nutritionPreview(input)).toEqual({ age: 35, sex: 'f', goal: 'hyper', frequency: '3-4 на тиждень' });
  expect(isTrainingBackup(input)).toBe(false);
  expect(isTrainingBackup({ profile })).toBe(true);
  expect(() => nutritionPreview({ ...input, profile: { ...input.profile, age: 16 } })).toThrow();
  expect(hasSavedWork({ built: false, profile: START_PROFILE })).toBe(false);
  expect(hasSavedWork({ built: false, profile: START_PROFILE, journal: { day1: {} } })).toBe(true);
});
it('два короткі дні в залі зберігають основні групи', () => {
  for (const level of ['beg', 'int', 'adv']) {
    const r = reviewPlan(buildPlan({ ...profile, level }));
    expect(r.over).toEqual([]);
    for (const m of ['quads', 'back', 'hams', 'chest']) expect(r.involved[m]).toBe(2);
  }
});
it('показує відсутність тяг і пропущені дні без підміни інвентарю', () => {
  const p = { ...profile, place: 'home', days: 6, avoid: ['floor'], limits: ['lowback'], homeEquipment: [] };
  const plan = buildPlan(p);
  const r = reviewPlan(plan);
  expect(r.empty.length).toBeGreaterThan(0);
  expect(r.missing).toContain('back');
  expect(r.pull).toBe(false);
  for (const day of plan.days) expect(warmup(plan, day).some(x => x.id === 'deadBug')).toBe(false);
});
it('враховує лаву, анкер і стійку опору при ручній заміні', () => {
  const p = { ...profile, place: 'home', homeEquipment: ['dumbbell', 'band'] };
  for (const id of ['db_bench', 'db_incline', 'band_face_pull', 'step_up']) expect(isExerciseAllowed(exercise(id), p)).toBe(false);
  expect(isExerciseAllowed(exercise('db_row'), p)).toBe(true);
  expect(isExerciseAllowed(exercise('db_bench'), { ...p, homeEquipment: ['inclineBench', 'dumbbell'] })).toBe(true);
  expect(isExerciseAllowed(exercise('db_lunge'), { ...p, balance: 'support' })).toBe(false);
});
it('пояснює перевищення часу після редагування і розрізняє основну роботу', () => {
  const plan = buildPlan(profile);
  plan.days[0].items.forEach(item => { item.coach = { sets: 10, fixedSets: true }; });
  expect(reviewPlan(plan).over[0].day).toBe(1);
  const v = weeklyVolume(plan, plan.weeks[0]);
  expect(v.byMuscle.triceps).toBeGreaterThan(v.direct.triceps || 0);
});
it('не радить підвищувати вагу за неповних записів чи болю', () => {
  const plan = buildPlan(profile), item = plan.days[0].items[0];
  const sets = Array.from({ length: 8 }, () => ({ reps: 15, rir: null, weight: 60 }));
  expect(progressionSuggestion({ sets }, item, plan.weeks.find(w => w.deload), plan, false)).toContain('Не додавай вагу');
  expect(progressionSuggestion({ sets }, item, plan.weeks.find(w => !w.deload), plan, false)).toContain('Заповни');
  expect(progressionSuggestion({ pain: 4 }, item, plan.weeks[0], plan, false)).toContain('Не підвищуй');
});
