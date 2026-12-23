/* ============================================================
   ДВИЖОК — генерація мезоциклу, періодизація, обсяг, розминка.
   Чиста логіка без React: можна тестувати й використовувати окремо від UI.
   ============================================================ */
import { EX } from './data/exercises.js';
import { REGION, MUSCLE, EQUIP_SETS, WEEKDAYS, SLOW_RECOVERY, LIMIT_LABEL } from './data/labels.js';
import {
  HEAVY_LOAD, DEFAULT_LOAD_STEP, roundToStep, round2, loadStepFor, GOAL_CONFIG, GOAL_GUIDANCE, normalizeAnchor, estimated1RM, e1rmConfidence, loadFor, isLoadable, REPS, PROGRESSION,
  setsFor, rirFor, repsFor, tempoFor, restFor, progressionSuggestion, prescriptionMidpoint,
} from './prescription.js';

// Стабільні варіанти з опорою або заданою траєкторією. Це не універсальний
// список «безпечних для суглобів»: комфорт залежить від людини й дозування.
const STABLE_VARIANTS = new Set(['seated_lat_raise', 'cable_lat_raise', 'ez_curl', 'db_hammer', 'vgrip_pulldown', 'hammer_row',
  'chest_row', 'machine_press', 'leg_press', 'hack_squat', 'rope_overhead', 'reverse_pecdeck', 'cable_face_pull', 'band_face_pull',
  'hyperext', 'seated_calf', 'db_incline', 'goblet', 'rdl_db', 'cable_row', 'lat_pulldown', 'machine_shoulder', 'leg_curl', 'leg_ext', 'low_high_fly',
  'pec_deck', 'machine_lat_raise', 'seated_leg_curl', 'standing_calf', 't_bar_row', 'preacher_curl', 'db_seated_calf']);
// Рухи з більшою вимогою до стабілізації тулуба. Це не список «небезпечних» вправ:
// він потрібен лише для ранжування рівноцінних варіантів.
const AXIAL_HEAVY = new Set(['bb_squat', 'front_squat', 'deadlift', 'trap_bar_deadlift', 'rdl_bb', 'ohp', 'bb_row', 'band_gm']);
// Вправи, для яких технічної складності недостатньо як критерію: вони ще й
// вимагають попередньої відносної сили, контролю або складного налаштування.
const REQUIRES_FOUNDATION = new Set([
  'pushup', 'pushup_band', 'pike_pushup', 'pullup', 'pullup_band',
  'db_pullover', 'rdl_bb', 'rdl_db', 'hip_thrust', 'band_gm',
  'db_lunge', 'bulgarian', 'split_band', 'slider_curl', 'nordic',
  'single_bridge', 'db_skull', 'close_pushup',
  'hanging_leg', 'incline_fly', 'decline_pushup', 'bw_skull', 'db_hip_thrust',
  'pistol_box', 'elevated_pike', 'bw_sl_rdl', 'slider_rollout',
  'chinup', 'dips', 'ab_wheel',
]);
const ADVANCED_ONLY = new Set(['weighted_dips']);
// Домашні варіанти кора, для яких у залі є звичніший відповідник (ролик для преса, блок).
const GYM_HOME_CORE = new Set(['slider_rollout']);
const LEVEL_RANK = { beg: 0, int: 1, adv: 2 };
const BALANCE = {
  steady: { label: 'Стабільно', note: 'Повний вибір вправ відповідно до стажу й цілі.' },
  cautious: { label: 'Іноді нестійко', note: 'Варіанти з опорою та тренажери отримають вищий пріоритет.' },
  support: { label: 'Потрібна опора', note: 'Рухи з високою вимогою до рівноваги будуть замінені, якщо є рівноцінний стабільний варіант.' },
};

const FOCUS = {
  balanced: { label: 'Збалансовано', priority: [], note: 'Рівномірний розвиток усього тіла без естетичного перекосу.' },
  glutes: { label: 'Сідниці та стегна', priority: ['glutes', 'hams'], note: 'Більше роботи на сідничні й задню поверхню стегна; стабільні варіанти отримують перевагу над складною штангою.' },
  tone: { label: 'Все тіло / тонус', priority: ['glutes', 'delts'], note: 'Рівномірна програма з додатковим акцентом на сідничні та плечі.' },
  width: { label: 'Ширина плечей і спини', priority: ['delts', 'back'], note: 'Пріоритет махів у сторони та вертикальних тяг. Прямі підходи на середні дельти видно окремо від жимів.' },
  posture: { label: 'Постава та плечі', priority: ['back', 'delts'], note: 'Додаткова частота тяг, задніх дельт і вправ для контролю лопаток.' },
  upper: { label: 'Верх тіла', priority: ['back', 'chest'], note: 'Більше роботи на спину та груди зі збереженням повноцінного низу тіла.' },
  athletic: { label: 'Сила і спортивність', priority: ['quads', 'back'], note: 'Акцент на великих рухах ніг і спини відповідно до стажу та технічної готовності.' },
};
const CUSTOM_FOCUS = { label: 'Власний акцент', note: 'Пріоритетні групи налаштовані вручну.' };

const AVOID = {
  barbell: { label: 'Вправи зі штангою', note: 'жими, тяги та присідання зі штангою' },
  dips: { label: 'Віджимання на брусах', note: 'звичайні та обтяжені віджимання на брусах' },
  pullups: { label: 'Підтягування та вправи у висі', note: 'підтягування, підйоми ніг та інші рухи у висі' },
  lunges: { label: 'Випади й спліт-присідання', note: 'випади вперед або назад і спліт-присідання' },
  floor: { label: 'Вправи на підлозі', note: 'віджимання, планки та вправи лежачи' },
};
const AVOID_IDS = {
  dips: new Set(['weighted_dips', 'dips']),
  lunges: new Set(['db_lunge', 'rev_lunge_bw', 'bulgarian', 'split_band']),
  floor: new Set(['pushup', 'pushup_band', 'pike_pushup', 'glute_bridge', 'superman', 'slider_curl', 'single_bridge', 'bw_rear_raise', 'close_pushup', 'plank', 'side_plank', 'dead_bug',
    'decline_pushup', 'slider_rollout', 'elevated_pike', 'bw_skull', 'kickback', 'band_row', 'band_pulldown', 'band_ham_curl', 'nordic', 'cable_crunch', 'crunch', 'ab_wheel']),
};

/* слот = патерн[@підспецифікація]; порядок у списку — чернетка, далі його впорядковує движок */
const DAY_SLOTS = {
  fbA: ['squat', 'h_push@chest_mid', 'h_pull@back_thick', 'hinge@ham', 'side_delt', 'triceps', 'calves@calf_gastro', 'core', 'quad_iso'],
  fbB: ['hinge@ham', 'h_push@chest_up!comp', 'v_pull@back_width', 'lunge', 'h_push@chest_up!iso', 'rear_delt', 'biceps', 'calves@calf_soleus', 'core'],
  fbC: ['squat', 'v_push', 'v_pull@back_low', 'h_pull@back_thick', 'side_delt', 'v_pull@back_width!iso', 'triceps', 'biceps', 'core'],
  fbD: ['hinge@ham', 'h_push@chest_mid', 'h_pull@back_thick', 'lunge', 'v_push', 'rear_delt', 'biceps', 'calves@calf_gastro', 'core'],
  upper: ['h_push@chest_mid', 'v_pull@back_width', 'v_push', 'h_pull@back_thick', 'side_delt', 'triceps', 'biceps', 'rear_delt'],
  lower: ['squat', 'hinge', 'lunge', 'quad_iso', 'ham_iso', 'calves@calf_gastro', 'core', 'glute_iso'],
  push: ['h_push@chest_mid', 'v_push', 'h_push@chest_up', 'side_delt', 'triceps@tri_long', 'core', 'h_push@chest_mid!iso'],
  pull: ['v_pull@back_width', 'h_pull@back_thick', 'v_pull@back_low', 'rear_delt', 'biceps', 'core', 'biceps'],
  legs: ['squat', 'hinge', 'lunge', 'quad_iso', 'ham_iso', 'glute_iso', 'calves@calf_soleus', 'core'],
};
const DAY_NAME = { fbA: 'Фулбоді A', fbB: 'Фулбоді B', fbC: 'Фулбоді C', fbD: 'Фулбоді D', upper: 'Верх тіла', lower: 'Низ тіла', push: 'Жимовий', pull: 'Тяговий', legs: 'Ноги' };
const SPLITS = { 2: ['fbA', 'fbB'], 3: ['fbA', 'fbB', 'fbC'], 4: ['upper', 'lower', 'upper', 'lower'], 5: ['upper', 'lower', 'push', 'pull', 'legs'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] };
const FULLBODY_SPLITS = { 2: ['fbA', 'fbB'], 3: ['fbA', 'fbB', 'fbC'], 4: ['fbA', 'fbB', 'fbC', 'fbD'] };
const BODY_PART_SPLITS = { 3: ['push', 'pull', 'legs'], 4: ['upper', 'lower', 'upper', 'lower'], 5: ['upper', 'lower', 'push', 'pull', 'legs'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] };

function splitForProfile(p) {
  if (p.programStyle === 'fullbody' && FULLBODY_SPLITS[p.days]) return FULLBODY_SPLITS[p.days];
  if (p.programStyle === 'split' && BODY_PART_SPLITS[p.days]) return BODY_PART_SPLITS[p.days];
  return SPLITS[p.days];
}
/* Стать зберігається як необов'язкова інформація профілю, але не змінює
   пріоритети, обсяг, відпочинок або доступність вправ. Ці параметри точніше
   визначаються ціллю, стажем, відновленням і особистими уподобаннями. */
