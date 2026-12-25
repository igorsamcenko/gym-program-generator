// Вага тіла й обміри. Живуть лише в журналі людини: у посилання та звіти не потрапляють.
export const MEASURES = [
  ['weight', 'Вага тіла', 'кг', 20, 400], ['waist', 'Талія', 'см', 30, 250], ['chest', 'Груди', 'см', 40, 250],
  ['hips', 'Стегна по сідницях', 'см', 40, 250], ['thigh', 'Стегно', 'см', 20, 150], ['arm', 'Плече', 'см', 10, 100],
];

export function cleanBody(value) {
  if (!Array.isArray(value)) return [];
  const days = new Map();
  value.forEach((raw) => {
    if (!raw || typeof raw !== 'object' || !/^\d{4}-\d{2}-\d{2}$/u.test(raw.date) || Number.isNaN(Date.parse(raw.date))) return;
    const entry = { date: raw.date };
    MEASURES.forEach(([key, , , min, max]) => {
      const number = raw[key] == null || raw[key] === '' ? NaN : Number(raw[key]);
      if (number >= min && number <= max) entry[key] = Math.round(number * 10) / 10;
    });
    if (Object.keys(entry).length > 1) days.set(entry.date, entry);
  });
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-1000);
}

// Один запис на день: повторний доповнює той самий.
export function addBody(list, entry) {
  const current = cleanBody(list), same = current.find((item) => item.date === entry.date);
  return cleanBody([...current.filter((item) => item !== same), { ...same, ...entry }]);
}

export const mergeBody = (base, other) => cleanBody([...(other || []), ...(base || [])]);
export const localDay = (at = new Date()) => {
  const date = new Date(at);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};
