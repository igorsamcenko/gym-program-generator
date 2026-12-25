import { useState } from 'react';
import { localDay } from '../bodyLog.js';
import { editSession } from '../progress.js';
import { parseNumber, showNumber } from '../sessionFlow.js';
import { plural } from '../data/labels.js';

const STEP = 12;
const comma = (value) => String(value).replace('.', ',');
const day = (value) => new Date(value).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
const setText = (set) => (set.weight > 0 ? comma(set.weight) + ' кг × ' : '') + (set.reps ?? '—') + (set.rir != null ? `, запас ${set.rir}` : '');
const FIELDS = [['weight', 'Вага, кг', 1000, 2], ['reps', 'Повтори', 600, 0], ['rir', 'Запас', 10, 0]];

function Editor({ session, onSave, onCancel }) {
  const [date, setDate] = useState(localDay(session.completedAt));
  const [note, setNote] = useState(session.note || '');
  const [rows, setRows] = useState(() => session.exercises.map((exercise) => exercise.sets.map((set) => Object.fromEntries(FIELDS.map(([key]) => [key, showNumber(set[key])])))));
  const [error, setError] = useState('');
  const change = (ei, si, key, value) => setRows((all) => all.map((sets, i) => (i !== ei ? sets : sets.map((set, j) => (j === si ? { ...set, [key]: value } : set)))));
  const submit = (event) => {
    event.preventDefault();
    if (!date || date > localDay()) { setError('Перевір дату: вона не може бути порожньою чи в майбутньому.'); return; }
    let bad = false;
    const exercises = session.exercises.map((exercise, ei) => ({
      ...exercise,
      sets: rows[ei].map((set) => Object.fromEntries(FIELDS.flatMap(([key, , max, decimals]) => {
        if (set[key].trim() === '') return [];
        const number = parseNumber(set[key], max, decimals);
        if (number == null) bad = true;
        return number == null ? [] : [[key, number]];
      }))).filter((set) => Object.keys(set).length),
    }));
    if (bad) { setError('Перевір підходи: у полях мають бути лише числа.'); return; }
    if (!exercises.some((exercise) => exercise.sets.some((set) => set.reps > 0))) { setError('Залиш повтори хоча б в одному підході або видали запис.'); return; }
    onSave(editSession(session, { date, note, exercises }));
  };
  return <form className="tw-session-edit" onSubmit={submit} noValidate>
    <label className="tk-lbl">Дата тренування<input className="tw-input" type="date" value={date} max={localDay()} onChange={(event) => setDate(event.target.value)} /></label>
    {session.exercises.map((exercise, ei) => rows[ei].length > 0 && <fieldset key={exercise.exerciseId}><legend>{exercise.name}</legend>
      {rows[ei].map((set, si) => <div className="tw-edit-set" key={si}><span>{si + 1}</span>{FIELDS.map(([key, label, , decimals]) => <label key={key}>{label}
        <input className="tw-input" type="text" inputMode={decimals ? 'decimal' : 'numeric'} maxLength="7" aria-label={`${label}, підхід ${si + 1}`} value={set[key]} onChange={(event) => change(ei, si, key, event.target.value)} /></label>)}</div>)}
    </fieldset>)}
    <label className="tk-lbl">Нотатка про тренування<input className="tw-input" type="text" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} /></label>
    {error && <p className="tw-error" role="alert">{error}</p>}
    <button type="submit" className="tk-cta">Зберегти зміни</button>
    <button type="button" className="tw-second" onClick={onCancel}>Скасувати</button>
  </form>;
}

export default function SessionHistory({ history, onDelete, onEdit }) {
  const [shown, setShown] = useState(STEP);
  const [editing, setEditing] = useState(null);
  const list = history.slice().reverse();
  return <section className="tk-card" aria-labelledby="sessions-title">
    <h2 className="tk-h" id="sessions-title">Завершені тренування</h2>
    {list.slice(0, shown).map((session) => <details className="tk-history-list tw-session" key={session.id}>
      <summary><b>{day(session.completedAt)} · {session.dayName}</b><small>{session.completedSets} {plural(session.completedSets, 'підхід', 'підходи', 'підходів')}{session.sessionRpe != null ? ` · важкість ${session.sessionRpe} з 10` : ''}</small></summary>
      {editing === session.id ? <Editor session={session} onCancel={() => setEditing(null)} onSave={(next) => { onEdit(session, next); setEditing(null); }} /> : <>
        {session.readiness != null && <p className="tk-hint">Готовність {session.readiness} з 5.</p>}
        <ul className="tw-sessions">{session.exercises.filter((exercise) => exercise.sets.length || exercise.note || exercise.pain > 0).map((exercise) => <li key={exercise.exerciseId}><b>{exercise.name}</b>
          <span>{exercise.sets.map(setText).join('; ') || 'підходів не записано'}</span>
          {exercise.pain > 0 && <span className="tw-error">біль {exercise.pain} з 10</span>}
          {exercise.note && <span>Нотатка: {exercise.note}</span>}</li>)}</ul>
        {session.note && <p className="tk-p">Нотатка: {session.note}</p>}
        <button type="button" className="tk-mini" onClick={() => setEditing(session.id)}>Виправити дату або підходи</button>
        <button type="button" className="tk-mini tk-danger" onClick={() => onDelete(session.id)}>Видалити помилковий запис</button>
      </>}
    </details>)}
    {list.length > shown && <button type="button" className="tw-second" onClick={() => setShown(shown + STEP)}>Показати давніші, ще {list.length - shown}</button>}
  </section>;
}
