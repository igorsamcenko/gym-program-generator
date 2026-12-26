/* Чиста модель дозування: не залежить від генератора вправ або React. */
const HEAVY_LOAD = 1.12; // лише міграція старих числових орієнтирів

// Версія правил, за якою програма добирає вправи, повтори, запас і паузи. Вона зберігається
// в анкеті програми, тож після оновлення застосунку стара програма живе за своїми правилами.
// Програми, створені до 24.12.2026, версії не мають. Нове правило вмикай через followsRules.
// 2 - звірка з дослідженнями (24.12.2026); 3 - розподіл підходів за часом, порядок базових
// вправ, вправи в парі, повтори для ваги тіла та еспандера (26.12.2026).
const RULES = 3;
const followsRules = (plan, version) => (plan?.profile?.rules || 0) >= version;
const isFreeLoad = (ex) => ex.eq === 'bodyweight' || ex.eq === 'band';

// Стеля ваги для підлітка-новачка в перші тижні, частка від розрахункового максимуму.
const ENTRY_LOAD = 0.6;

const DEFAULT_LOAD_STEP = { barbell: 2.5, dumbbell: 1, machine: 5, cable: 2.5, dipstation: 2.5 };
const roundToStep = (x, step = 2.5) => {
  const safeStep = Number(step) > 0 ? Number(step) : 2.5;
  return Math.round(Math.round(Number(x) / safeStep) * safeStep * 1000) / 1000;
};
const round2 = (x) => roundToStep(x, 2.5);
const loadStepFor = (item) => Number(item?.coach?.loadStep) > 0
  ? Number(item.coach.loadStep)
  : (DEFAULT_LOAD_STEP[item?.ex?.eq] || 2.5);
const GOAL_CONFIG = {
  hyper: { setFactor: 1, compRest: '2–3 хв', isoRest: '60–90 с', compPct: 0.72, isoPct: 0.65 },
  strength: { setFactor: 0.85, compRest: '3–4 хв', isoRest: '90–120 с', compPct: 0.82, isoPct: 0.68 },
  fatloss: { setFactor: 0.85, compRest: '90–120 с', isoRest: '60–90 с', compPct: 0.65, isoPct: 0.58 },
  health: { setFactor: 0.75, compRest: '90–120 с', isoRest: '60–90 с', compPct: 0.6, isoPct: 0.55 },
};
const GOAL_GUIDANCE = {
  hyper: 'Головне — робити достатньо підходів за тиждень і робити їх якісно. Частіші тренування допомагають зручно їх розподілити, але самі собою кращого росту не гарантують.',
  strength: 'Головне — важчі базові підходи на початку тренування. Робочу вагу програма рахує з твоїх записаних підходів: ваги, повторів і запасу.',
  fatloss: 'Силові вправи допомагають зберегти м’язи, а завдяки помірним паузам тренування щільніше. Вага знижується насамперед тоді, коли витрачаєш більше калорій, ніж з’їдаєш. Додай посильну аеробну активність.',
  health: 'Це силова частина плану здоров’я. Аеробну активність, баланс і рухливість можна відмічати в тижневому плані, він враховує вік.',
};
function normalizeAnchor(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return { weight: raw, legacy: true };
  if (!raw || typeof raw !== 'object') return null;
  const weight = Number(raw.weight), reps = Number(raw.reps), rir = Number(raw.rir);
  if (!Number.isFinite(weight) || weight <= 0) return null;
  return {
    weight,
    reps: Number.isFinite(reps) && reps > 0 ? reps : 8,
    rir: Number.isFinite(rir) && rir >= 0 ? rir : 2,
    legacy: false,
  };
}
function estimated1RM(raw) {
  const anchor = normalizeAnchor(raw);
  if (!anchor || anchor.legacy) return null;
  if (anchor.reps > 15 || anchor.rir > 5) return null;
  return anchor.weight * (1 + (anchor.reps + anchor.rir) / 30);
}
function e1rmConfidence(raw) {
  const anchor = normalizeAnchor(raw);
  if (!anchor || anchor.legacy) return { level: 'excluded', label: 'недостатньо даних', eligible: false };
  const hasRir = raw && typeof raw === 'object' && Number.isFinite(Number(raw.rir));
  if (anchor.reps > 15 || anchor.rir > 5) return { level: 'excluded', label: 'у розрахунок не йде: понад 15 повторів або запас понад 5', eligible: false };
  if (anchor.reps <= 6 && hasRir && anchor.rir <= 2) return { level: 'high', label: 'точність оцінки вища', eligible: true };
  if (anchor.reps <= 10 && hasRir && anchor.rir <= 4) return { level: 'medium', label: 'точність оцінки середня', eligible: true };
  return { level: 'low', label: 'точність оцінки низька', eligible: true };
}
export function prescriptionMidpoint(range, fallback) {
  const numbers = range.match(/\d+/g)?.map(Number);
  if (!numbers) return fallback;
  return numbers.length > 1 ? (numbers[0] + numbers[1]) / 2 : numbers[0];
}

