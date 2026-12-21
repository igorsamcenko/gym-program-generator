// Portable v2 exports from konstruktor-harchuvannya. Never merge a whole diet into training state.
const goals = { gain: 'hyper', loss: 'fatloss', maintain: 'health' };
const frequency = new Map([[0, 'без тренувань'], [0.05, '1-2 на тиждень'], [0.1, '3-4 на тиждень'],
  [0.16, '5-6 на тиждень'], [0.22, 'щодня або двічі на день']]);

export function nutritionPreview(file) {
  const p = file?.profile;
  if (file?.v !== 2 || !Array.isArray(file.days) || !file.settings || !p ||
      !Object.hasOwn(goals, p.goal) || !frequency.has(p.training) || !['m', 'f'].includes(p.sex)) {
    throw new Error('Вибери JSON-файл програми з конструктора харчування.');
  }
  if (!Number.isInteger(p.age) || p.age < 18 || p.age > 70 || p.ageRestricted) {
    throw new Error('Для перенесення анкети потрібен вік від 18 до 70 років.');
  }
  return { age: p.age, sex: p.sex, goal: goals[p.goal], frequency: frequency.get(p.training) };
}

export function isTrainingBackup(file) {
  const profile = file?.profile;
  return Boolean(profile && typeof profile === 'object' && !Array.isArray(profile) &&
    !('training' in profile) && !Array.isArray(file.days) &&
    ('level' in profile || 'place' in profile || 'swaps' in file || 'anchors' in file || 'journal' in file));
}
