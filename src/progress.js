// Дані для вкладки «Прогрес» і списку клієнтів. Чиста логіка без React.
import { isAddedLoad } from './engine.js';
import { localDay } from './bodyLog.js';

const logged = (set) => Number(set?.reps) > 0;
const strength = (set) => set.weight * (1 + (set.reps + (set.rir || 0)) / 30);

// Одна точка на тренування. Для вправ із вагою це розрахунковий максимум, інакше - додаткова вага або повтори.
export function exerciseSeries(history = []) {
  const all = new Map();
  history.forEach((session) => (session.exercises || []).forEach((exercise) => {
    const sets = (exercise.sets || []).filter(logged);
    if (!sets.length) return;
    if (!all.has(exercise.exerciseId)) all.set(exercise.exerciseId, { id: exercise.exerciseId, name: exercise.name, days: [] });
    const item = all.get(exercise.exerciseId);
    item.name = exercise.name;
    item.days.push({ id: session.id, at: session.completedAt, sets });
  }));
  return [...all.values()].map(({ id, name, days }) => {
    const added = isAddedLoad({ id }), weighted = days.some((day) => day.sets.some((set) => set.weight > 0));
    const kind = !weighted ? 'reps' : added ? 'added' : 'max';
    const points = days.flatMap((day) => {
      const usable = kind === 'max' ? day.sets.filter((set) => set.weight > 0 && set.reps <= 15 && !(set.rir > 5)) : day.sets;
      if (!usable.length) return [];
      const value = (set) => (kind === 'max' ? strength(set) : kind === 'added' ? set.weight || 0 : set.reps);
      const best = usable.reduce((top, set) => (value(set) > value(top) ? set : top));
      return [{ id: day.id, at: day.at, value: Math.round(value(best) * 10) / 10, best, sets: day.sets }];
    });
    return { id, name, kind, points };
  }).filter((item) => item.points.length).sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name, 'uk-UA'));
}

const DAY = 86400000;
// Що тренерові варто знати про людину сьогодні. Понеділок у розкладі має номер 0.
export function clientStatus(state, now = new Date()) {
  const history = state.history || [], last = history.at(-1);
  const today = (now.getDay() + 6) % 7, days = state.profile?.weekdays || [];
  const idle = last ? Math.floor((now.getTime() - Date.parse(last.completedAt)) / DAY) : null;
  const ready = state.built !== false && !state.screeningRequired;
  const doneToday = !!last && localDay(last.completedAt) === localDay(now);
  // Найдовша перерва між днями розкладу плюс два дні запасу.
  const gap = days.length ? Math.max(...days.map((day, index) => ((days[(index + 1) % days.length] - day + 7) % 7) || 7)) : 7;
  return {
    today: ready && days.includes(today) && !doneToday,
    doneToday,
    behind: ready && idle != null && idle > gap + 2,
    idle,
    pain: Math.max(0, ...(last?.exercises || []).map((exercise) => Number(exercise.pain) || 0)),
  };
}
export const lastSeen = (client) => Math.max(0, ...[client.savedAt, client.state.history?.at(-1)?.completedAt].map((value) => Date.parse(value)).filter(Number.isFinite));

// Зміни в давньому записі: дата, підходи та нотатки. Ідентифікатор лишається той самий.
export function editSession(session, { date, exercises = session.exercises, note = session.note }) {
  const next = { ...session, exercises };
  if (note && note.trim()) next.note = note.trim(); else delete next.note;
  if (date && date !== localDay(session.completedAt)) {
    const [year, month, day] = date.split('-').map(Number), at = new Date(session.completedAt);
    at.setFullYear(year, month - 1, day);
    next.completedAt = at.toISOString();
  }
  return next;
}

const BACKUP_KEY = 'tk-backup-at', LATER_KEY = 'tk-backup-later';
// Нагадуємо про копію, коли є що втрачати: щонайменше три тренування й 14 днів без копії.
export function needsBackup(sessions, { stamp, later, now = Date.now() }) {
  if (sessions < 3 || (Date.parse(later) || 0) > now) return false;
  return !(now - Date.parse(stamp) < 14 * DAY);
}
export { BACKUP_KEY, LATER_KEY };
