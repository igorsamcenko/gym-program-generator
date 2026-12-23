import { useMemo, useState } from 'react';
import { reportConflicts } from '../clientReport.js';
import { programView } from '../clientStore.js';
import { plural } from '../data/labels.js';

const when = (value) => new Date(value).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });

// Перед надсиланням показує, що саме прочитає отримувач.
export function ReportPanel({ session, onSend, onClose }) {
  const [notes, setNotes] = useState(true);
  return <section className="tk-card tk-share" aria-label="Звіт тренеру">
    <h2 className="tk-h">Надіслати результат тренеру</h2>
    <p>Тренування {when(session.completedAt)}, {session.dayName}: {session.completedSets} {plural(session.completedSets, 'підхід', 'підходи', 'підходів')}.</p>
    <p><b>У посиланні будуть:</b> ваги, повтори, запас, біль за вправами, готовність і важкість. Анкети, відповідей про здоров’я та імені там немає.</p>
    <p>Посилання не шифрується: його прочитає будь-хто, хто його отримає. Надсилай його лише своєму тренеру.</p>
    <label className="tk-check"><input type="checkbox" checked={notes} onChange={() => setNotes(!notes)} /><span>Додати мої нотатки</span></label>
    <div className="tk-share-actions">
      <button type="button" className="tk-action tk-action-primary" onClick={() => onSend(session, { notes })}>Створити посилання зі звітом</button>
      <button type="button" className="tk-action" onClick={onClose}>Скасувати</button>
    </div>
  </section>;
}

// Тренер відкрив звіт: спершу бачить, кому він потрапить, і лише потім додає.
export function ReportInbox({ report, clients, onAccept, onClose }) {
  const known = clients.find((client) => client.id === report.ref);
  const [id, setId] = useState(known?.id || '');
  const [replace, setReplace] = useState(false);
  const client = clients.find((item) => item.id === id);
  const conflicts = useMemo(() => {
    if (!client) return [];
    try { return reportConflicts(client.state, report, programView(client.state)); } catch { return []; }
  }, [client, report]);
  return <section className="tk-card" aria-labelledby="report-title">
    <h1 className="tw-title" id="report-title">Звіт про тренування</h1>
    {report.sessions.map((session) => <article className="tw-report" key={session.id}>
      <h2>{session.dayName}, {when(session.completedAt)}</h2>
      <p>Тиждень {session.week}, день {session.day} · {session.completedSets}{session.plannedSets ? ' з ' + session.plannedSets + ' підходів' : ' ' + plural(session.completedSets, 'підхід', 'підходи', 'підходів')}{session.readiness != null ? ` · готовність ${session.readiness} з 5` : ''}{session.sessionRpe != null ? ` · важкість ${session.sessionRpe} з 10` : ''}</p>
      <ul>{session.exercises.map((exercise) => <li key={exercise.exerciseId}><b>{exercise.name}</b>
        <span>{exercise.sets.filter((set) => set.reps > 0).map((set) => (set.weight > 0 ? String(set.weight).replace('.', ',') + ' × ' : '') + set.reps + (set.rir != null ? ` (запас ${set.rir})` : '')).join(', ') || 'не записано'}</span>
        {exercise.pain > 0 && <span className="tw-error">біль {exercise.pain} з 10</span>}
        {session.notes?.[exercise.exerciseId] && <span>{session.notes[exercise.exerciseId]}</span>}</li>)}</ul>
      {session.note && <p>Нотатка: {session.note}</p>}
    </article>)}
    {!clients.length ? <p className="tk-alert">На цьому пристрої немає клієнтів. Відкрий посилання там, де ведеш їхні програми.</p> : <>
      <label className="tk-lbl">До чийого журналу додати
        <select className="tw-input" value={id} onChange={(e) => { setId(e.target.value); setReplace(false); }}>
          <option value="">Обери клієнта</option>
          {clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
      {!known && <p className="tk-hint">Застосунок не впізнав, чий це звіт, тож обери клієнта зі списку.</p>}
      {conflicts.length > 0 && <label className="tk-check tk-alert"><input type="checkbox" checked={replace} onChange={() => setReplace(!replace)} />
        <span>На цей день уже є твій запис. Постав позначку, щоб замінити його звітом клієнта. Без неї залишиться твій запис, а звіт не додасться.</span></label>}
    </>}
    <div className="tk-share-actions">
      {clients.length > 0 && <button type="button" className="tk-cta" disabled={!client || (conflicts.length === report.sessions.length && !replace)} onClick={() => onAccept(client.id, replace)}>Додати до журналу</button>}
      <button type="button" className="tw-second" onClick={onClose}>Закрити без змін</button>
    </div>
  </section>;
}