const rangeNumbers = (range) => String(range).match(/\d+/gu)?.map(Number) || [];
const capacity = (reps, rir) => 1 + (reps + rir) / 30;

// Єдине правило прогресії. За записаними підходами вирішує, з якою вагою працювати далі.
// Це рішення зберігається разом з орієнтиром: із нього і план бере вагу, і порада - слова.
//   up - вага зростає на крок; stretch - крок завеликий, спершу більше повторів;
//   down - вага поки завелика; keep - працюємо з тією самою вагою.
export function nextStep(sets, { item, week, heavy, plan }) {
  if (week.deload || week.entry || plan.profile?.fatigue || plan.adaptation?.loadFactor < 1) return null;
  if (item.ex.u === 'time' || !isLoadable(item.ex) || Number(item.coach?.load) > 0) return null;
  const [low, high] = rangeNumbers(repsFor(item, plan.profile.goal, week, heavy, plan));
  if (!high) return null;
  const added = isAddedLoad(item.ex);
  const rated = (sets || []).filter((set) => (added || Number(set.weight) > 0) && Number(set.reps) > 0 && set.rir != null)
    .map((set) => ({ weight: Number(set.weight) || 0, reps: Number(set.reps), rir: Math.min(5, Number(set.rir)) }));
  if (!rated.length) return null;
  const power = (set) => (added ? set.weight + 75 : set.weight) * capacity(set.reps, set.rir);
  const best = rated.reduce((top, set) => (power(set) > power(top) ? set : top));
  const { weight } = best, rir = rirFor(item, week, plan), step = loadStepFor(item);
  const result = (kind, value, extra) => ({ kind, weight: value, low, high, rir, ...extra });
  const full = sets.length >= setsFor(item, week, plan, heavy) && rated.length === sets.length
    && rated.every((set) => set.weight === weight && set.reps >= high && Number(set.rir) >= rir);
  if (full && added && !plan.flags.teen) return result('up', roundLoad(weight + step));
  if (full && !plan.flags.teen) {
    // Крок доречний, коли з новою вагою вийде хоча б нижня межа повторів із тим самим запасом.
    const weakest = Math.min(...rated.map((set) => set.reps));
    const needed = Math.ceil(30 * ((weight + step) / weight * capacity(low, rir) - 1) - rir - 0.05);
    if (weakest >= needed) return result('up', roundLoad(weight + step));
    if (needed <= high + 5) return result('stretch', weight, { reps: needed });
    return result('stuck', weight);
  }
  // Один повтор різниці - звичайна похибка в оцінці запасу, через неї вагу не знижуємо.
  if (best.reps + best.rir < low + rir - 1) {
    if (added) return weight > 0 ? result('down', Math.max(0, roundLoad(weight - step))) : result('keep', 0);
    const fits = Math.floor(weight * capacity(best.reps, best.rir) / capacity(low, rir) / step + 1e-9) * step;
    const lower = Math.min(fits, weight - step);
    if (lower > 0) return result('down', roundLoad(lower));
  }
  return result('keep', weight);
}
const roundLoad = (value) => Math.round(value * 1000) / 1000;

// Вага з рішення прогресії. У тому самому діапазоні вона незмінна, а для важкого блоку
// чи розвантаження перераховується за тією самою формулою, що й максимум.
function loadFromStep(next, item, week, heavy, plan, step, adaptationFactor) {
  const [low, high] = rangeNumbers(repsFor(item, plan?.profile?.goal || 'hyper', week, heavy, plan));
  if (!week.deload && low === next.low && high === next.high) {
    return adaptationFactor === 1 ? next.weight : roundToStep(next.weight * adaptationFactor, step);
  }
  const from = capacity((next.low + next.high) / 2, next.rir);
  const to = capacity(high ? (low + high) / 2 : low, rirFor(item, week, plan));
  return roundToStep(next.weight * from / to * (week.deload ? 0.8 : 1) * adaptationFactor, step);
}

