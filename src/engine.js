/* ============================================================
   ДВИЖОК — генерація мезоциклу, періодизація, обсяг, розминка.
   Чиста логіка без React: можна тестувати й використовувати окремо від UI.
   ============================================================ */
import { EX } from './data/exercises.js';
import { REGION, MUSCLE, EQUIP_SETS, WEEKDAYS, SLOW_RECOVERY, LIMIT_LABEL } from './data/labels.js';
import {
  RULES, HEAVY_LOAD, DEFAULT_LOAD_STEP, roundToStep, round2, loadStepFor, GOAL_CONFIG, GOAL_GUIDANCE, normalizeAnchor, estimated1RM, e1rmConfidence, loadFor, isLoadable, isAddedLoad, REPS, PROGRESSION, nextStep,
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
// Обережніший вибір для нових програм: глибоке згинання коліна під вагою, розгинання попереку
// з обтяженням і обтяжені бруси після 65 років програма не пропонує.
const CAREFUL = { knee: new Set(['goblet', 'hack_squat']), lowback: new Set(['hyperext']), senior: new Set(['weighted_dips']) };
const isCarefulChoice = (ex, p) => (p.rules || 0) < 3
  || !((p.limits || []).some((limit) => CAREFUL[limit]?.has(ex.id)) || (p.age >= 65 && CAREFUL.senior.has(ex.id)));
// Домашні варіанти кора, для яких у залі є звичніший відповідник (ролик для преса, блок).
const GYM_HOME_CORE = new Set(['slider_rollout']);
const LEVEL_RANK = { beg: 0, int: 1, adv: 2 };
const BALANCE = {
  steady: { label: 'Стабільно', note: 'Доступні всі вправи, що відповідають стажу й цілі.' },
  cautious: { label: 'Іноді нестійко', note: 'Програма частіше обиратиме вправи з опорою та тренажери.' },
  support: { label: 'Потрібна опора', note: 'Вправи, у яких важко тримати рівновагу, програма замінить на стійкіші, якщо є рівноцінні.' },
};

const FOCUS = {
  balanced: { label: 'Збалансовано', priority: [], note: 'Рівномірний розвиток усього тіла.' },
  glutes: { label: 'Сідниці та стегна', priority: ['glutes', 'hams'], note: 'Більше роботи на сідниці й задню поверхню стегна. Стійкі варіанти мають перевагу над складними вправами зі штангою.' },
  tone: { label: 'Все тіло / тонус', priority: ['glutes', 'delts'], note: 'Рівномірна програма з додатковим акцентом на сідниці та плечі.' },
  width: { label: 'Ширина плечей і спини', priority: ['delts', 'back'], note: 'Більше махів у сторони та вертикальних тяг. Підходи саме на середні дельти видно окремо від жимів.' },
  posture: { label: 'Постава та плечі', priority: ['back', 'delts'], note: 'Частіше тяги, вправи на задні дельти й на контроль лопаток.' },
  upper: { label: 'Верх тіла', priority: ['back', 'chest'], note: 'Більше роботи на спину та груди. Низ тіла теж тренується повноцінно.' },
  athletic: { label: 'Сила і спортивність', priority: ['quads', 'back'], note: 'Акцент на великих базових вправах для ніг і спини, які відповідають стажу й рівню техніки.' },
};
const CUSTOM_FOCUS = { label: 'Власний акцент', note: 'Пріоритетні групи обрано вручну.' };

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
const DAY_NAME = { fbA: 'Все тіло · A', fbB: 'Все тіло · B', fbC: 'Все тіло · C', fbD: 'Все тіло · D', upper: 'Верх тіла', lower: 'Низ тіла', push: 'Жимовий', pull: 'Тяговий', legs: 'Ноги' };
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
       note: 'Стать не впливає на вправи, кількість підходів і відпочинок. Акцент програми обери окремо, під свою ціль.' },
  f: { label: 'Жінка', focus: 'balanced', prio: [], cap: {}, restIso: '60–90 с',
       note: 'Стать не впливає на вправи, кількість підходів і відпочинок. Акцент програми обери окремо, під свою ціль.' },
  x: { label: 'Не вказувати', focus: 'balanced', prio: [], cap: {}, restIso: '60–90 с',
       note: 'Це ні на що не вплине: програма залежить від цілі, стажу, відновлення та вподобань.' },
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
    { tag: 'Техніка', mult: 1.0, rb: 3, ri: 3, tempo: '3-0-2', note: 'Перший тиждень програми. Завдання одне: вивчити рухи. Якщо техніка псується, бери легшу вагу, ніж у плані.' },
    { tag: 'Додаємо вагу', mult: 1.0, rb: 3, ri: 3, tempo: '3-0-2', note: 'Коли в усіх запланованих підходах виходить верхня межа повторів із запланованим запасом, додай найменший доступний крок ваги.' },
    { tag: 'Додаємо підходи', mult: 1.15, rb: 3, ri: 3, tempo: '3-0-2', note: 'Вага й запас повторів ті самі, додається лише підхід. Так видно, на що саме реагує тіло.' },
    { tag: 'Додаємо вагу', mult: 1.15, rb: 3, ri: 3, tempo: '3-0-2', note: 'Кількість підходів і запас ті самі. Вага зростає там, де повтори вже дійшли до верхньої межі. Техніка має лишатися такою самою чистою.' },
    { tag: 'Розвантаження за потреби', mult: 0.5, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Легкий тиждень: підходів удвічі менше, вага приблизно на чверть легша. Якщо сил повно й результати ростуть, його можна пропустити та почати нову програму.' },
  ],
  int: [
    { tag: 'Плавний вхід', mult: 0.85, rb: 3, ri: 3, tempo: '3-0-2', note: 'Початок програми. Вага вже майже робоча, але підходів менше, а в кожному лишай три повтори в запасі. Відточуй нові рухи.' },
    { tag: 'Базовий обсяг', mult: 1.0, rb: 3, ri: 2, tempo: '3-0-2', note: 'Підходів стає стільки, скільки потрібно для основної роботи. Відтепер запас різний: у базових вправах 3, в ізоляції 2, бо ізоляція втомлює менше.' },
    { tag: 'Додаємо підходи I', mult: 1.15, rb: 3, ri: 2, tempo: '3-0-2', tech: true, note: 'Додаються підходи, запас повторів той самий. Дроп-сети та інші інтенсивні прийоми роби лише в ізоляції й не більше ніж у 2 підходах за тренування.' },
    { tag: 'Додаємо підходи II', mult: 1.3, rb: 3, ri: 2, tempo: '3-0-2', tech: true, note: 'Цього тижня підходів найбільше. Якщо сон або настрій погіршилися вже два тижні поспіль, зупинись тут і переходь до розвантаження.' },
    { tag: 'Менший запас повторів I', mult: 1.15, rb: 2, ri: 1, tempo: '2-1-2', tech: true, note: 'Підходів знову менше. Змінюється лише запас: тепер зупиняйся ближче до відмови.' },
    { tag: 'Менший запас повторів II', mult: 1.15, rb: 2, ri: 1, tempo: '2-1-2', tech: true, note: 'Залиш один повтор у запасі в ізоляції та два в базових вправах. Доходити до відмови необов’язково.' },
    { tag: 'Розвантаження', mult: 0.5, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Запланований легкий тиждень: підходів удвічі менше, вага приблизно на чверть легша. Скільки він триватиме, вирішуй за відновленням і результатами.' },
  ],
  adv: [
    { tag: 'Плавний вхід', mult: 0.75, rb: 3, ri: 3, tempo: '3-0-2', note: 'Початок програми: підходів менше, а запас більший. Відточуй техніку вправ, які змінилися порівняно з минулою програмою.' },
    { tag: 'Повертаємо обсяг', mult: 0.9, rb: 3, ri: 3, tempo: '3-0-2', note: 'Підходів уже майже як зазвичай, а запас повторів той самий. Наступного тижня почнеться повна робота.' },
    { tag: 'Базовий обсяг', mult: 1.0, rb: 3, ri: 1, tempo: '3-0-2', note: 'Підходів стає стільки, скільки потрібно для основної роботи. У базових вправах запас більший, ніж в ізоляції: присідання майже до відмови втомлюють помітно сильніше, ніж махи, а для росту м’язів додають небагато.' },
    { tag: 'Обсяг', mult: 1.0, rb: 3, ri: 1, tempo: '3-0-2', tech: true, note: 'За бажанням додай дроп-сети чи інші інтенсивні прийоми, але не більше ніж у двох ізоляційних підходах за тренування.' },
    { tag: 'Важкий блок I', mult: 1.0, rb: 3, ri: 1, tempo: '2-1-X', tech: true, heavy: 'A', note: 'Першу базову вправу дня роби важче: 2 підходи по 3–6 повторів. Це підходить, лише якщо стажу вистачає, техніка стабільна й навантаження переноситься добре. Перевіряти максимум тут не потрібно.' },
    { tag: 'Важкий блок II', mult: 1.0, rb: 2, ri: 1, tempo: '2-1-X', tech: true, heavy: 'A', note: 'Важка вправа та сама. Коли впевнено виконуєш заплановані повтори, додай найменший доступний крок ваги. Перед важкою вправою обовʼязково повноцінно розімнися.' },
    { tag: 'Розвантаження', mult: 0.55, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Заплановане розвантаження перед останнім відрізком програми: підходів майже вдвічі менше, вага приблизно на чверть легша. Дроп-сети та інші інтенсивні прийоми прибери повністю.' },
    { tag: 'Додаємо підходи', mult: 1.2, rb: 3, ri: 1, tempo: '3-0-2', tech: true, note: 'Змінюється лише одне: додаються підходи. Запас повторів такий, як на третьому тижні, інакше не зрозумієш, що саме спрацювало.' },
    { tag: 'Менший запас повторів I', mult: 1.0, rb: 1, ri: 1, tempo: '2-1-2', tech: true, heavy: 'B', note: 'Після найважчого тижня зроби менше підходів. Залишай один повтор у запасі й стеж за технікою.' },
    { tag: 'Менший запас повторів II + контрольний підхід', mult: 1.0, rb: 1, ri: 1, tempo: '2-1-X', tech: true, heavy: 'B', test: true, note: 'За бажанням зроби контрольний робочий підхід і порівняй його з попередньою програмою. Техніка й запас мають бути такі самі.' },
    { tag: 'Розвантаження', mult: 0.55, rb: 4, ri: 4, tempo: '3-1-3', deload: true, note: 'Запланований легкий тиждень. Подивись у журнал, оціни самопочуття та прогрес і виріши, скільки підходів потрібно в наступній програмі.' },
  ],
};

/* Відсоток від робочої ваги по тижнях. Робоча вага = та, з якою ти зараз
   виконуєш свій цільовий діапазон повторів. Важкий блок множиться додатково:
   3–6 повторів вимагають більше, ніж 6–10. */
const LOADS = {
  beg: [0.85, 0.9, 0.9, 0.95, 0.75],
  int: [0.87, 1.0, 1.0, 1.0, 1.02, 1.02, 0.75],
  adv: [0.875, 0.95, 1.0, 1.0, 1.0, 1.02, 0.75, 1.0, 1.02, 1.04, 0.75],
};
Object.keys(MACRO).forEach((k) => MACRO[k].forEach((w, i) => { w.n = i + 1; w.load = LOADS[k][i]; }));

// Практичні орієнтири, а не універсальні «мінімально ефективні дози».
// Різні цілі мають різний бюджет силової роботи: health/fatloss не повинні
// повторно роздуватися до гіпертрофійних меж після застосування setFactor.
const VOLUME_TARGET = {
  hyper: { beg: [8, 14], int: [10, 19], adv: [10, 23] },
  strength: { beg: [6, 12], int: [8, 15], adv: [10, 18] },
  fatloss: { beg: [5, 10], int: [7, 12], adv: [8, 14] },
  health: { beg: [4, 8], int: [5, 10], adv: [6, 12] },
};
// До цієї кількості генератор добирає підходи, якщо вистачає часу. Недобором
// вважається лише менше за нижню межу з VOLUME_TARGET.
const VOLUME_FILL = { hyper: { int: 11, adv: 14 } };
// Найменша тижнева доза з помітним ростом (препринт Pelland et al.).
const MIN_WEEKLY_SETS = 4;
const MUSCLE_CAP = { back: 1.45, quads: 1.35, delts: 1.25, glutes: 1.2, chest: 1.05, hams: 1.0, triceps: 1.05, biceps: 0.95, calves: 0.85, core: 0.85 };
function ageFlags(age) {
  return {
    teen: age < 18,
    senior: age >= 65,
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
    && isCarefulChoice(candidate, p)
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
      return { ...item, ex: replacement, why: ['Замінено вручну: раніше тут була вправа «' + item.ex.n + '» на ту саму групу м’язів.'] };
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
      pool = pool.filter((e) => !(e.av || []).some((a) => p.limits.includes(a)) && isCarefulChoice(e, p));
      if (pool.length < before) why.push('чутлива зона (' + p.limits.map((l) => LIMIT_LABEL[l]).join(', ') + '): програма обрала інший варіант');
    }
    if (p.avoid.length) {
      const before = pool.length;
      pool = pool.filter((e) => !isAvoidedExercise(e, p));
      if (pool.length < before) why.push('враховано твої виключення: небажаних вправ серед варіантів немає');
    }
    const beforeReadiness = pool.length;
    pool = pool.filter((e) => e.d <= maxDifficultyFor(p) && meetsExperienceGate(e, p) && isCarefulChoice(e, p));
    if (pool.length < beforeReadiness) {
      why.push(fl.teen && p.level === 'beg'
        ? 'для підлітка-новачка залишено прості вправи, у яких легко поступово додавати навантаження'
        : 'за стажем: вправи, які потребують більше сили або складнішої техніки, відкладено до наступного рівня');
    }
    if (p.balance === 'support') {
      const before = pool.length;
      pool = pool.filter((e) => (e.st || 0) <= 1);
      if (pool.length < before) why.push('потрібна опора: вправу, у якій важко тримати рівновагу, замінено на стійкішу');
    }
    if (!pool.length) { const fb = FALLBACK[pattern]; return fb && depth < 2 ? pick(fb + (wantType ? '!' + wantType : ''), usedDay, depth + 1) : { ex: null, why: [] }; }
    // Після 65 років на день досить однієї вправи, що сильно навантажує хребет.
    if (fl.senior && p.rules >= 3 && [...usedDay].some((id) => AXIAL_HEAVY.has(id))) cut((e) => !AXIAL_HEAVY.has(e.id), null);
    if (wantRg) cut((e) => e.rg === wantRg, 'на цьому місці потрібна вправа на ділянку «' + REGION[wantRg] + '»');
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
      why.push('вправа підходить за акцентом програми, стажем, ціллю та рівновагою');
      pool = preferred;
    }
    const fw = pool.filter((e) => !usedWeek.has(e.id)); if (fw.length) pool = fw;
    if (depth > 0) why.push('точно такої вправи для твого обладнання немає, тож обрано найближчу за рухом');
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
      why: ['додано, щоб у твоїй розкладці точно була група «' + MUSCLE[group] + '»'],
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
    // Нова програма починає з повного набору груп, а зайве за часом прибирає вже потім.
    if (p.rules >= 3) for (const pattern of ['biceps', 'triceps', 'calves', 'core']) {
      if (selectedSlots.some((slots) => slots.some((slot) => slotPattern(slot) === pattern))) continue;
      const target = defs.map((def, index) => ({ index, slot: def.full.find((slot) => slotPattern(slot) === pattern) }))
        .filter(({ slot }) => slot).sort((a, b) => selectedSlots[a.index].length - selectedSlots[b.index].length)[0];
      if (target) selectedSlots[target.index].push(target.slot);
    }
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
    if (p.rules >= 3) items = separateCompounds(items);
    items.forEach((it, i) => {
      const w = it.why;
      if (it.boost) w.unshift('це пріоритетна група, тож вправа стоїть ближче до початку, поки сил більше');
      if (i === 0) w.push('перша вправа дня: її найкраще робити зі свіжими силами');
      if (it.ex.t === 'iso') w.push('додаткова вправа на цю групу після основних');
      if (LAST_IN_DAY[it.ex.p]) w.push('стоїть наприкінці, щоб м’язи-стабілізатори не втомилися до базових вправ');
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
  const youngBeginner = fl.teen && p.level === 'beg';
  const baseWeeks = fl.teen
    ? MACRO[p.level].map((week, index) => ({
        ...week, heavy: undefined, test: undefined, tech: false,
        tag: week.deload ? 'Легкий тиждень' : 'Техніка й контроль',
        note: 'Тренуйся під наглядом. Залишай щонайменше два повтори в запасі й вивчай рухи з посильною вагою.',
        rb: Math.max(week.rb, 2), ri: Math.max(week.ri, 2),
        ...(youngBeginner && index < 2 ? {
          entry: true, tag: 'Вчимося рухатися',
          note: 'Тренуйся під наглядом. Перші два тижні бери легку вагу, з якою підхід дається без зусиль. Якщо після останнього повтору сил лишається ще багато, так і має бути: зараз важлива техніка.',
        } : {}),
      }))
    : fl.senior
      ? MACRO[p.level].map((week) => ({
          ...week, heavy: undefined, test: undefined, tech: false,
          rb: Math.max(week.rb, 2), ri: Math.max(week.ri, 2),
          ...(week.heavy || week.tech ? {
            tag: week.mult > 1 ? 'Додаємо підходи' : 'Базовий обсяг',
            note: 'Залишай щонайменше два повтори в запасі й контролюй кожен рух. Дроп-сетів і важких підходів на кілька повторів у цій програмі немає.',
          } : week.ri < 2 ? { note: 'Повна кількість підходів. Залишай щонайменше два повтори в запасі й контролюй кожен рух.' } : {}),
        }))
      : MACRO[p.level];
  const weeks = baseWeeks.map((week) => {
    if (p.goal === 'hyper' || week.entry) return { ...week };
    const tag = week.deload ? 'Легкий тиждень' : ({ strength: 'Силова робота', fatloss: 'Силова робота', health: 'Здоров’я' })[p.goal];
    if (week.deload) return { ...week, tag, heavy: undefined, test: undefined, tech: false };
    if (p.goal === 'strength') return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      note: 'Силовий тиждень. Кількість повторів у базових вправах підібрано за стажем і віком, а вага розрахована з твоїх записаних підходів. Якщо техніка або запас не відповідають плану, не додавай навантаження.',
    };
    if (p.goal === 'fatloss') return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      note: 'Силовий тиждень із помірною кількістю підходів і коротшими паузами. Якість повторів важливіша за максимальний пульс. Дефіцит калорій створюють харчування й загальна активність.',
    };
    return {
      ...week, tag, heavy: undefined, test: undefined, tech: false,
      rb: Math.max(week.rb, 3), ri: Math.max(week.ri, 2),
      note: 'Помірний силовий тиждень для здоров’я: стійкі вправи, повтори в запасі й небагато підходів. Аеробну активність, баланс і рухливість відмічай у «Плані здоров’я на тиждень» на вкладці «Сьогодні».',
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
  if (p.rules >= 3) distributeSets(plan, requiredMinutes);
  else if (effectiveTimeCap) {
    plan.days.forEach((d, di) => {
      let guard = 0, trimmed = 0;
      // Resolve short sessions by trimming repeated patterns before dropping
      // the only stimulus for a major group on one of its two weekly days.
      const keepGroups = p.mode === 'auto' ? ['chest','back','quads','hams'].filter(group =>
        days.filter(other => other.items.some(it => exerciseCoversGroup(it.ex, group))).length <= 2) : [];
      // Єдину за тиждень вправу на групу не прибираємо, поки можна скоротити щось інше:
      // без неї литки чи прес лишилися б майже без роботи.
      const onlyWork = (item) => {
        if (p.mode !== 'auto' || !(p.rules >= 2)) return false;
        const all = days.flatMap((other) => other.items);
        const helping = all.reduce((sum, it) => sum + ((it.ex.s || []).includes(item.ex.m) ? it.base * SECONDARY_SET_CREDIT : 0), 0);
        return helping < MIN_WEEKLY_SETS && all.filter((it) => it.ex.m === item.ex.m).length === 1;
      };
      const lastRemovable = (predicate, protect = true) => {
        for (let i = d.items.length - 1; i >= 0; i--) {
          if (predicate(d.items[i]) && !(protect && onlyWork(d.items[i])) && removalPreservesGroups(d, i) &&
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
          if (cutAt < 0) cutAt = lastRemovable((it) => !p.priority.includes(it.ex.m), false);
          if (cutAt < 0) cutAt = lastRemovable(() => true, false);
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
  if (!(p.rules >= 3)) normalizePeakVolume(plan, requiredMinutes);
  if (effectiveTimeCap) plan.days.forEach((day, dayIndex) => {
    day.capRequiredMinutes = requiredMinutes(day, dayIndex);
    day.overCap = day.capRequiredMinutes > effectiveTimeCap;
  });
  plan.days.forEach((day) => { day.underfilled = day.items.length < 4 && !day.trimmed; });
  plan.underfilledDays = plan.days.flatMap((day, index) => day.underfilled ? [index] : []);
  return plan;
}

/* ============================================================
   РОЗПОДІЛ ПІДХОДІВ (правила 3)
   ============================================================ */
// Дві базові вправи на ту саму групу поспіль не стоять, якщо в цьому дні є чим їх розділити.
const clash = (a, b) => a && b && a.ex.t === 'comp' && b.ex.t === 'comp' && a.ex.m === b.ex.m;
const clashes = (items) => items.reduce((sum, item, index) => sum + (clash(item, items[index + 1]) ? 1 : 0), 0);
function separateCompounds(source) {
  let items = source.slice();
  for (let guard = 0; guard < 12; guard += 1) {
    const at = items.findIndex((item, index) => clash(item, items[index + 1]));
    if (at < 0) return items;
    const now = clashes(items), next = items[at + 1].ex;
    const options = items.flatMap((item, index) => {
      if (index === at || index === at + 1) return [];
      const rest = items.filter((_, i) => i !== index), place = rest.indexOf(items[at + 1]);
      const moved = [...rest.slice(0, place), item, ...rest.slice(place)];
      if (clashes(moved) >= now) return [];
      const { ex } = item;
      // Краще інша базова; ізоляція м’яза, який допомагатиме в наступній вправі, - крайній варіант.
      const cost = ex.t === 'comp' ? (index === 0 ? 2.5 : 0)
        : (next.s || []).includes(ex.m) ? 4 : ex.p === 'core' && AXIAL_HEAVY.has(next.id) ? 3 : LAST_IN_DAY[ex.p] ? 1.5 : 1;
      return [{ moved, cost: cost + Math.abs(index - at) * 0.05 }];
    });
    if (!options.length) return items;
    items = options.sort((a, b) => a.cost - b.cost)[0].moved;
  }
  return items;
}

// Пари ізоляції: поки одна група працює, інша відпочиває. Базових вправ у парах немає.
const OPPOSITE = { biceps: 'triceps', triceps: 'biceps', quads: 'hams', hams: 'quads', chest: 'back', back: 'chest', calves: 'core', core: 'calves' };
function pairIsolation(items) {
  const lastCompound = items.findLastIndex((item) => item.ex.t === 'comp');
  const tail = items.slice(lastCompound + 1).map((item) => ({ ...item, pair: undefined })), result = [];
  let number = 0;
  const free = (item) => item.ex.t === 'iso' && !item.ex.uni;
  while (tail.length) {
    const first = tail.shift();
    const partners = !free(first) ? [] : tail.filter((item) => free(item) && item.ex.m !== first.ex.m
      && !(item.ex.s || []).includes(first.ex.m) && !(first.ex.s || []).includes(item.ex.m));
    const partner = partners.find((item) => OPPOSITE[first.ex.m] === item.ex.m) || partners[0];
    if (!partner) { result.push(first); continue; }
    tail.splice(tail.indexOf(partner), 1);
    number += 1;
    result.push({ ...first, pair: number }, { ...partner, pair: number });
  }
  return [...items.slice(0, lastCompound + 1).map((item) => ({ ...item, pair: undefined })), ...result];
}

const SET_CEILING = 4;
/* Спершу кожна вправа отримує мінімум підходів, зайві за часом вправи відпадають, а решту часу
   ділимо по одному підходу: щоразу тій групі, яка найдалі від свого орієнтира. */
function distributeSets(plan, requiredMinutes) {
  const p = plan.profile, cap = plan.effectiveTimeCap;
  const peak = plan.weeks.reduce((a, b) => (a.mult > b.mult ? a : b));
  const usual = plan.weeks.find((week) => !week.deload && !week.entry && week.mult >= 1) || peak;
  const groups = Object.keys(MUSCLE);
  const bounds = Object.fromEntries(groups.map((group) => [group, targetFor(p.level, group, plan.flags.teen, p.sex, p.goal)]));
  const goal = Object.fromEntries(groups.map((group) => [group, Math.max(MIN_WEEKLY_SETS, volumeFill(p.level, group, plan.flags.teen, p.goal))]));
  const wanted = p.mode === 'custom' ? groups.filter((group) => plan.days.some((day) => day.requestedGroups.includes(group))) : groups;
  const original = plan.days.map((day) => day.items);
  // Звичайний тиждень залишає кілька хвилин на ті підходи, які додадуться пізніше.
  const minutes = (day, index) => sessionMinutes(day, usual, plan, index), reserve = 4;
  const fits = (day, index) => minutes(day, index) <= cap - reserve;
  const covers = (day, group) => day.items.some((item) => exerciseCoversGroup(item.ex, group));

  const attempt = (paired) => {
    const dropped = plan.days.map(() => 0);
    plan.days.forEach((day, index) => {
      day.items = original[index].map((item) => ({ ...item, why: item.why.slice(), base: 2, max: undefined, pair: undefined }));
      day.timeCompromised = false;
      if (paired) day.items = pairIsolation(day.items);
      markHeavy(day);
    });
    const rearrange = (day) => { day.items = separateCompounds(day.items); if (paired) day.items = pairIsolation(day.items); markHeavy(day); };
    plan.days.forEach((day, index) => {
      const keep = p.mode === 'auto' ? ['chest', 'back', 'quads', 'hams'].filter((group) => plan.days.filter((other) => covers(other, group)).length <= 2) : [];
      while (!fits(day, index) && day.items.length > 2) {
        const volume = weeklyVolume(plan, usual).byMuscle;
        const rate = (item, i) => {
          const others = day.items.filter((_, j) => j !== i), { m } = item.ex;
          if (!removalPreservesGroups(day, i)) return -20;
          if (keep.some((group) => exerciseCoversGroup(item.ex, group) && !others.some((other) => exerciseCoversGroup(other.ex, group)))) return -10;
          const alone = plan.days.flatMap((other) => other.items).filter((other) => other.ex.m === m).length === 1;
          return volume[m] / goal[m] - (alone ? 3 : 0) - (p.priority.includes(m) ? 2 : 0) + (item.ex.t === 'iso' ? 0.1 : 0) + i * 0.01;
        };
        const scores = day.items.map(rate), best = scores.indexOf(Math.max(...scores));
        if (scores[best] <= -10 && day.items.some((item) => item.base > 1)) {
          const heavy = day.items.findLast((item) => item.ex.t === 'iso' && item.base > 1) || day.items.findLast((item) => item.base > 1);
          heavy.base -= 1; day.timeCompromised = true;
          continue;
        }
        if (scores[best] <= -10) day.timeCompromised = true;
        day.items.splice(best, 1); dropped[index] += 1; rearrange(day);
      }
      while (!fits(day, index) && day.items.some((item) => item.base > 1)) {
        day.items.findLast((item) => item.base > 1).base -= 1; day.timeCompromised = true;
      }
    });
    // За шести днів навіть мінімум може вийти за верхню межу: тоді зайвий підхід чи вправу знімаємо.
    for (let guard = 0; guard < 60; guard += 1) {
      const top = weeklyVolume(plan, peak).byMuscle, over = groups.find((group) => Math.round(top[group] || 0) > bounds[group][1]);
      if (!over) break;
      const spare = plan.days.flatMap((day) => day.items.map((item) => ({ day, item }))).filter(({ item }) => item.ex.m === over);
      const extra = spare.findLast(({ day, item }) => item.ex.t === 'iso' && day.items.length > 3 && spare.length > 2) || spare.findLast(({ item }) => item.base > 1);
      if (!extra) break;
      if (extra.item.ex.t === 'iso' && extra.day.items.length > 3 && spare.length > 2) {
        extra.day.items.splice(extra.day.items.indexOf(extra.item), 1); rearrange(extra.day);
      } else extra.item.base -= 1;
    }
    const blocked = new Set(), entries = () => plan.days.flatMap((day, dayIndex) => day.items.map((item) => ({ item, day, dayIndex })));
    const all = entries();
    for (let guard = 0; guard < 400; guard += 1) {
      const normal = weeklyVolume(plan, usual).byMuscle;
      const behind = groups.map((group) => {
        const lacks = (normal[group] || 0) < MIN_WEEKLY_SETS;
        const ratio = (normal[group] || 0) / goal[group] / (p.priority.includes(group) ? 1.4 : 1);
        return { group, ratio: lacks ? ratio - 10 : ratio, open: lacks || Math.round(normal[group] || 0) < goal[group] * (p.priority.includes(group) ? 1.2 : 1) };
      }).filter(({ group, open }) => open && !blocked.has(group)).sort((a, b) => a.ratio - b.ratio);
      if (!behind.length) break;
      const { group } = behind[0];
      const ceiling = p.priority.includes(group) ? SET_CEILING + 1 : SET_CEILING;
      const candidate = all.filter(({ item }) => item.ex.m === group && item.base < ceiling && !item.full)
        .sort((a, b) => a.item.base - b.item.base || a.dayIndex - b.dayIndex)[0];
      if (!candidate) { blocked.add(group); continue; }
      candidate.item.base += 1;
      const after = weeklyVolume(plan, peak).byMuscle;
      if (groups.some((key) => Math.round(after[key] || 0) > bounds[key][1]) || !fits(candidate.day, candidate.dayIndex)) {
        candidate.item.base -= 1; candidate.item.full = true;
      }
    }
    all.forEach(({ item }) => { delete item.full; });
    const volumeMinimum = ensureMinimumDose(plan, (day, index) => minutes(day, index) + reserve, bounds, peak);
    // Далі підходи додаються лише там, де найважчий тиждень ще вміщується в обраний час.
    const count = (item, week) => setsFor({ ...item, max: undefined }, week, plan, false);
    all.forEach(({ item }) => { item.max = Math.max(1, count(item, usual)); });
    plan.days.forEach((day, index) => {
      while (requiredMinutes(day, index) > cap) {
        const spare = day.items.findLast((item) => item.max > 1);
        if (spare) { spare.max -= 1; continue; }
        // По одному підходу, а легкий тиждень із повільним темпом усе одно задовгий: зайва остання вправа.
        const at = day.items.findLastIndex((_, place) => removalPreservesGroups(day, place));
        if (day.items.length <= 2 || at < 0) break;
        day.items.splice(at, 1); dropped[index] += 1; rearrange(day);
      }
    });
    for (let round = 0; round < 2; round += 1) {
      const now = weeklyVolume(plan, peak).byMuscle;
      entries().sort((a, b) => (now[a.item.ex.m] || 0) / goal[a.item.ex.m] - (now[b.item.ex.m] || 0) / goal[b.item.ex.m]).forEach(({ item, day, dayIndex }) => {
        if (count(item, peak) <= item.max) return;
        item.max += 1;
        const after = weeklyVolume(plan, peak).byMuscle;
        if (requiredMinutes(day, dayIndex) > cap || groups.some((key) => Math.round(after[key] || 0) > bounds[key][1])) item.max -= 1;
      });
    }
    const top = weeklyVolume(plan, peak).byMuscle, normal = weeklyVolume(plan, usual).byMuscle;
    const score = wanted.reduce((sum, group) => sum + Math.min(1, (normal[group] || 0) / goal[group]) - ((normal[group] || 0) < MIN_WEEKLY_SETS ? 0.5 : 0), 0);
    return { score, volumeMinimum, top, days: plan.days.map((day, index) => ({ ...day, dropped: dropped[index] })) };
  };

  let result = attempt(false);
  // Пари лише тоді, коли часу справді бракує, і не для тих, кому важлива довша пауза чи опора.
  if (result.score < wanted.length - 0.3 && !plan.flags.senior && !plan.flags.teen && p.balance === 'steady' && p.goal !== 'health') {
    const paired = attempt(true);
    if (paired.score > result.score + 0.25) result = paired;
  }
  plan.days = result.days;
  plan.days.forEach((day, index) => {
    const peakSets = original[index].length;
    day.trimmed = day.dropped + (day.items.length < peakSets ? 1 : 0);
    day.capRequiredMinutes = requiredMinutes(day, index);
    day.overCap = day.capRequiredMinutes > cap;
    day.missingGroups = missingRequestedGroups(day);
    delete day.dropped;
    day.items.forEach((item) => {
      if (item.pair) item.why.push('стоїть у парі: поки одна група працює, інша відпочиває, тож за той самий час вдається зробити більше');
      else delete item.pair;
    });
  });
  plan.volumeMinimum = result.volumeMinimum;
  plan.volumeTrimmed = {}; plan.volumeAdded = {}; plan.volumeOverCap = {}; plan.volumeBelowFloor = {};
  groups.forEach((group) => {
    const [lo, hi] = bounds[group], value = Math.round(result.top[group] || 0);
    if (value > hi) plan.volumeOverCap[group] = { value, hi };
    if (value < lo) plan.volumeBelowFloor[group] = { value, lo };
  });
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
  // Для великих груп множник піднімає лише верхню межу: нижній орієнтир для всіх однаковий.
  return [Math.round(lo * Math.min(k, teen ? 0.8 : 1)), Math.round(hi * k)];
}
function volumeFill(level, muscle, teen, goal) {
  const lo = VOLUME_FILL[goal]?.[level] ?? (VOLUME_TARGET[goal] || VOLUME_TARGET.hyper)[level][0];
  return Math.round(lo * (MUSCLE_CAP[muscle] || 1) * (teen ? 0.8 : 1));
}
// Допоміжний підхід рахуємо за половину: такий облік найкраще пояснює
// результати досліджень тижневого обсягу (Pelland et al., 2026).
const SECONDARY_SET_CREDIT = 0.5;
function weeklyVolume(plan, week) {
  const byMuscle = {}, byRegion = {}, direct = {};
  plan.days.forEach((d, di) =>
    d.items.forEach((it, i) => {
      const s = setsFor(it, week, plan, isHeavy(di, i, week, plan));
      direct[it.ex.m] = (direct[it.ex.m] || 0) + s;
      byMuscle[it.ex.m] = (byMuscle[it.ex.m] || 0) + s;
      byRegion[it.ex.rg] = (byRegion[it.ex.rg] || 0) + s;
      (it.ex.s || []).forEach((sec) => {
        byMuscle[sec] = (byMuscle[sec] || 0) + s * SECONDARY_SET_CREDIT;
      });
    })
  );
  return { byMuscle, byRegion, direct };
}

/* Кожна група має отримати щонайменше MIN_WEEKLY_SETS у звичайний тиждень. Якщо час
   уже вичерпано, підхід переходить від групи з найбільшим запасом обсягу того ж дня.
   Повертає групи, для яких це не вдалося. */
function ensureMinimumDose(plan, requiredMinutes, bounds, peak) {
  const usual = plan.weeks.find((week) => !week.deload && !week.entry && week.mult >= 1) || peak;
  const custom = plan.profile.mode === 'custom';
  const groups = Object.keys(MUSCLE).filter((muscle) => !custom || plan.days.some((day) => day.requestedGroups.includes(muscle)));
  const volumeOf = (muscle, volume = weeklyVolume(plan, usual).byMuscle) => volume[muscle] || 0;
  const tooMuch = () => {
    const volume = weeklyVolume(plan, peak).byMuscle;
    return Object.keys(MUSCLE).some((key) => Math.round(volume[key] || 0) > bounds[key][1]);
  };
  const missing = {};
  groups.forEach((muscle) => {
    const own = plan.days.flatMap((day, dayIndex) => day.items.filter((item) => item.ex.m === muscle).map((item) => ({ item, day, dayIndex })));
    let guard = 0;
    while (volumeOf(muscle) < MIN_WEEKLY_SETS && guard++ < 12) {
      const start = weeklyVolume(plan, usual).byMuscle;
      const met = groups.filter((key) => volumeOf(key, start) >= MIN_WEEKLY_SETS);
      const done = own.filter(({ item }) => item.base < 6).sort((a, b) => a.item.base - b.item.base).some(({ item, day, dayIndex }) => {
        const saved = day.items.map((entry) => entry.base);
        const fits = () => !plan.effectiveTimeCap || requiredMinutes(day, dayIndex) <= plan.effectiveTimeCap;
        item.base += 1;
        let swaps = 0;
        while (!fits() && swaps++ < 4) {
          const volume = weeklyVolume(plan, usual).byMuscle;
          const spare = (entry) => volumeOf(entry.ex.m, volume) / Math.max(1, bounds[entry.ex.m][0]);
          const donor = day.items.filter((entry) => entry.ex.m !== muscle && !plan.profile.priority.includes(entry.ex.m)
            && entry.base > (entry.ex.t === 'comp' ? 2 : 1) && volumeOf(entry.ex.m, volume) - 1 >= MIN_WEEKLY_SETS)
            .sort((a, b) => spare(b) - spare(a))[0];
          if (!donor) break;
          donor.base -= 1;
        }
        const after = weeklyVolume(plan, usual).byMuscle;
        if (fits() && !tooMuch() && met.every((key) => volumeOf(key, after) >= MIN_WEEKLY_SETS)) return true;
        day.items.forEach((entry, index) => { entry.base = saved[index]; });
        return false;
      });
      if (!done) break;
    }
    if (volumeOf(muscle) < MIN_WEEKLY_SETS) missing[muscle] = Math.round(volumeOf(muscle) * 10) / 10;
  });
  return missing;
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
    if (!chosen.why.includes('кількість підходів змінено, щоб у найважчий тиждень не вийти за верхню межу')) {
      chosen.why.push('кількість підходів змінено, щоб у найважчий тиждень не вийти за верхню межу');
    }
    trimmed[muscle] = (trimmed[muscle] || 0) + 1;
  }

  const added = {};
  const floorBlocked = new Set();
  guard = 0;
  while (guard++ < 200) {
    const volume = weeklyVolume(plan, peak).byMuscle;
    const below = groups.map((muscle) => {
      const lo = volumeFill(plan.profile.level, muscle, plan.flags.teen, plan.profile.goal);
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
    if (!candidate.item.why.includes('додано підходи, щоб дійти до нижнього орієнтира й не вийти за верхню межу')) {
      candidate.item.why.push('додано підходи, щоб дійти до нижнього орієнтира й не вийти за верхню межу');
    }
    added[muscle] = (added[muscle] || 0) + 1;
  }

  plan.volumeMinimum = ensureMinimumDose(plan, requiredMinutes, bounds, peak);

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
const PAIR_CHANGE = 20;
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
  // У парі пауза спільна: між двома вправами лише перехід.
  day.items.forEach((it, i) => {
    const mate = day.items[i + 1];
    if (!it.pair || mate?.pair !== it.pair) return;
    const count = (item, at) => setsFor(item, week, plan, isHeavy(di, at, week, plan));
    const shared = Math.min(restSec(restFor(it, plan, false)), restSec(restFor(mate, plan, false))) - PAIR_CHANGE;
    sec -= Math.min(count(it, i), count(mate, i + 1)) * Math.max(0, shared);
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
        out.push(WEEKDAYS[wd[i]] + ' і ' + WEEKDAYS[wd[j]] + ': між тренуваннями лише ' + hours + ' год, а працюють ті самі групи: ' +
          uniq.map((m) => MUSCLE[m]).join(', ') + '. Рознеси ці дні або зваж, що до другого тренування м’язи не встигнуть відновитися.');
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
  if (!week.tech || week.deload || plan?.profile.fatigue || plan?.adaptation || plan?.flags.teen || plan?.flags.senior) return new Set();
  const out = new Set();
  day.items.forEach((it, i) => { if (out.size < 2 && it.ex.t === 'iso' && it.ex.u !== 'time' && it.ex.tech) out.add(i); });
  return out;
}
const WARMUP_GUIDES = {
  general: {
    text: '5 хв загальної розминки й суглобова гімнастика',
  },
  externalRotation: {
    text: 'Зовнішня ротація з резинкою 2×15–20, лікоть притиснутий. Готує обертову манжету плеча',
    media: { src: 'exercise-media/ext-rotation.webp', alt: 'Зовнішня ротація плеча з резинкою: початкова й кінцева позиції' },
    cue: 'Притисни лікоть до боку й відводь передпліччя назовні, не повертаючи корпус.',
    err: 'Лікоть відривається від тулуба або замість руки повертається корпус.',
  },
  supportedBalance: {
    text: 'Стояння на одній нозі біля стійкої опори, 2×20–30 с на кожну ногу',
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
    text: 'Розгинання ніг 1×20 з мінімальною вагою, щоб розігріти коліна',
    media: { src: 'exercise-media/leg-ext.webp', alt: 'Розгинання ніг у тренажері: початкова й кінцева позиції' },
    cue: 'Візьми легку вагу, рухайся плавно й лише там, де не болить.',
    err: 'Ривок із нижньої точки або завелика вага, через яку таз відривається від сидіння.',
  },
  deadBug: {
    text: 'Мертвий жук 2×8 на кожен бік, щоб підготувати корпус до вправ із навантаженням на хребет',
    media: { src: 'exercise-media/dead-bug-v2.webp', alt: 'Мертвий жук: початкова й кінцева позиції' },
    cue: 'Притисни поперек до підлоги й повільно опускай протилежні руку та ногу.',
    err: 'Відривати поперек, поспішати або одночасно опускати руку й ногу з одного боку.',
  },
  wallSlide: {
    text: 'Ковзання руками по стіні 1×10, щоб плечі рухалися вільніше перед жимами',
    media: { src: 'warmup-media/wall-slide.webp', alt: 'Ковзання руками по стіні з позиції W у позицію Y' },
    cue: 'Не випинай ребра. Ковзай руками вгору лише до тієї висоти, де зручно й не болить.',
    err: 'Прогинати поперек, тягнути плечі до вух або силоміць притискати руки до стіни.',
  },
  squatHold: {
    text: 'Присідання з вагою тіла 1×15, потім 20 с утримання внизу, щоб розім’яти кульшові та гомілковостопні суглоби',
    media: { src: 'exercise-media/bw-squat.webp', alt: 'Присідання вагою тіла: верхня й нижня позиції' },
    cue: 'Стій на всій стопі, коліна спрямовуй уздовж носків. Присідай так глибоко, як можеш під контролем.',
    err: 'Відривати пʼяти, зводити коліна всередину або округлювати спину.',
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
    text: 'Підготуйся до вправи «' + first.n + '». Зроби 2–3 легкі розминочні підходи з посильною вагою.',
    media: first && first.media ? { ...first.media } : null,
    cue: first ? 'Повтори рух вправи «' + first.n + '» легко, з великим запасом.' : 'Поступово підведи навантаження до робочого.',
    err: 'Перетворювати розминочні підходи на важкі робочі або різко переходити до повної ваги.',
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
    ...(Number.isInteger(saved.rules) && saved.rules >= 2 && saved.rules <= RULES ? { rules: saved.rules } : {}),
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
  PRIORITY_PATTERN, FALLBACK, MACRO, LOADS, HEAVY_LOAD, DEFAULT_LOAD_STEP, roundToStep, loadStepFor, GOAL_CONFIG, GOAL_GUIDANCE, normalizeAnchor, estimated1RM, e1rmConfidence, round2, loadFor, isLoadable, isAddedLoad, nextStep,
  REPS, VOLUME_TARGET, MIN_WEEKLY_SETS, MUSCLE_CAP, PROGRESSION, ageFlags, stableBias,
  focusForPriority, isAvoidedExercise, exercisePreferenceScore, preferExercises, maxDifficultyFor, meetsExperienceGate, HOME_EQUIPMENT, allowedEquipmentFor, isExerciseAllowed, isAutoSelectable,
  slotCount, baseSets, LAST_IN_DAY, orderScore, HEAVY_RANK, markHeavy, canSwap, applySwapsToPlan, buildPlan,
  isHeavy, setsFor, rirFor, repsFor, tempoFor, restFor, progressionSuggestion, targetFor, weeklyVolume,
  restSec, sessionMinutes, scheduleWarnings, frequency, techMarks, WARMUP_GUIDES, warmup, warmupMinutes,
  RULES, DEFAULT_PROFILE, sanitizeProfile, isProfileBuildable,
};