const SEX = {
  m: { label: 'Чоловік', focus: 'balanced', prio: [], cap: {}, restIso: '60–90 с',
       note: 'Стать не змінює вправи, обсяг або відпочинок. Акцент програми налаштовується окремо за твоєю ціллю.' },
  f: { label: 'Жінка', focus: 'balanced', prio: [], cap: {}, restIso: '60–90 с',
       note: 'Стать не змінює вправи, обсяг або відпочинок. Акцент програми налаштовується окремо за твоєю ціллю.' },
  x: { label: 'Не вказувати', focus: 'balanced', prio: [], cap: {}, restIso: '60–90 с',
       note: 'Нейтральні налаштування; програму визначають ціль, стаж, відновлення та особисті уподобання.' },
};

/* Патерни, з яких збирається день у власній розкладці. Порядок усередині групи —
   від найнавантажуванішого руху до ізоляції підспецифікації. */
const GROUP_SLOTS = {
  chest: ['h_push@chest_mid!comp', 'h_push@chest_up!comp', 'h_push@chest_up!iso', 'h_push@chest_mid!iso'],
  back: ['v_pull@back_width', 'h_pull@back_thick', 'v_pull@back_low', 'h_pull@back_thick!iso', 'v_pull@back_width!iso'],
  quads: ['squat', 'lunge', 'quad_iso', 'squat'],
  hams: ['hinge@ham', 'ham_iso', 'ham_iso'],
  glutes: ['hinge@glute', 'glute_iso', 'glute_iso', 'hinge@glute'],
  delts: ['v_push', 'side_delt', 'rear_delt', 'side_delt'],
  biceps: ['biceps', 'biceps'],
  triceps: ['triceps@tri_long', 'triceps'],
  calves: ['calves@calf_gastro', 'calves@calf_soleus'],
  core: ['core', 'core'],
};
const GROUP_WEIGHT = { chest: 3, back: 4, quads: 3, hams: 2, glutes: 2, delts: 3, biceps: 1, triceps: 1, calves: 1, core: 1 };
// більше рухів на групу за одну сесію майже не додає стимулу, але додає втому й час
const GROUP_CAP = { chest: 4, back: 4, quads: 4, delts: 4, hams: 3, glutes: 3, biceps: 2, triceps: 2, calves: 2, core: 2 };

function customSlots(groups, p) {
  const ceiling = groups.reduce((a, g) => a + GROUP_CAP[g], 0);
  const budget = Math.min(slotCount(p.level, 'custom', p.days) + 1, ceiling);
  const total = groups.reduce((a, g) => a + GROUP_WEIGHT[g], 0) || 1;
  const alloc = groups.map((g) => ({ g, n: Math.min(GROUP_CAP[g], Math.max(1, Math.round((budget * GROUP_WEIGHT[g]) / total))) }));
  let sum = alloc.reduce((a, x) => a + x.n, 0);
  while (sum > budget && alloc.some((x) => x.n > 1)) { const t = alloc.slice().sort((a, b) => b.n - a.n)[0]; t.n -= 1; sum -= 1; }
  while (sum < budget && alloc.some((x) => x.n < GROUP_CAP[x.g])) {
    const t = alloc.filter((x) => x.n < GROUP_CAP[x.g]).sort((a, b) => GROUP_WEIGHT[b.g] / b.n - GROUP_WEIGHT[a.g] / a.n)[0];
    t.n += 1; sum += 1;
  }
  const required = [], extras = [];
  alloc.forEach(({ g, n }) => {
    for (let i = 0; i < n; i++) {
      const slot = { spec: GROUP_SLOTS[g][i % GROUP_SLOTS[g].length], group: g };
      (i === 0 ? required : extras).push(slot);
    }
  });
  return required.concat(extras);
}
const dayLabel = (groups) => groups.map((g) => MUSCLE[g]).join(' + ') || 'День без груп';

const PRIORITY_PATTERN = { chest: ['h_push', 'h_push@chest_up'], back: ['v_pull@back_width', 'h_pull'], quads: ['quad_iso', 'squat'], hams: ['ham_iso', 'hinge@ham'], glutes: ['glute_iso', 'hinge@glute'], delts: ['side_delt', 'rear_delt'], biceps: ['biceps'], triceps: ['triceps'], calves: ['calves'], core: ['core'] };
const FALLBACK = { v_pull: 'h_pull', h_pull: 'v_pull', quad_iso: 'lunge', ham_iso: 'hinge', glute_iso: 'hinge', rear_delt: 'h_pull', side_delt: 'v_push' };

/* ============================================================
   МАКРОЦИКЛИ
   mult — множник обсягу · rb — RIR у базових · ri — RIR в ізоляції
   tech — чи дозволені дроп-сети / часткові повтори · heavy — ротація важкого блоку
   ============================================================ */
