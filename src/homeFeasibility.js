import { buildPlan, sanitizeProfile } from './engine.js';
import { reviewPlan } from './planReview.js';
import { HOME_EQUIPMENT_LABEL } from './data/labels.js';

// Перевірка домашньої програми ще до генерації. Порада формується лише після того,
// як движок реально склав план із зміненим профілем і всіма обмеженнями
// (виключення, чутливі зони, баланс). Обмеження ніколи не знімаються.
const EQUIPMENT_STEPS = [['dumbbell'], ['lowbar'], ['band'], ['anchor'], ['band', 'anchor']];
const SCHEDULE_DAYS = [3, 2];

function inspect(profile) {
  try {
    const review = reviewPlan(buildPlan(profile));
    return { empty: review.empty, noBack: !review.involved.back, pull: review.pull };
  } catch {
    return null;
  }
}

const label = (keys) => keys.map((key) => HOME_EQUIPMENT_LABEL[key]).join(' і ').toLocaleLowerCase('uk');

export function homeFeasibility(raw) {
  const profile = sanitizeProfile(raw);
  if (profile.place !== 'home') return null;
  const current = inspect(profile);
  if (!current || (!current.empty.length && current.pull)) return null;

  const schedule = [];
  if (current.empty.length) {
    for (const days of SCHEDULE_DAYS) {
      if (days > profile.days) continue;
      const patch = {
        days, mode: 'auto', programStyle: 'fullbody',
        weekdays: profile.weekdays.slice(0, days), customDays: profile.customDays.slice(0, days),
      };
      const result = inspect({ ...profile, ...patch });
      if (!result || result.empty.length) continue;
      schedule.push({ patch, days, fixesBack: !result.noBack });
      break;
    }
  }

  const equipment = [];
  for (const step of EQUIPMENT_STEPS) {
    const missing = step.filter((key) => !profile.homeEquipment.includes(key));
    // Не пропонуємо вже позначене і набір, ширший за вже знайдений варіант.
    if (missing.length !== step.length || equipment.some((option) => option.add.every((key) => missing.includes(key)))) continue;
    const homeEquipment = [...profile.homeEquipment, ...missing];
    const result = inspect({ ...profile, homeEquipment, bar: homeEquipment.includes('pullupbar') });
    if (!result || result.empty.length || !result.pull) continue;
    equipment.push({ add: missing, label: label(missing), patch: { homeEquipment, bar: homeEquipment.includes('pullupbar') }, pull: result.pull });
  }
  equipment.sort((a, b) => Number(b.pull) - Number(a.pull) || a.add.length - b.add.length);

  return { pull: current.pull, empty: current.empty, noBack: current.noBack, schedule, equipment };
}