function loadFor(item, week, heavy, anchors, plan) {
  const step = loadStepFor(item);
  const adaptationFactor = plan?.adaptation?.loadFactor || 1;
  if (Number(item.coach?.load) > 0) {
    const periodFactor = item.coach.fixedLoad ? 1 : week.load * (heavy ? HEAVY_LOAD : 1);
    return roundToStep(Number(item.coach.load) * periodFactor * adaptationFactor, step);
  }
  const anchor = normalizeAnchor(anchors && anchors[item.ex.id]);
  if (!anchor) return null;
  if (anchor.legacy) return roundToStep(anchor.weight * week.load * (heavy ? HEAVY_LOAD : 1) * adaptationFactor, step);
  const next = anchors[item.ex.id].next;
  if (isAddedLoad(item.ex)) return week.deload || week.entry || adaptationFactor < 1 ? null : next?.weight ?? anchor.weight;
  if (next && !week.entry && item.ex.u !== 'time') return loadFromStep(next, item, week, heavy, plan, step, adaptationFactor);
  const range = repsFor(item, plan?.profile?.goal || 'hyper', week, heavy, plan);
  const targetReps = prescriptionMidpoint(range, 8);
  const targetRir = rirFor(item, week, plan);
  const matched = 1 / (1 + (targetReps + targetRir) / 30);
  const repMatchedPct = week.entry ? Math.min(matched, ENTRY_LOAD) : matched;
  // Разом із більшим запасом це дає вагу приблизно на чверть легшу за робочу.
  const deloadFactor = week.deload ? 0.8 : 1;
  const e1rm = estimated1RM(anchor);
  return e1rm == null ? null : roundToStep(e1rm * repMatchedPct * deloadFactor * adaptationFactor, step);
}
// вправи, для яких має сенс вести робочу вагу
// Вага на поясі: власну вагу застосунок не знає, тому рахує лише додаткові кілограми.
const ADDED_LOAD = new Set(['pullup', 'chinup', 'dips', 'weighted_dips']);
const isAddedLoad = (ex) => ADDED_LOAD.has(ex?.id);
const isLoadable = (ex) => isAddedLoad(ex) || !ex.noLoad && ['barbell', 'dumbbell', 'machine', 'cable', 'dipstation'].includes(ex.eq);

const REPS = {
  strength: { comp: '3–6', iso: '8–12' },
  hyper: { comp: '6–10', iso: '10–15' },
  fatloss: { comp: '8–12', iso: '12–20' },
  health: { comp: '8–12', iso: '12–15' },
};

const PROGRESSION = {
  beg: 'Спершу опануй рух і поступово додавай повтори. Коли в усіх підходах виходить верхня межа повторів із запланованим запасом, спробуй збільшити навантаження на найменший доступний крок.',
  int: 'Порівнюй робочі підходи, зроблені з однаковою технікою. Додавай навантаження, коли повтори й запас це дозволяють. У різних вправах прогрес може йти з різною швидкістю.',
  adv: 'У кожного свій темп прогресу, і зазвичай що більший стаж, то він повільніший. Орієнтуйся на повтори, запас, техніку й відновлення. Кількість підходів — лише один зі способів рухатися далі.',
};


