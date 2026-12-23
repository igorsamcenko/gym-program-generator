export type Adaptation = {
  level: 'normal' | 'reduce' | 'recover';
  setFactor: number;
  loadFactor: number;
  message: string;
};

type Session = {
  readiness?: number;
  sessionRpe?: number;
  exercises?: Array<{ pain?: number }>;
};

export const reducedSession = { level: 'reduce', setFactor: 0.8, loadFactor: 0.9 } as const;

export const lowReadiness = (value?: number) => value != null && value >= 1 && value <= 2;

const hasPain = (session: Session) => (session.exercises || []).some((exercise) => Number(exercise.pain) >= 4);

export function trainingAdaptation(history: Session[] = []): Adaptation {
  const recent = history.slice(-2);
  if (!recent.length) return { level: 'normal', setFactor: 1, loadFactor: 1, message: 'Поки замало завершених тренувань, щоб змінювати щось автоматично.' };
  const isFlagged = (session: Session) => lowReadiness(session.readiness) || Number(session.sessionRpe) >= 9 || hasPain(session);
  if (!isFlagged(recent.at(-1)!)) {
    return { level: 'normal', setFactor: 1, loadFactor: 1, message: 'Після останнього тренування зменшувати навантаження не потрібно.' };
  }
  if (recent.length === 2 && recent.every(isFlagged)) {
    return {
      level: 'recover', setFactor: 0.65, loadFactor: 0.85,
      message: 'Два тренування поспіль була низька готовність, дуже висока важкість або біль від 4 з 10. Тому лише наступне тренування стане легшим. Якщо є біль, його потрібно оцінити окремо.',
    };
  }
  return {
    ...reducedSession,
    message: 'Останнє тренування показало підвищену втому або біль, тому лише наступне буде легшим.',
  };
}
