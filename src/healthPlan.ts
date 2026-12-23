export type HealthProfile = {
  age?: number;
  balance?: 'steady' | 'support' | string;
  level?: 'beg' | 'int' | 'adv' | string;
};

export type HealthWeekLog = {
  moderateMinutes?: number;
  vigorousMinutes?: number;
  balanceSessions?: number;
  mobilitySessions?: number;
  [key: string]: number | undefined;
};

export type AerobicSession = {
  id: string;
  activity: string;
  minutes: number;
  intensity: 'moderate' | 'vigorous';
  cue: string;
};

export type HealthTargets = {
  youth: boolean;
  aerobicMinimum: number;
  aerobicUpper: number | null;
  vigorousMinimum: number | null;
  vigorousUpper: number | null;
  balanceSessions: number;
  mobilitySessions: number;
  needsBalancePriority: boolean;
};

const finiteNonNegative = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
};

export function healthTargets(profile: HealthProfile = {}): HealthTargets {
  const youth = profile.age != null && profile.age < 18;
  const needsBalancePriority = finiteNonNegative(profile.age) >= 65 || profile.balance === 'support';
  return {
    youth,
    aerobicMinimum: youth ? 420 : 150,
    aerobicUpper: youth ? null : 300,
    vigorousMinimum: youth ? null : 75,
    vigorousUpper: youth ? null : 150,
    balanceSessions: needsBalancePriority ? 3 : 2,
    mobilitySessions: 2,
    needsBalancePriority,
  };
}

export function aerobicSchedule(profile: HealthProfile = {}, weekIndex = 0): AerobicSession[] {
  const week = Math.max(0, Math.round(finiteNonNegative(weekIndex)));
  const beginner = profile.level === 'beg';
  const base = beginner ? 20 : 25;
  const minutes = Math.min(40, base + Math.min(4, week) * 5);
  const count = beginner && week < 2 ? 4 : 5;
  const options = ['Швидка ходьба', 'Велотренажер або велосипед', 'Плавання або еліптичний тренажер', 'Швидка ходьба', 'Будь-яка зручна активність у рівному темпі'];
  return Array.from({ length: count }, (_, index) => ({
    id: 'aerobicSession' + index,
    activity: options[index],
    minutes,
    intensity: 'moderate',
    cue: 'Обери такий темп, щоб можна було говорити реченнями, але не співати. Якщо з’являться тривожні симптоми, заверши раніше.',
  }));
}

export function aerobicEquivalent(log: HealthWeekLog = {}, sessions: AerobicSession[] = [], vigorousCredit = 2): number {
  const sessionMinutes = sessions.reduce((sum, session) => {
    const minutes = finiteNonNegative(log[session.id]);
    return sum + minutes * (session.intensity === 'vigorous' ? vigorousCredit : 1);
  }, 0);
  return Math.round(sessionMinutes + finiteNonNegative(log.moderateMinutes) + finiteNonNegative(log.vigorousMinutes) * vigorousCredit);
}

export function healthProgress(profile: HealthProfile = {}, log: HealthWeekLog = {}, weekIndex = 0) {
  const targets = healthTargets(profile);
  const sessions = aerobicSchedule(profile, weekIndex);
  const aerobic = aerobicEquivalent(log, sessions, targets.youth ? 1 : 2);
  const balance = finiteNonNegative(log.balanceSessions);
  const mobility = finiteNonNegative(log.mobilitySessions);
  return {
    targets,
    sessions,
    aerobic,
    balance,
    mobility,
    aerobicPercent: Math.min(100, Math.round(aerobic / targets.aerobicMinimum * 100)),
    balancePercent: Math.min(100, Math.round(balance / targets.balanceSessions * 100)),
    mobilityPercent: Math.min(100, Math.round(mobility / targets.mobilitySessions * 100)),
  };
}

export function healthWeekKey(weekIndex: number): string {
  return 'health:' + Math.max(0, Math.round(finiteNonNegative(weekIndex)));
}
