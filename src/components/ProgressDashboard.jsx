import { useState } from 'react';
import { exerciseRecords } from '../coachTools.ts';
import { attendanceSummary, historySummary } from '../journalAnalytics.ts';
import { plural } from '../data/labels.js';
import ExerciseProgress from './ExerciseProgress.jsx';
import SessionHistory from './SessionHistory.jsx';

const comma = (value) => String(value).replace('.', ',');

const formatDate = (value) => {
  try { return new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit' }).format(new Date(value)); }
  catch { return '—'; }
};

export default function ProgressDashboard({ history = [], plannedSets = 0, plannedSessionsPerWeek = 0, onDelete = () => {}, onEdit = () => {} }) {
  const summary = historySummary(history);
  const [referenceTime] = useState(() => Date.now());
  if (!summary.sessions) {
    return (
      <section className="tk-card" aria-labelledby="progress-title">
        <div className="tk-eyebrow">Історія тренувань</div>
        <h2 className="tk-h" id="progress-title">Прогрес з’явиться після першого тренування</h2>
        <p className="tk-p" style={{ marginBottom: 0 }}>
          Запиши свої підходи й натисни «Завершити й зберегти тренування». Якщо створиш інший варіант програми, історія залишиться.
        </p>
      </section>
    );
  }

  const records = exerciseRecords(history);
  const attendance = attendanceSummary(history, plannedSessionsPerWeek, referenceTime);
  const latest = summary.recent.at(-1);
  const recentActual = latest?.completedSets || 0;
  const recentPlanned = latest?.plannedSets || plannedSets;

  return (
    <>
    <section className="tk-card" aria-labelledby="progress-title">
      <div className="tk-eyebrow">Підсумки · останні 12 тренувань</div>
      <h2 className="tk-h" id="progress-title">{summary.sessions} {plural(summary.sessions, 'завершене тренування', 'завершені тренування', 'завершених тренувань')}</h2>
      <div className="tk-stat-grid">
        <div><b>{comma(summary.averageRpe ?? '—')}</b><span>середня важкість, з 10</span></div>
        <div><b>{comma(summary.averageReadiness ?? '—')}</b><span>середня готовність, з 5</span></div>
        <div><b>{summary.totalSets}</b><span>підходів за останні 12 тренувань</span></div>
        <div><b>{attendance.percent == null ? '—' : attendance.percent + ' %'}</b><span>виконання плану за {attendance.days} {plural(attendance.days, 'день', 'дні', 'днів')} · {attendance.completed}/{attendance.planned || '—'}</span></div>
      </div>
      {recentPlanned > 0 && (
        <p className="tk-plan-fact"><b>Останнє тренування:</b> виконано підходів {recentActual} з {recentPlanned}</p>
      )}
      <div className="tk-trend" role="img" aria-label="Тоннаж останніх тренувань">
        {summary.recent.map((session) => {
          const height = session.volume > 0 ? Math.max(8, Math.round(session.volume / summary.maxVolume * 100)) : 5;
          return (
            <div className="tk-trend-col" key={session.id} title={session.dayName + ': ' + session.volume + ' кг загалом'}>
              <span className="tk-trend-value">{session.volume || '•'}</span>
              <i style={{ height: height + '%' }} />
              <small>{formatDate(session.completedAt)}</small>
            </div>
          );
        })}
      </div>
      {records.length > 0 && (
        <>
          <h3 className="tk-subhead">Найкращий розрахунковий максимум на один повтор</h3>
          <div className="tk-records">
            {records.map((record) => (
              <div key={record.name}><b>{record.name}</b><span>{comma(record.e1rm)} кг · {comma(record.weight)} × {record.reps} · точність оцінки: {record.confidence}</span></div>
            ))}
          </div>
        </>
      )}
      <p className="tk-hint" style={{ marginBottom: 0 }}>
        Стовпчики показують тоннаж, тобто вагу, помножену на повтори. Враховано лише підходи, де записано і вагу, і повтори. Максимум на один повтор розрахунковий: він потрібен для порівняння, а не для того, щоб його перевіряти. Підходи, де понад 15 повторів або запас понад 5, у розрахунок не йдуть, а для 11–15 повторів точність оцінки низька.
      </p>
    </section>
    <ExerciseProgress history={history} />
    <SessionHistory history={history} onDelete={onDelete} onEdit={onEdit} />
    </>
  );
}
