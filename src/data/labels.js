/* ============================================================
   ДОВІДНИКИ Й ТЕКСТИ — спільні для движка (engine.js) та UI.
   Тримаємо окремо від логіки, щоб зміна формулювання не вимагала
   чіпати generation-код, а переклад на іншу мову — лише цей файл.
   ============================================================ */
const REGION = {
  chest_up: 'Груди · верх (ключична частина)', chest_mid: 'Груди · середина',
  back_width: 'Спина · ширина', back_thick: 'Спина · товщина', back_low: 'Спина · низ найширших', erect: 'Спина · розгиначі',
  delt_front: 'Дельта передня', delt_side: 'Дельта середня', delt_rear: 'Дельта задня',
  bi: 'Біцепс', tri: 'Трицепс', tri_long: 'Трицепс · довга головка',
  quad: 'Квадрицепс', ham: 'Задня поверхня стегна', glute: 'Сідничні',
  calf_gastro: 'Литка · литковий', calf_soleus: 'Литка · камбалоподібний',
  core: 'Прес / кор', cuff: 'Обертова манжета',
};


const REGION_GROUP = {
  chest_up: 'chest', chest_mid: 'chest', back_width: 'back', back_thick: 'back', back_low: 'back', erect: 'back',
  delt_front: 'delts', delt_side: 'delts', delt_rear: 'delts', bi: 'biceps', tri: 'triceps', tri_long: 'triceps',
  quad: 'quads', ham: 'hams', glute: 'glutes', calf_gastro: 'calves', calf_soleus: 'calves', core: 'core', cuff: 'cuff',
};


const MUSCLE = { chest: 'Груди', back: 'Спина', quads: 'Квадрицепс', hams: 'Задня поверхня стегна', glutes: 'Сідничні', delts: 'Дельти', biceps: 'Біцепс', triceps: 'Трицепс', calves: 'Литки', core: 'Прес / кор' };


const UNI_SIDE = { squat: 'ногу', lunge: 'ногу', hinge: 'ногу', calves: 'ногу', quad_iso: 'ногу', ham_iso: 'ногу', glute_iso: 'ногу', h_pull: 'руку', side_delt: 'руку', cuff: 'руку' };


// Форма слова за числом: 1 повтор, 2 повтори, 5 повторів.
const plural = (n, one, few, many) => {
  const ten = Math.abs(n) % 10, hundred = Math.abs(n) % 100;
  if (ten === 1 && hundred !== 11) return one;
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many;
};

const uniLabel = (ex) => (ex.uni || ex.alternating ? 'на кожну ' + (UNI_SIDE[ex.p] || 'сторону') : '');


const EQUIP_SETS = {
  gym: ['barbell', 'dumbbell', 'machine', 'cable', 'band', 'bodyweight', 'pullupbar', 'dipstation', 'lowbar'],
  home: ['bodyweight'],
  db: ['dumbbell', 'band', 'bodyweight'],
  band: ['band', 'bodyweight'],
  bw: ['bodyweight'],
};


const PLACE_LABEL = { gym: 'Зал', home: 'Вдома', db: 'Гантелі вдома', band: 'Резинки', bw: 'Вага тіла' };
const HOME_EQUIPMENT_LABEL = { step: 'Стійка платформа', nordicSupport: 'Фіксатор гомілок', dumbbell: 'Гантелі', band: 'Резинки', pullupbar: 'Турнік', lowbar: 'Низька перекладина або кільця', bench: 'Тренувальна лава', inclineBench: 'Регульована лава', anchor: 'Кріплення для резинки' };


const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];


const SLOW_RECOVERY = { hams: 48, back: 48, quads: 48, chest: 48, glutes: 48 };


const LIMIT_LABEL = { knee: 'коліна', lowback: 'поперек', shoulder: 'плечі' };


const LEVEL_LABEL = { beg: 'Новачок', int: 'Середній', adv: 'Просунутий' };


const GOAL_LABEL = { hyper: 'Збільшення м’язової маси', strength: 'Сила', fatloss: 'Зниження ваги', health: 'Здоров’я' };


const DAY_NAME = { fbA: 'Все тіло · A', fbB: 'Все тіло · B', fbC: 'Все тіло · C', upper: 'Верх тіла', lower: 'Низ тіла', push: 'Жимовий', pull: 'Тяговий', legs: 'Ноги' };


const SPLIT_NOTE = {
  2: 'Два тренування на все тіло. Скільки разів працює кожна група, видно в тижневому обсязі.',
  3: 'Три тренування на все тіло з різними акцентами. Підходить за будь-якого стажу, якщо навантаження рівномірно розподілене між днями.',
  4: 'Двічі верх тіла і двічі низ, тож роботу на кожну частину розподілено на два дні.',
  5: 'На початку тижня верх і низ тіла, далі жимовий день, тяговий день і ноги.',
  6: 'Жимовий день, тяговий день і ноги, усе двічі на тиждень. Потрібні стабільний сон і графік.',
};

const PROGRAM_STYLE_LABEL = { auto: 'Підібрати автоматично', fullbody: 'Фулбоді', split: 'Спліт' };

const PROGRAM_STYLE_NOTE = {
  fullbody: {
    2: 'Два тренування на все тіло. Як часто працюватиме кожна група, залежить від часу й доступних вправ.',
    3: 'Три тренування на все тіло з різними акцентами. Навантаження рівномірно розподілене на тиждень.',
    4: 'Чотири коротші тренування на все тіло: м’язи працюють частіше, але вправ за раз менше.',
  },
  split: {
    3: 'Жимовий день, тяговий день і ноги.',
    4: 'Два тренування на верх тіла і два на низ. Скільки разів працює кожна група, видно в тижневому обсязі.',
    5: 'Спершу верх і низ тіла, потім жимовий день, тяговий день і ноги. Це поширений комбінований спліт.',
    6: 'Жимовий день, тяговий день і ноги, усе двічі на тиждень. Потрібно добре відновлюватися.',
  },
};

const programStyleNote = (style, days) => style === 'auto'
  ? SPLIT_NOTE[days]
  : (PROGRAM_STYLE_NOTE[style] && PROGRAM_STYLE_NOTE[style][days]) || SPLIT_NOTE[days];

export {
  REGION, REGION_GROUP, MUSCLE, UNI_SIDE, plural, uniLabel, EQUIP_SETS, PLACE_LABEL, HOME_EQUIPMENT_LABEL,
  WEEKDAYS, SLOW_RECOVERY, LIMIT_LABEL, LEVEL_LABEL, GOAL_LABEL, DAY_NAME, SPLIT_NOTE,
  PROGRAM_STYLE_LABEL, PROGRAM_STYLE_NOTE, programStyleNote,
};

// Повна назва для першої появи на екрані й у файлах; далі всюди коротко «запас».
export const RESERVE_FULL = 'Запас, або RIR (Reps In Reserve, повтори в запасі),';
