import { sessionMinutes } from './engine.js';

// Count days with a primary movement separately from indirect work.
// Use the final view after both manual edits and swaps, including imported plans.
export function reviewPlan(plan) {
  const empty = [], over = [], missing = [], once = [];
  const major = ['back', 'chest', 'quads', 'hams', 'glutes', 'delts'];
  const direct = Object.fromEntries(major.map(group => [group, 0]));
  const involved = { ...direct };
  plan.days.forEach((day, index) => {
    if (!day.items.length) {
      empty.push(index + 1);
      return;
    }
    const peak = Math.max(...plan.weeks.map(week => sessionMinutes(day, week, plan, index)));
    if (peak > plan.effectiveTimeCap) over.push({ day: index + 1, peak });
    for (const group of major) {
      const main = day.items.some(({ ex }) => ex.m === group);
      if (main) direct[group]++;
      if (main || day.items.some(({ ex }) => ex.s?.includes(group))) involved[group]++;
    }
  });
  for (const group of major) {
    if (!involved[group]) missing.push(group);
    if (involved[group] === 1) once.push(group);
  }
  const pull = plan.days.some(day => day.items.some(({ ex }) =>
    ex.m === 'back' && ['h_pull', 'v_pull'].includes(ex.p) && ex.t === 'comp'));
  return { empty, over, missing, once, direct, involved, pull };
}
