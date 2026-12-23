import { BackupTools, LockSettings } from './Protection.jsx';
// Перший екран тренера: люди на цьому пристрої. Записи кожної зберігаються самі.
import { useMemo, useState } from 'react';
import { GOAL_LABEL, WEEKDAYS } from '../data/labels.js';
import { UNNAMED, programView } from '../clientStore.js';
import { nextSession, sessionProgress } from '../sessionFlow.js';

const lower = (value) => value.toLocaleLowerCase('uk-UA');
const shortDate = (value) => new Date(value).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });

function describe(client) {
  const state = client.state, history = state.history || [];
  const goal = GOAL_LABEL[state.profile?.goal] || '';
  const last = history.at(-1);
  const line = [goal, last ? 'останнє тренування ' + shortDate(last.completedAt) : 'записів ще немає'].filter(Boolean).join(' · ');
  if (state.screeningRequired) return { line, tag: 'Потрібна перевірка', warn: true };
  if (state.built === false) return { line, tag: 'Анкета' };
  try {
    const view = programView(state);
    const { week, day } = nextSession(state.journal || {}, view.weeks.length, view.days.length);
    const progress = sessionProgress({ view, weekIndex: week, day, journal: state.journal || {} });
    if (progress.logged && !progress.done) return { line, tag: `${progress.logged} з ${progress.planned}`, warn: true };
    const days = state.profile.weekdays || [];
    return { line: line + (days.length ? ' · ' + days.map((index) => WEEKDAYS[index]).join(', ') : ''), tag: '' };
  } catch { return { line, tag: '' }; }
}

export default function Clients({ clients, onOpen, onNew, onExport, onImport, onReset }) {
  const [find, setFind] = useState('');
  const rows = useMemo(() => clients.map((client) => ({ client, ...describe(client) })), [clients]);
  const shown = rows.filter(({ client }) => lower(client.name).includes(lower(find.trim())));
  return <section aria-labelledby="clients-title">
    <h1 className="tw-title" id="clients-title">Клієнти</h1>
    <p className="tw-lead">У списку: {clients.length}. Записи автоматично зберігаються в цьому браузері, без шифрування.</p>
    <button type="button" className="tk-cta tw-new" onClick={onNew}>Новий клієнт</button>
    {clients.length > 5 && <input type="search" className="tw-input" aria-label="Знайти клієнта" placeholder="Знайти клієнта" value={find} onChange={(e) => setFind(e.target.value)} />}
    <ul className="tw-clients">
      {shown.map(({ client, line, tag, warn }) => <li key={client.id}>
        <button type="button" className="tw-client" onClick={() => onOpen(client.id)}>
          <span className="tw-avatar" aria-hidden="true">{client.name === UNNAMED ? '?' : [...client.name][0].toLocaleUpperCase('uk-UA')}</span>
          <span className="tw-client-copy"><b>{client.name}</b><small>{line}</small></span>
          {client.state.personal && !tag && <span className="tw-tag">Моя програма</span>}
          {tag && <span className={'tw-tag' + (warn ? ' is-now' : '')}>{tag}</span>}
        </button>
      </li>)}
    </ul>
    {!shown.length && <p className="tk-p">Нікого не знайдено.</p>}
    <details className="tk-import tw-more">
      <summary>Резервна копія</summary>
      <div className="tw-more-body">
        <p className="tk-p">За допомогою цього файлу можна перенести всіх клієнтів із журналами на інший пристрій. Під час імпорту люди додаються до списку, нікого не буде замінено.</p>
        <BackupTools onSave={onExport} />
        <LockSettings />
        <button type="button" className="tw-second" onClick={onImport}>Імпортувати резервну копію</button>
        <button type="button" className="tk-mini tk-danger" onClick={onReset}>Видалити всіх клієнтів і почати заново</button>
      </div>
    </details>
  </section>;
}