// Коли вправу замінили посеред тренування, нова отримує лише решту підходів.
function setsFor(item, week, plan, heavy) {
  const planned = plannedSets(item, week, plan, heavy);
  return item.setsBefore > 0 ? Math.max(1, planned - item.setsBefore) : planned;
}
function plannedSets(item, week, plan, heavy) {
  const manual = Number(item.coach?.sets);
  if (heavy && !manual) return plan.adaptation?.setFactor < 1 ? Math.max(1, Math.floor(2 * plan.adaptation.setFactor)) : 2;
  const m = plan.flags.teen ? 0.8 : 1;
  const goalFactor = (GOAL_CONFIG[plan.profile.goal] || GOAL_CONFIG.hyper).setFactor;
  let n = manual > 0
    ? Math.max(1, Math.round(manual * (item.coach?.fixedSets ? 1 : week.mult) * m))
    : Math.max(1, Math.round(item.base * week.mult * m * goalFactor));
  // Стеля підходів, з якою найважчий тиждень ще вкладається у вибраний час.
  if (item.max > 0 && !(manual > 0)) n = Math.min(n, item.max);
  // запобіжник: обсяг зрізається з ізоляції, база не чіпається
  if (plan.profile.fatigue && item.ex.t === 'iso' && !week.deload) n = Math.max(1, n - 1);
  if (plan.adaptation?.setFactor < 1 && !week.deload) n = Math.max(1, Math.floor(n * plan.adaptation.setFactor));
  return week.entry && !manual ? Math.min(2, n) : n;
}
function rirFor(item, week, plan) {
  const raw = Number.isFinite(Number(item.coach?.rir)) ? Number(item.coach.rir) : item.ex.t === 'comp' ? week.rb : week.ri;
  const floor = plan.flags.teen || plan.flags.senior || plan.profile.level === 'beg' ? 2 : 0;
  if (followsRules(plan, 3) && isFreeLoad(item.ex) && !week.deload && !week.entry && !item.coach?.rir) return Math.max(Math.min(raw, 2), floor);
  return Math.max(raw, floor);
}
function repsFor(item, goal, week, heavy, plan) {
  if (item.coach?.reps) return item.coach.reps;
  if (heavy && goal !== 'strength') return '3–6';
  if (item.ex.u === 'time') return week.deload ? '20–40 с' : '30–60 с';
  // Без ваги, яку можна додати, стимул дає лише підхід майже до відмови, тому діапазон ширший.
  if (followsRules(plan, 3) && isFreeLoad(item.ex) && !week.entry && !(plan.flags.teen && plan.profile.level === 'beg')) {
    if (plan.flags.senior) return '8–20';
    return item.ex.t === 'comp' ? '8–25' : '12–25';
  }
  if (item.ex.t === 'comp' && (week.entry || plan?.flags?.senior || (plan?.flags?.teen && goal === 'strength'))) return '8–12';
  if (goal === 'strength' && item.ex.t === 'comp') {
    // Випади, зашагування та вправи з гантелями обмежує рівновага й хват, а не сила.
    if (followsRules(plan, 3) && (item.ex.p === 'lunge' || item.ex.eq === 'dumbbell')) return '6–10';
    if (plan?.profile?.level === 'beg') return '6–8';
    if (plan?.profile?.level === 'int') return '4–6';
  }
  return REPS[goal][item.ex.t];
}
function tempoFor(item, week, heavy) {
  if (item.coach?.tempo) return item.coach.tempo;
  if (item.ex.tp === '—') return '—';
  if (heavy) return '2-1-X';
  if (week.deload) return '3-1-3';
  return item.ex.tp;
}
function restFor(item, plan, heavy) {
  if (item.coach?.rest) return item.coach.rest;
  if (heavy) return '3–4 хв';
  const config = GOAL_CONFIG[plan.profile.goal] || GOAL_CONFIG.hyper;
  if (!followsRules(plan, 2) && plan.profile.goal === 'fatloss' && item.ex.t === 'iso') return '45–75 с';
  // Новачкам вистачає коротшої паузи, ніж тренованим.
  if (followsRules(plan, 2) && plan.profile.goal === 'strength' && plan.profile.level === 'beg' && item.ex.t === 'comp') return '2–3 хв';
  return item.ex.t === 'iso' ? config.isoRest : config.compRest;
}
const kilos = (value) => String(value).replace('.', ',') + ' кг';

// upcoming - коли ця вправа буде наступного разу і яка вага стоятиме в плані.
function planSentence(upcoming, step) {
  if (!(upcoming?.load > 0)) return '';
  const load = kilos(upcoming.load);
  if (upcoming.deload) return ` Наступне заняття з цією вправою розвантажувальне, тому в плані ${load}${step?.kind === 'up' ? `, а після нього ${kilos(step.weight)}` : ''}.`;
  if (upcoming.range !== upcoming.current) return ` Наступного разу діапазон інший: ${upcoming.range} повторів, у плані ${load}.`;
  return ` Наступного разу в плані ${load}.`;
}

