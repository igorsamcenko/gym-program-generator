// Run the same script from the project root on both revisions. Count schedule
// items once per day template and time limits once per day of every week.
import {
  buildPlan, DEFAULT_PROFILE, RULES, frequency, sessionMinutes, isExerciseAllowed, warmup, rirFor, isHeavy,
} from '../src/engine.js';
import { homeFeasibility } from '../src/homeFeasibility.js';

// Нові програми складаються за поточними правилами.
const base = { ...DEFAULT_PROFILE, rules: RULES };
const counts = {
  profiles: 0, sessions: 0, timeOver: 0, disallowed: 0, duplicates: 0, empty: 0,
  noBack: 0, incomplete: 0, unwarned: 0, noEquipmentFix: 0, incompleteAfterFix: 0, noScheduleFix: 0, belowTwoGym: 0, gym: 0, floor: 0, deadBug: 0, balance: 0, bench: 0, teen: 0,
};
const examples = {}, missedBackByKit = {}, emptyByKit = {};
const mark = (key, info) => { counts[key]++; examples[key] ??= info; };
const kits = [null, [], ['dumbbell'], ['band'], ['dumbbell','band','pullupbar','lowbar','bench','anchor','step']];
const scenarios = { normal: {}, exclude: { avoid: ['floor'], limits: ['lowback'] }, support: { balance: 'support' } };
const floor = ['band_ham_curl','kickback','cable_crunch','band_pulldown','nordic','slider_rollout','band_row','dead_bug','crunch','ab_wheel'];
const balance = ['step_up','bulgarian','db_lunge','rev_lunge_bw','split_band'];
const bench = ['db_incline','incline_fly','chest_row','incline_db_curl','db_bench','db_pullover','db_skull'];

for (const age of [16, 39, 67]) for (const level of ['beg','int','adv'])
for (const goal of ['hyper','strength','fatloss','health']) for (const days of [2,3,4,5,6])
for (const timeCap of [45,75]) for (const kit of kits) for (const scenario of Object.keys(scenarios)) {
  const p = { ...base, age, level, goal, days, timeCap, place: kit ? 'home' : 'gym',
    homeEquipment: kit || [], ...scenarios[scenario] };
  const plan = buildPlan(p), f = frequency(plan), tag = [age,level,goal,days,timeCap,kit,scenario];
  const reason = JSON.stringify([kit, scenario]);
  counts.profiles++;
  const incomplete = !f.back || plan.days.some(day => !day.items.length);
  if (incomplete) {
    counts.incomplete++;
    // Неповний домашній план має бути помічений ще в анкеті разом із перевіреними варіантами.
    const check = homeFeasibility(p);
    if (!check) mark('unwarned', tag);
    else {
      if (!check.equipment.length) mark('noEquipmentFix', tag);
      else {
        const fixed = buildPlan({ ...p, ...check.equipment[0].patch });
        if (!frequency(fixed).back || fixed.days.some(day => !day.items.length)) mark('incompleteAfterFix', tag);
      }
      if (check.empty.length && !check.schedule.length) mark('noScheduleFix', tag);
    }
  }
  if (!f.back) {
    mark('noBack', tag);
    missedBackByKit[reason] = (missedBackByKit[reason] || 0) + 1;
  }
  if (!kit && scenario === 'normal') {
    counts.gym++;
    if (['chest','back','quads','hams'].some(m => (f[m] || 0) < 2)) mark('belowTwoGym', [tag,f]);
  }
  plan.days.forEach((day, i) => {
    const ids = day.items.map(it => it.ex.id);
    if (!ids.length) {
      mark('empty', tag);
      emptyByKit[reason] = (emptyByKit[reason] || 0) + 1;
    }
    if (new Set(ids).size !== ids.length) mark('duplicates', [tag,ids]);
    for (const { ex } of day.items) {
      if (!isExerciseAllowed(ex,p)) mark('disallowed', [tag,ex.id]);
      if (p.avoid.includes('floor') && floor.includes(ex.id)) mark('floor', [tag,ex.id]);
      if (p.balance === 'support' && balance.includes(ex.id)) mark('balance', [tag,ex.id]);
      if (kit && !kit.includes('bench') && bench.includes(ex.id)) mark('bench', [tag,ex.id]);
    }
    if (p.avoid.includes('floor') && warmup(plan,day).some(x => x.id === 'deadBug')) mark('deadBug',tag);
    for (const w of plan.weeks) {
      counts.sessions++;
      const minutes = sessionMinutes(day,w,plan,i);
      if (minutes > timeCap) mark('timeOver', [tag,minutes,ids]);
      if (age < 18 && day.items.some((it,j) => rirFor(it,w,plan) < 2 || isHeavy(i,j,w,plan))) mark('teen',tag);
    }
  });
}
console.log(JSON.stringify({ counts, examples, missedBackByKit, emptyByKit }, null, 2));

// Заборони з анкети й ліміт часу порушувати не можна. Решта чисел - відомі випадки без інвентарю:
// вони не мають зростати, бо інакше хтось отримає порожній день або тиждень без спини.
const KNOWN = { empty: 216, noBack: 360, incomplete: 360 };
const TOTALS = ['profiles', 'sessions', 'gym'];
const broken = Object.entries(counts).filter(([key, value]) => !TOTALS.includes(key) && value > (KNOWN[key] || 0));
if (broken.length) {
  console.error('Порушено:', broken.map(([key, value]) => `${key} ${value}`).join(', '));
  process.exitCode = 1;
}