const MACRO = {
  beg: [
    { tag: 'Техніка', mult: 1.0, rb: 3, ri: 3, tempo: '3-0-2', note: 'Заходиш у програму. Єдине завдання тижня — вивчити рухи. Ваги свідомо легкі.' },
    { tag: 'Тільки вага', mult: 1.0, rb: 3, ri: 3, tempo: '3-0-2', note: 'Додай найменший доступний крок опору, коли всі заплановані підходи досягли верхньої межі повторів із заданим запасом.' },
    { tag: 'Тільки обсяг', mult: 1.15, rb: 3, ri: 3, tempo: '3-0-2', note: 'Вага й запас повторів фіксовані, додається лише підхід. Так зрозуміло, на що саме реагує тіло.' },
    { tag: 'Тільки вага', mult: 1.15, rb: 3, ri: 3, tempo: '3-0-2', note: 'Обсяг і запас повторів ті самі, змінюється лише робоча вага. Техніка та контроль повторів мають лишатися такими самими.' },
    { tag: 'Делоад', mult: 0.5, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Половина підходів, ваги −40 %. Це запланована частина циклу, а не пропуск.' },
  ],
  int: [
    { tag: 'Реадаптація', mult: 0.85, rb: 3, ri: 3, tempo: '3-0-2', note: 'Вхід у блок. Ваги ~85 % від робочих, відточуєш нові рухи.' },
    { tag: 'Базовий обсяг', mult: 1.0, rb: 3, ri: 2, tempo: '3-0-2', note: 'Повні робочі ваги. З цього тижня запас повторів різний: у базових вправах 3, в ізоляції 2 — втома там, де вона дешевша.' },
    { tag: 'Тільки обсяг I', mult: 1.15, rb: 3, ri: 2, tempo: '3-0-2', tech: true, note: 'Додаються підходи, запас повторів не змінюється. Інтенсивні техніки — максимум 2 підходи на сесію і лише в ізоляції.' },
    { tag: 'Тільки обсяг II', mult: 1.3, rb: 3, ri: 2, tempo: '3-0-2', tech: true, note: 'Пік обсягу блоку. Якщо сон або настрій просіли два тижні поспіль — зупинися тут і йди в делоад.' },
    { tag: 'Менший запас повторів I', mult: 1.15, rb: 2, ri: 1, tempo: '2-1-2', tech: true, note: 'Обсяг повертається до базового, змінюється ЛИШЕ близькість до відмови.' },
    { tag: 'Менший запас повторів II', mult: 1.15, rb: 2, ri: 1, tempo: '2-1-2', tech: true, note: 'Залиш один повтор у запасі в ізоляції та два в базових вправах. Досягати відмови необов’язково.' },
    { tag: 'Делоад', mult: 0.5, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Заплановане полегшення. Тривалість підбирай за відновленням і результатами.' },
  ],
  adv: [
    { tag: 'Делоад + вхід', mult: 0.55, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Блок починається з розвантаження, а не з піку. Ваги 60–65 %. Буде відчуття надлишку сил — це і є пастка тижня.' },
    { tag: 'Реадаптація', mult: 0.75, rb: 3, ri: 3, tempo: '3-0-2', note: 'Ваги ~85–90 %. Відточуєш техніку рухів, які змінилися відносно минулого блоку.' },
    { tag: 'Базовий обсяг', mult: 1.0, rb: 3, ri: 1, tempo: '3-0-2', note: 'Повні робочі ваги. Запас повторів різний для базових вправ та ізоляції: підхід присідів до відмови коштує системної втоми в рази більше за підхід махів, а стимулу додає непропорційно мало.' },
    { tag: 'Обсяг', mult: 1.0, rb: 3, ri: 1, tempo: '3-0-2', tech: true, note: 'За бажанням використай інтенсивні техніки максимум у двох ізоляційних підходах за сесію.' },
    { tag: 'Важкий блок I', mult: 1.0, rb: 3, ri: 1, tempo: '2-1-X', tech: true, heavy: 'A', note: 'Ротація А: перший базовий рух дня йде у 3–6 повторів на 2 підходи. Важчий діапазон додається лише за достатнього стажу, стабільної техніки та переносимості; це не тест максимуму.' },
    { tag: 'Важкий блок II', mult: 1.0, rb: 2, ri: 1, tempo: '2-1-X', tech: true, heavy: 'A', note: 'Та сама ротація. Підвищуй опір найменшим доступним кроком після впевненого виконання запланованих повторів. Повноцінна розминка перед важким рухом обовʼязкова.' },
    { tag: 'Делоад', mult: 0.55, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Плановий делоад перед фінальним блоком. Інтенсивні техніки прибрати повністю.' },
    { tag: 'Тільки обсяг', mult: 1.2, rb: 3, ri: 1, tempo: '3-0-2', tech: true, note: 'Змінюється ОДНА змінна: додаються підходи. Запас повторів лишається як на тижні 3 — інакше не зрозумієш, що спрацювало.' },
    { tag: 'Менший запас повторів I', mult: 1.0, rb: 1, ri: 1, tempo: '2-1-2', tech: true, heavy: 'B', note: 'Зменш обсяг після пікового тижня. Збережи повтор у запасі та перевір якість виконання.' },
    { tag: 'Менший запас повторів II + тест', mult: 1.0, rb: 1, ri: 1, tempo: '2-1-X', tech: true, heavy: 'B', test: true, note: 'За бажанням порівняй контрольний робочий підхід із попереднім блоком за однакової техніки та запасу повторів.' },
    { tag: 'Делоад', mult: 0.55, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Плановий легкий тиждень. Переглянь обсяг наступного блоку за журналом, самопочуттям і прогресом.' },
  ],
};

/* Відсоток від робочої ваги по тижнях. Робоча вага = та, з якою ти зараз
   виконуєш свій цільовий діапазон повторів. Важкий блок множиться додатково:
   3–6 повторів вимагають більше, ніж 6–10. */
const LOADS = {
  beg: [0.85, 0.9, 0.9, 0.95, 0.6],
  int: [0.87, 1.0, 1.0, 1.0, 1.02, 1.02, 0.6],
  adv: [0.6, 0.875, 1.0, 1.0, 1.0, 1.02, 0.6, 1.0, 1.02, 1.04, 0.6],
};
Object.keys(MACRO).forEach((k) => MACRO[k].forEach((w, i) => { w.n = i + 1; w.load = LOADS[k][i]; }));

// Практичні орієнтири, а не універсальні «мінімально ефективні дози».
// Різні цілі мають різний бюджет силової роботи: health/fatloss не повинні
// повторно роздуватися до гіпертрофійних меж після застосування setFactor.
const VOLUME_TARGET = {
  hyper: { beg: [8, 14], int: [11, 19], adv: [14, 23] },
  strength: { beg: [6, 12], int: [8, 15], adv: [10, 18] },
  fatloss: { beg: [5, 10], int: [7, 12], adv: [8, 14] },
  health: { beg: [4, 8], int: [5, 10], adv: [6, 12] },
};
const MUSCLE_CAP = { back: 1.45, quads: 1.35, delts: 1.25, glutes: 1.2, chest: 1.05, hams: 1.0, triceps: 1.05, biceps: 0.95, calves: 0.85, core: 0.85 };
function ageFlags(age) {
  return {
    teen: age < 18,
  };
}

function stableBias(p) {
  let bias = p.level === 'beg' ? 2 : 0;
  if (p.balance === 'cautious') bias += 2;
  if (p.balance === 'support') bias += 4;
  return bias;
}

function focusForPriority(priority) {
  const selected = Array.isArray(priority) ? priority : [];
  const match = Object.entries(FOCUS).find(([, value]) => value.priority.length === selected.length
    && value.priority.every((muscle, index) => muscle === selected[index]));
  return match ? match[0] : 'custom';
}

function isAvoidedExercise(ex, p) {
  const avoid = Array.isArray(p && p.avoid) ? p.avoid : [];
  return avoid.some((key) => {
    if (key === 'barbell') return ex.eq === 'barbell';
    if (key === 'pullups') return ex.eq === 'pullupbar' || ex.needs === 'lowbar';
    return Boolean(AVOID_IDS[key] && AVOID_IDS[key].has(ex.id));
  });
}

function exercisePreferenceScore(ex, p) {
  const bias = stableBias(p);
  let score = 0;
  if (bias > 0) {
    score += (ex.st || 0) * bias;
    score += Math.max(0, (ex.d || 1) - 1) * bias * 0.35;
    if (STABLE_VARIANTS.has(ex.id)) score -= bias * 0.55;
    if (AXIAL_HEAVY.has(ex.id)) score += bias * 0.8;
    if (ex.eq === 'machine' || ex.eq === 'cable') score -= bias * 0.35;
  }

  if (p.focus === 'glutes') {
    if (ex.m === 'glutes') score -= 4;
    if (ex.p === 'glute_iso') score -= 3;
    if (['glute_bridge', 'hip_thrust', 'glute_machine', 'cable_kickback', 'kickback', 'band_abduct'].includes(ex.id)) score -= 3;
    if (['leg_press', 'hack_squat', 'goblet', 'step_up', 'leg_curl'].includes(ex.id)) score -= 2;
    if (['bb_squat', 'front_squat', 'deadlift', 'weighted_dips'].includes(ex.id)) score += 5;
  }
  if (p.focus === 'tone') {
    if (STABLE_VARIANTS.has(ex.id)) score -= 1.5;
    if (AXIAL_HEAVY.has(ex.id) || ex.id === 'weighted_dips') score += 2.5;
  }
  if (p.focus === 'width' && ex.p === 'v_pull' && ex.t === 'comp') score -= 2;
  if (p.focus === 'posture') {
    if (['chest_row', 'cable_row', 'hammer_row', 'cable_face_pull', 'band_face_pull', 'reverse_pecdeck'].includes(ex.id)) score -= 2.5;
    if (ex.id === 'weighted_dips') score += 3;
  }
  if (p.focus === 'athletic' && p.level === 'adv' && ex.t === 'comp') score -= 1.5;

  if (p.goal === 'strength' && p.level === 'adv' && p.balance === 'steady' && ex.eq === 'barbell' && ex.t === 'comp') score -= 3;
  if (p.goal === 'health') {
    if (STABLE_VARIANTS.has(ex.id) || ['machine', 'cable'].includes(ex.eq)) score -= 2;
    if (AXIAL_HEAVY.has(ex.id) || ex.st >= 2) score += 3;
  }
  if (p.goal === 'fatloss') {
    if (ex.t === 'comp' && ex.st <= 1) score -= 1.5;
    if (ex.uni) score += 1;
  }
  return score;
}

function preferExercises(pool, p) {
  if (pool.length < 2) return pool;
  const scores = pool.map((ex) => exercisePreferenceScore(ex, p));
  const best = Math.min(...scores);
  return pool.filter((ex, i) => scores[i] <= best + 0.75);
}

function maxDifficultyFor(p) {
  if (p.level === 'beg' && p.age < 18) return 1;
  if (p.age < 18 || p.level === 'beg') return 2;
  return 3;
}

function meetsExperienceGate(ex, p) {
  const rank = LEVEL_RANK[p.level] ?? 0;
  if (ADVANCED_ONLY.has(ex.id)) return rank >= 2 && p.age >= 18;
  if (REQUIRES_FOUNDATION.has(ex.id)) return rank >= 1;
  return true;
}

const HOME_EQUIPMENT = new Set(['dumbbell', 'band', 'pullupbar', 'lowbar', 'bench', 'inclineBench', 'anchor', 'step', 'nordicSupport']);

function allowedEquipmentFor(p = {}) {
  if (p.place === 'gym') return new Set([...EQUIP_SETS.gym, 'bench', 'inclineBench', 'anchor', 'step', 'nordicSupport', 'abWheel']);
  if (['db', 'band', 'bw'].includes(p.place)) {
    const legacy = new Set(EQUIP_SETS[p.place]);
    if (p.bar) legacy.add('pullupbar');
    return legacy;
  }
  const allowed = new Set(EQUIP_SETS.home);
  const selected = Array.isArray(p.homeEquipment) ? p.homeEquipment : [];
  selected.filter((item) => HOME_EQUIPMENT.has(item)).forEach((item) => allowed.add(item));
  if (allowed.has('inclineBench')) allowed.add('bench');
  return allowed;
}

const hasEquipment = (ex, available) => available.has(ex.eq) && (!ex.needs || available.has(ex.needs))
  && (ex.id !== 'bw_skull' || available.has('bench') || available.has('lowbar'));

function isExerciseAllowed(ex, p) {
  if (!ex || !p) return false;
  const allowed = allowedEquipmentFor(p);
  const limits = Array.isArray(p.limits) ? p.limits : [];
  const basic = (candidate) => hasEquipment(candidate, allowed)
    && candidate.d <= maxDifficultyFor(p)
    && meetsExperienceGate(candidate, p)
    && !isAvoidedExercise(candidate, p)
    && !(candidate.av || []).some((area) => limits.includes(area));
  if (!basic(ex)) return false;
  if (p.balance === 'support' && (ex.st || 0) >= 2) return false;
  return true;
}

// manualOnly-вправи доступні у списку ручних замін, але не потрапляють
// до автоматично згенерованої програми (наприклад, рідкісний треп-гриф).
function isAutoSelectable(ex, p) {
  return !!ex && !ex.manualOnly && isExerciseAllowed(ex, p);
}

const slotSpec = (slot) => typeof slot === 'string' ? slot : slot.spec;
const slotGroup = (slot) => typeof slot === 'string' ? null : slot.group;
const slotPattern = (slot) => slotSpec(slot).split('@')[0].split('!')[0];
const exerciseCoversGroup = (ex, group) => ex.m === group || (ex.s || []).includes(group);

function missingRequestedGroups(day, items = day.items) {
  const requested = day.requestedGroups || [];
  return requested.filter((group) => !items.some((item) => exerciseCoversGroup(item.ex, group)));
}

function removalPreservesGroups(day, index) {
  if (!(day.requestedGroups || []).length) return true;
  const currentMissing = new Set(missingRequestedGroups(day));
  const nextMissing = missingRequestedGroups(day, day.items.filter((_, i) => i !== index));
  return nextMissing.every((group) => currentMissing.has(group));
}

function balancedSlots(full, count, dayIndex, seed) {
  if (count >= full.length) return full.slice();
  const foundation = Math.min(3, count);
  const result = full.slice(0, foundation);
  const extras = full.slice(foundation);
  const need = count - foundation;
  if (need <= 0 || !extras.length) return result;
  const offset = Math.abs((seed || 0) + dayIndex) % extras.length;
  for (let i = 0; i < need; i++) {
    let idx = (Math.floor(((i + 0.5) * extras.length) / need) + offset) % extras.length;
    while (result.includes(extras[idx])) idx = (idx + 1) % extras.length;
    result.push(extras[idx]);
  }
  return result;
}

function ensureWeeklySlot(selected, defs, pattern, protectedPatterns) {
  if (selected.some((slots) => slots.some((spec) => slotPattern(spec) === pattern))) return;
  const dayIndex = defs.findIndex((def) => def.full.some((spec) => slotPattern(spec) === pattern));
  if (dayIndex < 0) return;
  const wanted = defs[dayIndex].full.find((spec) => slotPattern(spec) === pattern);
  const slots = selected[dayIndex];
  let replaceAt = -1;
  for (let i = slots.length - 1; i >= 3; i--) {
    const current = slotPattern(slots[i]);
    if (current !== 'calves' && current !== 'core' && !protectedPatterns.has(current)) { replaceAt = i; break; }
  }
  if (replaceAt >= 0) slots[replaceAt] = wanted;
  else if (slots.length < defs[dayIndex].full.length) slots.push(wanted);
}

/* ============================================================
   ГЕНЕРАТОР
   ============================================================ */
function slotCount(level, type, days) {
  if (type.startsWith('fb')) {
    if (days >= 4) return level === 'beg' ? 4 : level === 'int' ? 5 : 6;
    return level === 'beg' ? 5 : level === 'int' ? 6 : 9;
  }
  if (days >= 6) return level === 'adv' ? 6 : 5;
  if (days === 5) return level === 'adv' ? 7 : 6;
  return level === 'beg' ? 5 : level === 'int' ? 6 : 7;
}
function baseSets(level, days, type) {
  if (type === 'comp') return days <= 3 ? (level === 'beg' ? 3 : level === 'int' ? 4 : 3) : days === 4 ? (level === 'adv' ? 4 : 3) : 3;
  return days >= 5 ? 2 : level === 'beg' ? 2 : days <= 3 && level === 'adv' ? 2 : 3;
}

const LAST_IN_DAY = { calves: 8, core: 9 };
function orderScore(it, p) {
  const e = it.ex;
  if (LAST_IN_DAY[e.p]) return LAST_IN_DAY[e.p];
  const prio = p.priority.includes(e.m);
  if (e.t === 'comp') return prio ? 1 : e.sd >= 2 ? 2 : 3;
  return prio ? 5 : 6;
}

const HEAVY_RANK = { squat: 0, hinge: 0, h_push: 1, v_push: 2, v_pull: 2, h_pull: 2, lunge: 3 };
function markHeavy(day) {
  const h = day.items.map((it, i) => ({ it, i })).filter((x) => x.it.ex.t === 'comp' && HEAVY_RANK[x.it.ex.p] !== undefined)
    .sort((a, b) => HEAVY_RANK[a.it.ex.p] - HEAVY_RANK[b.it.ex.p] || b.it.ex.sd - a.it.ex.sd || a.i - b.i);
  day.heavyA = h[0] ? h[0].i : -1;
  day.heavyB = h[1] ? h[1].i : -1;
  return day;
}

function canSwap(original, candidate, profile) {
  return candidate.p === original.p && candidate.t === original.t && candidate.m === original.m
    && isExerciseAllowed(candidate, profile);
}

function applySwapsToPlan(plan, swaps = {}) {
  if (!plan) return null;
  const days = plan.days.map((day, dayIndex) => {
    const taken = new Set(day.items.map(({ ex }) => ex.id));
    const items = day.items.map((item) => {
      const replacement = swaps[dayIndex + ':' + item.ex.id];
      if (!replacement || taken.has(replacement.id) || !canSwap(item.ex, replacement, plan.profile)) return item;
      taken.add(replacement.id);
      return { ...item, ex: replacement, why: ['Ручна заміна вправи «' + item.ex.n + '» для тієї самої основної групи.'] };
    });
    return markHeavy({ ...day, items });
  });
  return { ...plan, days };
}

function buildPlan(pRaw) {
  const p = sanitizeProfile(pRaw);
  if (!isProfileBuildable(p)) throw new Error('У власній розкладці кожен тренувальний день має містити хоча б одну групу м’язів');
  const allowed = allowedEquipmentFor(p);
  const fl = ageFlags(p.age);
  const available = new Map();
  for (const ex of EX) {
    if (ex.manualOnly || !hasEquipment(ex, allowed)) continue;
    if (!available.has(ex.p)) available.set(ex.p, []);
    available.get(ex.p).push(ex);
  }
  const usedWeek = new Set();
  let counter = 0;

  let counterSeed = ((p.seed || 0) * 7) % 11;
  let combo = {};
  // pick() повертає вправу та пояснення одним обʼєктом — без спільного мутабельного буфера.
  const pick = (spec, usedDay, depth = 0) => {
    const [head, wantType] = spec.split('!');
    const [pattern, wantRg] = head.split('@');
    const why = [];
    const cut = (fn, text) => { const r = pool.filter(fn); if (r.length && r.length < pool.length) { pool = r; if (text) why.push(text); } else if (r.length) pool = r; };

    let pool = available.get(pattern) || [];
    if (p.limits.length) {
      const before = pool.length;
      pool = pool.filter((e) => !(e.av || []).some((a) => p.limits.includes(a)));
      if (pool.length < before) why.push('чутлива зона (' + p.limits.map((l) => LIMIT_LABEL[l]).join(', ') + '): автоматично обрано інший варіант');
    }
    if (p.avoid.length) {
      const before = pool.length;
      pool = pool.filter((e) => !isAvoidedExercise(e, p));
      if (pool.length < before) why.push('особисті побажання: небажані типи вправ виключені з добору');
    }
    const beforeReadiness = pool.length;
    pool = pool.filter((e) => e.d <= maxDifficultyFor(p) && meetsExperienceGate(e, p));
    if (pool.length < beforeReadiness) {
      why.push(fl.teen && p.level === 'beg'
        ? 'підліток-новачок: залишено рухи початкової складності з легкою прогресією навантаження'
        : 'стаж: вправи, що потребують попередньої відносної сили або складного контролю, відкладено до наступного рівня');
    }
    if (p.balance === 'support') {
      const before = pool.length;
      pool = pool.filter((e) => (e.st || 0) <= 1);
      if (pool.length < before) why.push('потрібна опора: рух із високою вимогою до рівноваги замінено стабільним');
    }
    if (!pool.length) { const fb = FALLBACK[pattern]; return fb && depth < 2 ? pick(fb + (wantType ? '!' + wantType : ''), usedDay, depth + 1) : { ex: null, why: [] }; }
    if (wantRg) cut((e) => e.rg === wantRg, 'слот націлений на підспецифікацію «' + REGION[wantRg] + '»');
    if (wantType) cut((e) => e.t === wantType, null);
    // У залі домашні варіанти з резинкою чи без інвентарю лишаються лише тоді, коли жоден
    // тренажер, блок чи вільна вага не проходить за обмеженнями анкети.
    if (p.place === 'gym' && !['core', 'calves'].includes(pattern)) cut((e) => e.eq !== 'bodyweight' && e.eq !== 'band', null);
    if (p.place === 'gym' && pattern === 'core') cut((e) => !GYM_HOME_CORE.has(e.id), null);
    const fd = pool.filter((e) => !usedDay.has(e.id) && (combo[e.p + ':' + e.rg] || 0) < 2);
    if (!fd.length) { const fb = FALLBACK[pattern]; return fb && depth < 2 ? pick(fb, usedDay, depth + 1) : { ex: null, why: [] }; }
    const fresh = fd.filter((e) => !combo[e.p + ':' + e.rg]);
    pool = fresh.length ? fresh : fd;
    const preferred = preferExercises(pool, p);
    if (preferred.length < pool.length) {
      why.push('акцент програми, стаж, ціль і контроль руху: обрано відповідний варіант');
      pool = preferred;
    }
    const fw = pool.filter((e) => !usedWeek.has(e.id)); if (fw.length) pool = fw;
    if (depth > 0) why.push('прямого варіанту під цей слот немає в доступному інвентарі — взято найближчий патерн');
    return { ex: pool[(counter++ + counterSeed) % pool.length], why };
  };

  const pickRequested = (slot, group, usedDay) => {
    const specs = [...new Set([slotSpec(slot), ...(GROUP_SLOTS[group] || [])])];
    for (const spec of specs) {
      const picked = pick(spec, usedDay);
      if (picked.ex && exerciseCoversGroup(picked.ex, group)) return picked;
    }

    const preferredPatterns = new Map((GROUP_SLOTS[group] || []).map((spec, i) => [slotPattern(spec), i]));
    const pool = EX.filter((ex) => !usedDay.has(ex.id) && exerciseCoversGroup(ex, group) && isAutoSelectable(ex, p));
    if (!pool.length) return { ex: null, why: [] };
    const score = (ex) => (ex.m === group ? 0 : 20)
      + (preferredPatterns.has(ex.p) ? preferredPatterns.get(ex.p) : 10)
      + (usedWeek.has(ex.id) ? 3 : 0)
      + ((combo[ex.p + ':' + ex.rg] || 0) * 2)
      + exercisePreferenceScore(ex, p);
    const bestScore = Math.min(...pool.map(score));
    const best = pool.filter((ex) => score(ex) === bestScore).sort((a, b) => a.id.localeCompare(b.id));
    return {
      ex: best[(counter++ + counterSeed) % best.length],
      why: ['власна розкладка: рух гарантовано зберігає обрану групу «' + MUSCLE[group] + '»'],
    };
  };

  const boostLeft = {}, boostUsed = {};
  p.priority.forEach((m) => { boostLeft[m] = p.days >= 5 ? 1 : 2; });

  const defs = p.mode === 'custom'
    ? p.customDays.slice(0, p.days).map((d) => ({
        type: 'custom', name: d.name || dayLabel(d.groups), full: customSlots(d.groups, p), requestedGroups: d.groups.slice(),
      }))
    : splitForProfile(p).map((t) => ({ type: t, name: DAY_NAME[t], full: DAY_SLOTS[t], requestedGroups: [] }));
  const selectedSlots = defs.map((def, dayIndex) => def.type === 'custom'
    ? def.full.slice()
    : balancedSlots(def.full, slotCount(p.level, def.type, p.days), dayIndex, p.seed));
  if (p.mode === 'auto') {
    const protectedPatterns = new Set(p.priority.flatMap((muscle) => (PRIORITY_PATTERN[muscle] || []).map(slotPattern)));
    ensureWeeklySlot(selectedSlots, defs, 'calves', protectedPatterns);
    ensureWeeklySlot(selectedSlots, defs, 'core', protectedPatterns);
  }

  const days = defs.map(({ type, name, full, requestedGroups }, dayIndex) => {
    let slots = selectedSlots[dayIndex].slice();
    // With two or three sessions, keep both a knee and a hip movement
    // on A and B. The weekly calf/core slots may have displaced one.
    if (p.mode === 'auto' && p.days <= 3 && (type === 'fbA' || type === 'fbB')) {
      if (!slots.some(s => slotPattern(s) === 'hinge')) slots.push('hinge@ham');
      if (!slots.some(s => ['squat', 'lunge'].includes(slotPattern(s)))) {
        slots.push(type === 'fbB' && available.get('lunge')?.some(ex => isAutoSelectable(ex, p)) ? 'lunge' : 'squat');
      }
    }
    if (p.mode === 'auto') {
      slots = slots.map(s => ['h_push', 'v_pull'].includes(slotPattern(s)) && !s.includes('!') ? s + '!comp' : s);
    }
    if (p.focus === 'width' && p.mode === 'auto') {
      for (const pattern of ['side_delt', 'v_pull']) {
        if (full.some((s) => slotPattern(s) === pattern) && !slots.some((s) => slotPattern(s) === pattern)) {
          slots.push(pattern === 'v_pull' ? 'v_pull@back_width!comp' : pattern);
        }
      }
      slots = slots.map((s) => s === 'v_pull@back_width' ? s + '!comp' : s);
    }
    p.priority.forEach((mus) => {
      if (p.focus === 'width' && p.mode === 'auto' && (mus === 'delts' || mus === 'back')) return;
      const list = PRIORITY_PATTERN[mus] || [];
      const start = (boostUsed[mus] || 0) % Math.max(1, list.length);
      let pat = null;
      for (let offset = 0; offset < list.length; offset++) {
        const candidate = list[(start + offset) % list.length];
        const base = slotPattern(candidate);
        const already = slots.filter((slot) => (PRIORITY_PATTERN[mus] || []).some((item) => slotPattern(item) === slotPattern(slot))).length;
        if (full.some((slot) => slotPattern(slot) === base) && already < (GROUP_CAP[mus] || 3)) { pat = candidate; break; }
      }
      if (pat && boostLeft[mus] > 0 && slots.length < 10) {
        slots.push(pat); boostLeft[mus] -= 1; boostUsed[mus] = (boostUsed[mus] || 0) + 1;
      }
    });
    const usedDay = new Set();
    combo = {};
    let items = [];
    slots.forEach((slot) => {
      const spec = slotSpec(slot);
      const requestedGroup = slotGroup(slot);
      const alreadyCovered = requestedGroup && items.some((item) => exerciseCoversGroup(item.ex, requestedGroup));
      const { ex, why } = requestedGroup && !alreadyCovered ? pickRequested(slot, requestedGroup, usedDay) : pick(spec, usedDay);
      if (!ex) return;
      usedDay.add(ex.id); usedWeek.add(ex.id);
      combo[ex.p + ':' + ex.rg] = (combo[ex.p + ':' + ex.rg] || 0) + 1;
      items.push({
        ex, base: baseSets(p.level, p.days, ex.t), boost: p.priority.includes(ex.m),
        why: why.slice(), requestedGroup,
      });
    });

    // Якщо частину додаткових слотів довелося зняти, добираємо з патернів цього ж дня.
    const want = slots.length;
    if (items.length < want) {
      for (const slot of full.concat(full)) {
        if (items.length >= want) break;
        const spec = slotSpec(slot);
        const requestedGroup = slotGroup(slot);
        const alreadyCovered = requestedGroup && items.some((item) => exerciseCoversGroup(item.ex, requestedGroup));
        const { ex, why } = requestedGroup && !alreadyCovered ? pickRequested(slot, requestedGroup, usedDay) : pick(spec, usedDay);
        if (!ex) continue;
        usedDay.add(ex.id); usedWeek.add(ex.id);
        combo[ex.p + ':' + ex.rg] = (combo[ex.p + ':' + ex.rg] || 0) + 1;
        items.push({
          ex, base: baseSets(p.level, p.days, ex.t), boost: p.priority.includes(ex.m),
          why: why.slice(), requestedGroup,
        });
      }
    }
    // впорядкування: важке й пріоритетне на свіжу → база → ізоляція → литки → кор
    items = items.map((it, i) => ({ it, i })).sort((a, b) => orderScore(a.it, p) - orderScore(b.it, p) || a.i - b.i).map((x) => x.it);
    // рознесення однакових патернів і підспецифікацій: два вертикальні хвати поспіль конкурують між собою
    const same = (a, b) => a.ex.p === b.ex.p || a.ex.rg === b.ex.rg;
    const tiers = [];
    items.forEach((it) => {
      const key = LAST_IN_DAY[it.ex.p] ? 2 : it.ex.t === 'comp' ? 0 : 1;
      (tiers[key] = tiers[key] || []).push(it);
    });
    tiers.forEach((tier) => {
      for (let i = 0; i < tier.length - 1; i++) {
        if (!same(tier[i], tier[i + 1])) continue;
        for (let j = i + 2; j < tier.length; j++) {
          if (!same(tier[i], tier[j]) && (j + 1 >= tier.length || !same(tier[i + 1], tier[j + 1]))) {
            const t = tier[i + 1]; tier[i + 1] = tier[j]; tier[j] = t; break;
          }
        }
      }
    });
    items = tiers.filter(Boolean).flat();
    items.forEach((it, i) => {
      const w = it.why;
      if (it.boost) w.unshift('пріоритетна група — рух виведено ближче до початку, поки ти свіжий');
      if (i === 0) w.push('перший рух дня: найбільша віддача від свіжої нервової системи');
      if (it.ex.t === 'iso') w.push('додаткова вправа для цільової групи після основних рухів');
      if (LAST_IN_DAY[it.ex.p]) w.push('у кінець сесії — щоб не забирати стабілізацію в базових рухів');
    });
    if (p.focus === 'width' && p.mode === 'auto') {
      const lateral = items.find((item) => item.ex.p === 'side_delt');
      if (lateral && p.level !== 'beg' && !fl.teen) lateral.base = Math.max(3, lateral.base);
    }
    const day = markHeavy({ type, name, items, requestedGroups });
    day.missingGroups = missingRequestedGroups(day);
    return day;
  });

  // Підліткова безпека має діяти на рівні даних тижня, які UI показує напряму.
  const baseWeeks = fl.teen
    ? MACRO[p.level].map((week) => ({
        ...week, heavy: undefined, test: undefined, tech: false,
        tag: week.deload ? 'Легкий тиждень' : 'Техніка й контроль',
        note: 'Працюй під наглядом. Зберігай щонайменше два повтори в запасі та опановуй рух із посильним опором.',
        rb: Math.max(week.rb, 2), ri: Math.max(week.ri, 2),
      }))
    : MACRO[p.level];
  const weeks = baseWeeks.map((week) => {
    if (p.goal === 'hyper') return { ...week };
    const tag = week.deload ? 'Легкий тиждень' : ({ strength: 'Силова робота', fatloss: 'Силова робота', health: 'Здоров’я' })[p.goal];
    if (week.deload) return { ...week, tag, heavy: undefined, test: undefined, tech: false };
    if (p.goal === 'strength') return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      note: 'Силовий тиждень: базові вправи виконуються у рівневому діапазоні повторів, а вага визначається від орієнтовного 1ПМ. Не додавай інтенсивність, якщо техніка або запас повторів не відповідають плану.',
    };
    if (p.goal === 'fatloss') return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      note: 'Щільний силовий тиждень із помірним обсягом і коротшими паузами. Якість повторів важливіша за максимальний пульс; дефіцит енергії створюється харчуванням і загальною активністю.',
    };
    return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      rb: Math.max(week.rb, 3), ri: Math.max(week.ri, 2),
      note: 'Керований силовий тиждень для здоров’я: стабільні рухи, запас повторів і помірний обсяг. Додаткові аеробні хвилини, баланс і рухливість відстежуються у тижневому модулі над силовою сесією.',
    };
  });
  const effectiveTimeCap = Math.min(p.timeCap || 120, 120);
  const plan = { profile: p, flags: fl, weeks, days, effectiveTimeCap, automaticTimeCap: !p.timeCap };

  // Ліміт часу: зменшуємо обсяг і допоміжні вправи, але зберігаємо хоча б одне покриття кожної обраної групи.
  // Within each prescription type, the week with the most sets takes longest.
  const peaks = new Map();
  for (const week of plan.weeks) {
    const kind = week.heavy || (week.deload ? 'deload' : 'standard');
    if (!peaks.has(kind) || week.mult > peaks.get(kind).mult) peaks.set(kind, week);
  }
  const unitTimes = new Map();
  const requiredMinutes = (day, index) => {
    const preparation = warmupMinutes(plan, day);
    return Math.max(...Array.from(peaks.values(), (week) => sessionMinutes(day, week, plan, index, preparation, unitTimes)));
  };
  if (effectiveTimeCap) {
    plan.days.forEach((d, di) => {
      let guard = 0, trimmed = 0;
      // Resolve short sessions by trimming repeated patterns before dropping
      // the only stimulus for a major group on one of its two weekly days.
      const keepGroups = p.mode === 'auto' ? ['chest','back','quads','hams'].filter(group =>
        days.filter(other => other.items.some(it => exerciseCoversGroup(it.ex, group))).length <= 2) : [];
      const lastRemovable = (predicate) => {
        for (let i = d.items.length - 1; i >= 0; i--) {
          if (predicate(d.items[i]) && removalPreservesGroups(d, i) &&
              !keepGroups.some(group => exerciseCoversGroup(d.items[i].ex, group) &&
                !d.items.some((other, j) => i !== j && exerciseCoversGroup(other.ex, group)))) return i;
        }
        return -1;
      };
      while (requiredMinutes(d, di) > effectiveTimeCap && guard++ < 60) {
        // Preserve direct lateral work while a redundant or non-priority set can be reduced.
        const lateralPriority = p.focus === 'width' && p.mode === 'auto' && d.items.some((it) => it.ex.p === 'side_delt');
        const reverse = [...d.items].reverse();
        const isoSet = reverse.find((it) => it.ex.t === 'iso' && it.base > 1 && (!lateralPriority || it.ex.p !== 'side_delt'));
        if (isoSet) { isoSet.base -= 1; trimmed++; continue; }

        if (d.items.length > 3) {
          let cutAt = lastRemovable((it) => it.ex.t === 'iso' && !p.priority.includes(it.ex.m));
          if (cutAt < 0 && lateralPriority) {
            const other = reverse.find((it) => it.ex.t === 'comp' && it.base > 2);
            if (other) { other.base--; trimmed++; continue; }
            cutAt = lastRemovable((it) => it.ex.t === 'comp' && d.items.some((x) => x !== it && x.ex.p === it.ex.p));
          }
          if (cutAt < 0) cutAt = lastRemovable((it) => it.ex.t === 'iso' && (!lateralPriority || it.ex.p !== 'side_delt'));
          if (cutAt < 0 && lateralPriority) {
            const lateral = reverse.find((it) => it.ex.p === 'side_delt' && it.base > 1);
            if (lateral) { lateral.base--; trimmed++; continue; }
            cutAt = lastRemovable((it) => it.ex.p === 'side_delt');
          }
          if (cutAt >= 0) {
            d.items.splice(cutAt, 1); markHeavy(d); trimmed++; continue;
          }
        }

        const compSet = [...d.items].reverse().find((it) => it.ex.t === 'comp' && it.base > 2);
        if (compSet) { compSet.base -= 1; trimmed++; continue; }

        if (d.items.length > 3) {
          let cutAt = lastRemovable((it) => !p.priority.includes(it.ex.m));
          if (cutAt < 0) cutAt = lastRemovable(() => true);
          if (cutAt >= 0) {
            d.items.splice(cutAt, 1); markHeavy(d); trimmed++; continue;
          }
        }
        break;
      }

      // Якщо збереження кожної групи все ще не вкладається у вибраний час,
      // суворо дотримуємося ліміту й явно фіксуємо програмний компроміс.
      let strictGuard = 0;
      while (requiredMinutes(d, di) > effectiveTimeCap && strictGuard++ < 60) {
        const reducible = [...d.items].reverse().find((it) => it.ex.t === 'iso' && it.base > 1)
          || [...d.items].reverse().find((it) => !p.priority.includes(it.ex.m) && it.base > 1)
          || [...d.items].reverse().find((it) => it.base > 1);
        if (reducible) { reducible.base -= 1; trimmed++; d.timeCompromised = true; continue; }
        if (d.items.length > 2) {
          let cutAt = -1;
          for (let i = d.items.length - 1; i >= 0; i--) {
            if (!p.priority.includes(d.items[i].ex.m)) { cutAt = i; break; }
          }
          if (cutAt < 0) cutAt = d.items.length - 1;
          d.items.splice(cutAt, 1); markHeavy(d); trimmed++; d.timeCompromised = true; continue;
        }
        break;
      }
      d.trimmed = trimmed;
      d.capRequiredMinutes = requiredMinutes(d, di);
      d.overCap = d.capRequiredMinutes > effectiveTimeCap;
      d.missingGroups = missingRequestedGroups(d);
    });
  }
  normalizePeakVolume(plan, requiredMinutes);
  if (effectiveTimeCap) plan.days.forEach((day, dayIndex) => {
    day.capRequiredMinutes = requiredMinutes(day, dayIndex);
    day.overCap = day.capRequiredMinutes > effectiveTimeCap;
  });
  plan.days.forEach((day) => { day.underfilled = day.items.length < 4 && !day.trimmed; });
  plan.underfilledDays = plan.days.flatMap((day, index) => day.underfilled ? [index] : []);
  return plan;
}

const isHeavy = (di, idx, week, plan) => {
  const item = plan.days[di]?.items[idx];
  if (!item || item.ex.t !== 'comp' || HEAVY_RANK[item.ex.p] === undefined || plan.profile.goal !== 'hyper') return false;
  return (week.heavy === 'A' && idx === plan.days[di].heavyA) || (week.heavy === 'B' && idx === plan.days[di].heavyB);
};

function targetFor(level, muscle, teen, _sex, goal = 'hyper') {
  const targets = VOLUME_TARGET[goal] || VOLUME_TARGET.hyper;
  const [lo, hi] = targets[level] || targets.int;
  const k = (MUSCLE_CAP[muscle] || 1) * (teen ? 0.8 : 1);
  return [Math.round(lo * k), Math.round(hi * k)];
}
function secondarySetCredit(ex, muscle) {
  if (ex.volumeCredit && Number.isFinite(Number(ex.volumeCredit[muscle]))) return Number(ex.volumeCredit[muscle]);
  if (['h_push', 'v_push'].includes(ex.p)) {
    if (muscle === 'triceps') return 0.5;
    if (muscle === 'delts') return 0.35;
    if (muscle === 'chest') return 0.3;
  }
  if (['h_pull', 'v_pull'].includes(ex.p)) {
    if (muscle === 'biceps') return 0.5;
    if (muscle === 'delts') return 0.25;
  }
  if (['squat', 'lunge'].includes(ex.p)) return muscle === 'glutes' || muscle === 'quads' ? 0.55 : 0.3;
  if (ex.p === 'hinge') {
    if (muscle === 'glutes' || muscle === 'hams') return 0.6;
    if (muscle === 'back') return 0.25;
  }
  return ex.t === 'comp' ? 0.33 : 0.2;
}
function weeklyVolume(plan, week) {
  const byMuscle = {}, byRegion = {}, direct = {};
  plan.days.forEach((d, di) =>
    d.items.forEach((it, i) => {
      const s = setsFor(it, week, plan, isHeavy(di, i, week, plan));
      direct[it.ex.m] = (direct[it.ex.m] || 0) + s;
      byMuscle[it.ex.m] = (byMuscle[it.ex.m] || 0) + s;
      byRegion[it.ex.rg] = (byRegion[it.ex.rg] || 0) + s;
      (it.ex.s || []).forEach((sec) => {
        byMuscle[sec] = (byMuscle[sec] || 0) + s * secondarySetCredit(it.ex, sec);
      });
    })
  );
  return { byMuscle, byRegion, direct };
}

function normalizePeakVolume(plan, requiredMinutes) {
  const peak = plan.weeks.reduce((a, b) => (a.mult > b.mult ? a : b));
  const groups = Object.keys(MUSCLE);
  const bounds = Object.fromEntries(groups.map(group => [group, targetFor(plan.profile.level, group,
    plan.flags.teen, plan.profile.sex, plan.profile.goal)]));
  const all = plan.days.flatMap((day, dayIndex) => day.items.map((item, itemIndex) =>
    ({ item, day, dayIndex, itemIndex })));
  const trimmed = {};
  let guard = 0;

  while (guard++ < 500) {
    const volume = weeklyVolume(plan, peak).byMuscle;
    const over = groups
      .map((muscle) => {
        const [, hi] = bounds[muscle];
        return { muscle, value: Math.round(volume[muscle] || 0), hi };
      })
      .filter((entry) => entry.value > entry.hi)
      .sort((a, b) => (b.value - b.hi) - (a.value - a.hi));
    if (!over.length) break;

    const { muscle } = over[0];
    const candidates = all.filter(({ item }) => item.base > 1 && exerciseCoversGroup(item.ex, muscle))
      .sort((a, b) => {
        const directA = a.item.ex.m === muscle ? 0 : 1;
        const directB = b.item.ex.m === muscle ? 0 : 1;
        const isoA = a.item.ex.t === 'iso' ? 0 : 1;
        const isoB = b.item.ex.t === 'iso' ? 0 : 1;
        const priorityA = plan.profile.priority.includes(a.item.ex.m) ? 1 : 0;
        const priorityB = plan.profile.priority.includes(b.item.ex.m) ? 1 : 0;
        return directA - directB || isoA - isoB || priorityA - priorityB
          || b.dayIndex - a.dayIndex || b.itemIndex - a.itemIndex;
      });

    if (!candidates.length) break;
    const chosen = candidates[0].item;
    chosen.base -= 1;
    if (!chosen.why.includes('обсяг скориговано, щоб піковий тиждень не перевищував верхню межу')) {
      chosen.why.push('обсяг скориговано, щоб піковий тиждень не перевищував верхню межу');
    }
    trimmed[muscle] = (trimmed[muscle] || 0) + 1;
  }

  const added = {};
  const floorBlocked = new Set();
  guard = 0;
  while (guard++ < 200) {
    const volume = weeklyVolume(plan, peak).byMuscle;
    const below = groups.map((muscle) => {
      const [lo] = bounds[muscle];
      return { muscle, value: Math.round(volume[muscle] || 0), lo };
    }).filter((entry) => entry.value < entry.lo && !floorBlocked.has(entry.muscle))
      .sort((a, b) => (b.lo - b.value) - (a.lo - a.value));
    if (!below.length) break;
    const { muscle } = below[0];
    const candidate = all.filter(({ item }) => item.ex.m === muscle && item.base < 6 && !item.volumeFloorBlocked)
      .sort((a, b) => a.item.base - b.item.base || a.dayIndex - b.dayIndex)[0];
    if (!candidate) { floorBlocked.add(muscle); continue; }
    candidate.item.base += 1;
    const candidateVolume = weeklyVolume(plan, peak).byMuscle;
    const exceeds = groups.some((key) => {
      const [, hi] = bounds[key];
      return Math.round(candidateVolume[key] || 0) > hi;
    });
    const exceedsTime = plan.effectiveTimeCap && requiredMinutes(candidate.day, candidate.dayIndex) > plan.effectiveTimeCap;
    if (exceeds || exceedsTime) {
      candidate.item.base -= 1;
      candidate.item.volumeFloorBlocked = true;
      continue;
    }
    if (!candidate.item.why.includes('обсяг доповнено до нижнього орієнтира без перевищення стелі')) {
      candidate.item.why.push('обсяг доповнено до нижнього орієнтира без перевищення стелі');
    }
    added[muscle] = (added[muscle] || 0) + 1;
  }

  const finalVolume = weeklyVolume(plan, peak).byMuscle;
  const unresolved = {}, belowFloor = {};
  groups.forEach((muscle) => {
    const [lo, hi] = bounds[muscle];
    const value = Math.round(finalVolume[muscle] || 0);
    if (value > hi) unresolved[muscle] = { value, hi };
    if (value < lo) belowFloor[muscle] = { value, lo };
  });
  plan.volumeTrimmed = trimmed;
  plan.volumeAdded = added;
  plan.volumeOverCap = unresolved;
  plan.volumeBelowFloor = belowFloor;
}
const restSec = (str) => { const m = str.match(/(\d+)(?:–(\d+))?\s*(хв|с)/); if (!m) return 90; const v = m[2] ? (+m[1] + +m[2]) / 2 : +m[1]; return m[3] === 'хв' ? v * 60 : v; };
// The generator changes only the set counts during trimming. Cache the cost
// of one set by exercise and prescription type within this single build.
function sessionMinutes(day, week, plan, di, preparation = warmupMinutes(plan, day), unitTimes) {
  let sec = 0;
  day.items.forEach((it, i) => {
    const h = isHeavy(di, i, week, plan);
    const sets = setsFor(it, week, plan, h);
    const key = unitTimes && it.ex.id + (h ? ':heavy' : week.deload ? ':light' : ':base');
    if (unitTimes?.has(key)) {
      sec += sets * unitTimes.get(key);
      return;
    }
    const timed = it.ex.u === 'time';
    const amount = prescriptionMidpoint(repsFor(it, plan.profile.goal, week, h, plan), timed ? 45 : 8);
    const tempo = (tempoFor(it, week, h).match(/\d+/g) || ['2', '0', '2']).reduce((a, b) => a + +b, 0) || 4;
    const work = timed ? amount : amount * tempo * (it.ex.alternating ? 2 : 1);
    const rest = restSec(restFor(it, plan, h));
    const unitTime = (work + rest) * (it.ex.uni ? 2 : 1);
    unitTimes?.set(key, unitTime);
    sec += sets * unitTime;
  });
  return Math.round(sec / 60 + preparation);
}

/* Перевірка календаря: чи вистачає годин між сесіями, що вантажать ту саму групу */
function scheduleWarnings(plan) {
  const wd = plan.profile.weekdays || [];
  if (wd.length !== plan.days.length) return [];
  const out = [];
  for (let i = 0; i < plan.days.length; i++) {
    for (let j = i + 1; j < plan.days.length; j++) {
      let gap = wd[j] - wd[i];
      if (gap < 0) gap += 7;
      const back = 7 - gap;
      const hours = Math.min(gap, back) * 24;
      if (hours >= 48) continue;
      const a = new Set(plan.days[i].items.flatMap((it) => [it.ex.m, ...(it.ex.s || [])]));
      const shared = plan.days[j].items.flatMap((it) => [it.ex.m, ...(it.ex.s || [])]).filter((m) => a.has(m) && SLOW_RECOVERY[m]);
      const uniq = [...new Set(shared)];
      if (uniq.length) {
        out.push(WEEKDAYS[wd[i]] + ' → ' + WEEKDAYS[wd[j]] + ' — лише ' + hours + ' год між сесіями, а спільно навантажені: ' +
          uniq.map((m) => MUSCLE[m]).join(', ') + '. Рознеси дні або прийми, що друга сесія піде на недовідновленому.');
      }
    }
  }
  return out;
}

function frequency(plan) {
  const f = {};
  plan.days.forEach((d) => {
    const seen = new Set(d.items.flatMap((it) => [it.ex.m, ...(it.ex.s || [])]));
    seen.forEach((m) => { f[m] = (f[m] || 0) + 1; });
  });
  return f;
}
// ліміт інтенсивних технік: максимум 2 підходи на сесію, лише ізоляція
function techMarks(day, week, plan) {
  if (!week.tech || week.deload || plan?.profile.fatigue || plan?.adaptation || plan?.flags.teen) return new Set();
  const out = new Set();
  day.items.forEach((it, i) => { if (out.size < 2 && it.ex.t === 'iso' && it.ex.u !== 'time' && it.ex.tech) out.add(i); });
  return out;
}
const WARMUP_GUIDES = {
  general: {
    text: '5 хв загальної розминки + суглобова гімнастика',
  },
  externalRotation: {
    text: 'Зовнішня ротація з гумкою 2×15–20 — підготувати обертову манжету, лікоть притиснутий',
    media: { src: 'exercise-media/ext-rotation.webp', alt: 'Зовнішня ротація плеча з гумкою: початкова й кінцева позиції' },
    cue: 'Лікоть притисни до боку, передпліччя відведи назовні без повороту корпусу.',
    err: 'Лікоть відривається від тулуба або рух створюється поворотом спини.',
  },
  supportedBalance: {
    text: 'Баланс біля стійкої опори 2×20–30 с на ногу — із підтримкою для рівноваги',
    media: { src: 'warmup-media/supported-balance.webp', alt: 'Баланс на одній нозі з легкою опорою рукою' },
    cue: 'Лише торкайся опори пальцями, тримай таз рівно й дивись в одну точку.',
    err: 'Повністю висіти на руці, завалювати таз або затримувати дихання.',
  },
  bandAbduction: {
    exerciseId: 'band_abduct',
    text: 'Розведення колін з легкою міні-резинкою сидячи, 2×15',
    media: { src: 'exercise-media/band-abduct-seated.webp', alt: 'Розведення колін сидячи з петлею над колінами' },
    cue: 'Сядь на стійке сидіння. Постав стопи на підлогу, розведи коліна й плавно поверни їх у вихідне положення.',
    err: 'Відрив стоп, розгойдування корпусу або різке зведення колін.',
  },
  legExtension: {
    text: 'Розгинання ніг 1×20 з мінімальною вагою — прогріти колінний суглоб',
    media: { src: 'exercise-media/leg-ext.webp', alt: 'Розгинання ніг у тренажері: початкова й кінцева позиції' },
    cue: 'Використай легку вагу, рухайся плавно й лише в безболісній амплітуді.',
    err: 'Ривок із нижньої точки або важка вага, що змушує відривати таз від сидіння.',
  },
  deadBug: {
    text: 'Мертвий жук 2×8 на бік — увімкнути стабілізацію перед осьовими рухами',
    media: { src: 'exercise-media/dead-bug-v2.webp', alt: 'Мертвий жук: початкова й кінцева позиції' },
    cue: 'Притисни поперек до підлоги й повільно опускай протилежні руку та ногу.',
    err: 'Відривати поперек, поспішати або одночасно опускати руку й ногу з одного боку.',
  },
  wallSlide: {
    text: 'Ковзання руками по стіні 1×10 — повернути комфортну амплітуду плечам перед жимами',
    media: { src: 'warmup-media/wall-slide.webp', alt: 'Ковзання руками по стіні з позиції W у позицію Y' },
    cue: 'Ребра тримай опущеними, ковзай руками вгору лише до комфортної висоти без болю.',
    err: 'Прогинати поперек, тягнути плечі до вух або силоміць притискати руки до стіни.',
  },
  squatHold: {
    text: 'Присідання вагою тіла 1×15 + утримання в нижній точці 20 с — розкачати амплітуду кульшового й гомілковостопного',
    media: { src: 'exercise-media/bw-squat.webp', alt: 'Присідання вагою тіла: верхня й нижня позиції' },
    cue: 'Тримай повну стопу на підлозі, коліна спрямовуй уздовж носків, глибина — контрольована.',
    err: 'Відривати пʼяти, зводити коліна всередину або втрачати нейтральне положення спини.',
  },
};

const warmupGuide = (id) => ({ id, ...WARMUP_GUIDES[id] });

function warmup(plan, day) {
  const out = [];
  const pats = new Set((day ? day.items : []).map((it) => it.ex.p));
  const has = (...xs) => xs.some((x) => pats.has(x));
  const upper = has('h_push', 'v_push', 'v_pull', 'h_pull');
  const legs = has('squat', 'lunge', 'quad_iso');
  const hinge = has('hinge', 'ham_iso');

  out.push(warmupGuide('general'));
  const equipment = allowedEquipmentFor(plan.profile);
  if (equipment.has('band') && equipment.has('anchor') && plan.profile.limits.includes('shoulder') && upper) out.push(warmupGuide('externalRotation'));
  if (plan.profile.balance !== 'steady') out.push(warmupGuide('supportedBalance'));
  if (equipment.has('band') && ['glutes', 'tone'].includes(plan.profile.focus) && (legs || hinge)) out.push(warmupGuide('bandAbduction'));
  if (equipment.has('machine') && plan.profile.limits.includes('knee') && legs) out.push(warmupGuide('legExtension'));
  if (!plan.profile.avoid?.includes('floor') && plan.profile.limits.includes('lowback') && (hinge || legs)) out.push(warmupGuide('deadBug'));
  if (plan.profile.limits.includes('shoulder') && upper) out.push(warmupGuide('wallSlide'));
  if ((legs || hinge) && !plan.profile.limits.includes('knee')) out.push(warmupGuide('squatHold'));

  const first = day?.items?.find((item) => item.ex.t === 'comp')?.ex || day?.items?.[0]?.ex;
  if (!first) return day ? [] : out;
  out.push({
    id: 'rampSets', exerciseId: first.id, u: first.u,
    text: 'Підготуйся до вправи «' + first.n + '». Зроби 2-3 легкі підвідні підходи з посильним опором.',
    media: first && first.media ? { ...first.media } : null,
    cue: first ? 'Повтори техніку вправи «' + first.n + '» з комфортним зусиллям і запасом.' : 'Поступово підведи навантаження до робочого.',
    err: 'Перетворювати підвідні підходи на важкі робочі або різко переходити до повної ваги.',
  });
  return out;
}

function warmupMinutes(plan, day) {
  return warmup(plan, day).reduce((minutes, item) => {
    if (item.id === 'general') return minutes + 5;
    if (item.id === 'rampSets') return minutes + 5;
    if (item.id === 'supportedBalance') return minutes + 2;
    return minutes + 1.5;
  }, 0);
}

const DEFAULT_PROFILE = {
  age: 39, sex: 'm', level: 'adv', days: 3, mode: 'auto', programStyle: 'auto',
  customDays: [{ groups: ['back', 'biceps'] }, { groups: ['chest', 'delts', 'triceps'] }, { groups: ['quads', 'hams', 'glutes', 'calves'] }],
  place: 'gym', homeEquipment: [], bar: true, goal: 'hyper', focus: 'balanced', priority: [], avoid: [], limits: [], balance: 'steady',
  weekdays: [0, 2, 4], timeCap: null, fatigue: false, seed: 0,
};
const DEFAULT_WEEKDAYS = {
  2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5],
};
const PROFILE_VALUES = {
  sex: new Set(['m', 'f', 'x']),
  level: new Set(['beg', 'int', 'adv']),
  mode: new Set(['auto', 'custom']),
  programStyle: new Set(['auto', 'fullbody', 'split']),
  place: new Set(['gym', 'home']),
  goal: new Set(['hyper', 'strength', 'fatloss', 'health']),
  focus: new Set([...Object.keys(FOCUS), 'custom']),
  avoid: new Set(Object.keys(AVOID)),
  balance: new Set(Object.keys(BALANCE)),
  timeCap: new Set([45, 60, 75, 90, 120]),
};
const cloneDefaultProfile = () => ({
  ...DEFAULT_PROFILE,
  homeEquipment: DEFAULT_PROFILE.homeEquipment.slice(),
  priority: DEFAULT_PROFILE.priority.slice(),
  avoid: DEFAULT_PROFILE.avoid.slice(),
  limits: [],
  weekdays: DEFAULT_PROFILE.weekdays.slice(),
  customDays: DEFAULT_PROFILE.customDays.map((day) => ({ ...day, groups: day.groups.slice() })),
});
const uniqueAllowed = (value, allowed, max = Infinity) => {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item) => allowed.has(item)))].slice(0, max);
};
const safeInteger = (value, fallback, min, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

function sanitizeProfile(saved) {
  const fallback = cloneDefaultProfile();
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return fallback;
  const days = safeInteger(saved.days, fallback.days, 2, 6);
  const muscleKeys = new Set(Object.keys(MUSCLE));
  const savedPriority = saved.priority === undefined ? fallback.priority.slice() : uniqueAllowed(saved.priority, muscleKeys, 2);
  const inferredFocus = focusForPriority(savedPriority);
  const legacyHome = { db: ['dumbbell', 'band'], band: ['band'], bw: [] };
  const legacyPlace = Object.prototype.hasOwnProperty.call(legacyHome, saved.place);
  const place = saved.place === 'home' || legacyPlace ? 'home' : PROFILE_VALUES.place.has(saved.place) ? saved.place : fallback.place;
  const selectedHomeEquipment = legacyPlace
    ? legacyHome[saved.place].slice()
    : Array.isArray(saved.homeEquipment) ? uniqueAllowed(saved.homeEquipment, HOME_EQUIPMENT) : [];
  if (place === 'home' && saved.bar === true && (legacyPlace || !Array.isArray(saved.homeEquipment))
    && !selectedHomeEquipment.includes('pullupbar')) selectedHomeEquipment.push('pullupbar');
  const safe = {
    age: safeInteger(saved.age, fallback.age, 14, 70),
    sex: PROFILE_VALUES.sex.has(saved.sex) ? saved.sex : fallback.sex,
    level: PROFILE_VALUES.level.has(saved.level) ? saved.level : fallback.level,
    days,
    mode: PROFILE_VALUES.mode.has(saved.mode) ? saved.mode : fallback.mode,
    programStyle: PROFILE_VALUES.programStyle.has(saved.programStyle) ? saved.programStyle : fallback.programStyle,
    place,
    homeEquipment: selectedHomeEquipment,
    bar: place === 'gym' || selectedHomeEquipment.includes('pullupbar'),
    goal: PROFILE_VALUES.goal.has(saved.goal) ? saved.goal : fallback.goal,
    focus: PROFILE_VALUES.focus.has(saved.focus) ? saved.focus : inferredFocus,
    balance: PROFILE_VALUES.balance.has(saved.balance) ? saved.balance : fallback.balance,
    priority: savedPriority,
    avoid: uniqueAllowed(saved.avoid, PROFILE_VALUES.avoid),
    limits: uniqueAllowed(saved.limits, new Set(Object.keys(LIMIT_LABEL))),
    weekdays: uniqueAllowed(saved.weekdays, new Set([0, 1, 2, 3, 4, 5, 6]), days).sort((a, b) => a - b),
    timeCap: PROFILE_VALUES.timeCap.has(Number(saved.timeCap)) ? Number(saved.timeCap) : null,
    fatigue: typeof saved.fatigue === 'boolean' ? saved.fatigue : false,
    seed: safeInteger(saved.seed, 0, 0, 1000000),
    customDays: [],
  };
  if ((safe.programStyle === 'fullbody' && days > 4) || (safe.programStyle === 'split' && days < 3)) safe.programStyle = 'auto';
  if (safe.weekdays.length !== days) safe.weekdays = DEFAULT_WEEKDAYS[days].slice();
  const sourceDays = Array.isArray(saved.customDays) ? saved.customDays : [];
  safe.customDays = Array.from({ length: days }, (_, i) => {
    const raw = sourceDays[i];
    const name = raw && typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : undefined;
    return { groups: uniqueAllowed(raw && raw.groups, muscleKeys), ...(name ? { name } : {}) };
  });
  return safe;
}

function isProfileBuildable(profile) {
  const safe = sanitizeProfile(profile);
  return safe.mode === 'auto' || (safe.customDays.length === safe.days && safe.customDays.every((day) => day.groups.length > 0));
}
export {
  STABLE_VARIANTS, AXIAL_HEAVY, REQUIRES_FOUNDATION, ADVANCED_ONLY, BALANCE, FOCUS, CUSTOM_FOCUS, AVOID, DAY_SLOTS, SPLITS, FULLBODY_SPLITS, BODY_PART_SPLITS, splitForProfile, SEX,
  GROUP_SLOTS, GROUP_WEIGHT, GROUP_CAP, customSlots, dayLabel,
  PRIORITY_PATTERN, FALLBACK, MACRO, LOADS, HEAVY_LOAD, DEFAULT_LOAD_STEP, roundToStep, loadStepFor, GOAL_CONFIG, GOAL_GUIDANCE, normalizeAnchor, estimated1RM, e1rmConfidence, round2, loadFor, isLoadable,
  REPS, VOLUME_TARGET, MUSCLE_CAP, PROGRESSION, ageFlags, stableBias,
  focusForPriority, isAvoidedExercise, exercisePreferenceScore, preferExercises, maxDifficultyFor, meetsExperienceGate, HOME_EQUIPMENT, allowedEquipmentFor, isExerciseAllowed, isAutoSelectable,
  slotCount, baseSets, LAST_IN_DAY, orderScore, HEAVY_RANK, markHeavy, canSwap, applySwapsToPlan, buildPlan,
  isHeavy, setsFor, rirFor, repsFor, tempoFor, restFor, progressionSuggestion, targetFor, weeklyVolume,
  restSec, sessionMinutes, scheduleWarnings, frequency, techMarks, WARMUP_GUIDES, warmup, warmupMinutes,
  DEFAULT_PROFILE, sanitizeProfile, isProfileBuildable,
};