function progressionSuggestion(log, item, week, plan, heavy, upcoming) {
  if (Number(log?.pain) >= 4) return 'Не підвищуй навантаження: записано біль 4 з 10 або сильніший. Перевір техніку й амплітуду та подумай, чи підходить тобі ця вправа.';
  if (!log || !Array.isArray(log.sets) || !log.sets.length) return '';
  if (week.deload || plan.profile.fatigue || plan.adaptation?.loadFactor < 1) return 'Це було полегшене тренування. Не додавай вагу за його результатами, а наступне звичайне тренування порівняй із попереднім звичайним.';
  const range = repsFor(item, plan.profile.goal, week, heavy, plan);
  const numbers = range.match(/\d+/g)?.map(Number) || [];
  if (item.ex.u === 'time' || numbers.length < 2) return '';
  const [low, high] = numbers;
  const complete = log.sets.length >= setsFor(item, week, plan, heavy)
    && log.sets.every((set) => Number.isInteger(set.reps) && set.reps > 0 && Number.isInteger(set.rir) && set.rir >= 0 && set.rir <= 10);
  if (!complete) return 'Заповни повтори й запас у кожному підході, і тут з’явиться порада, що робити далі.';
  const plannedRir = rirFor(item, week, plan);
  const step = nextStep(log.sets, { item, week, heavy, plan });
  const planned = planSentence(upcoming, step);
  const ready = log.sets.every((set) => Number(set.reps) >= high && Number(set.rir) >= plannedRir);
  if (ready && Number(log.pain) > 0) return 'Поки є біль, не збільшуй навантаження. Спершу перевір, чи рух комфортний і чи підходить амплітуда.';
  if (isLoadable(item.ex) && Number(item.coach?.load) > 0) return 'Вагу в цій вправі задає тренер. Якщо хочеш її змінити, порадься з ним.' + planned;
  if (ready) {
    if (plan.flags.teen) return 'Нехай тренер перевірить техніку. Якщо все гаразд, вагу можна збільшити на 5–10 %: впиши її на наступному тренуванні.' + planned;
    if (item.ex.eq === 'band') return 'Якщо всі підходи були під контролем, спробуй трохи тугішу резинку й почни знову з нижньої межі повторів.';
    if (!isLoadable(item.ex)) return 'Спробуй трохи складніший варіант вправи або зменш допомогу, але залиш той самий запас повторів.';
    if (new Set(log.sets.map((set) => Number(set.weight) || 0)).size > 1) return 'Вага в підходах була різна. Щоб побачити прогрес, порівнюй повтори й запас з однаковою вагою.' + planned;
    if (isAddedLoad(item.ex) && step?.kind === 'up') return `Усі повтори й запас на місці, час додати ${kilos(loadStepFor(item))} на пояс.` + planned;
    if (!(log.sets[0].weight > 0)) return 'Щоб оцінити прогрес, додай у журнал вагу кожного підходу.';
    if (week.entry) return 'Перші тижні вага навмисно легка: спершу закріпи техніку.' + planned;
    const unit = item.ex.eq === 'dumbbell' ? ' на кожну гантель' : '', size = kilos(loadStepFor(item));
    if (step?.kind === 'stretch') return `Додавати ${size}${unit} ще зарано: для цієї ваги крок завеликий. Спершу зроби по ${step.reps} повторів у кожному підході з тим самим запасом.` + planned;
    if (step?.kind === 'stuck') return `Крок у ${size}${unit} для цієї ваги завеликий. Якщо в залі є менші диски, впиши трохи більшу вагу самостійно, і план її запам’ятає.` + planned;
    return `Усі повтори й запас на місці, час додати ${size}${unit}.` + planned;
  }
  if (step?.kind === 'down') return 'Вага поки завелика, тому варто зробити крок назад і повернути заплановані повтори із запасом.' + planned;
  if (log.sets.some((set) => Number(set.reps) < low || Number(set.rir) < plannedRir)) {
    return 'Залиш цю вагу, доки в усіх підходах не виходитиме потрібна кількість повторів із запланованим запасом.' + planned;
  }
  return 'Залиш цю вагу й спробуй зробити більше повторів, не виходячи за верхню межу.' + planned;
}

export { RULES, HEAVY_LOAD, DEFAULT_LOAD_STEP, roundToStep, round2, loadStepFor, GOAL_CONFIG, GOAL_GUIDANCE, normalizeAnchor, estimated1RM, e1rmConfidence, loadFor, isLoadable, isAddedLoad, REPS, PROGRESSION, setsFor, rirFor, repsFor, tempoFor, restFor, progressionSuggestion };
