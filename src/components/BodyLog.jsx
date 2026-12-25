import { useState } from 'react';
import { MEASURES, addBody, localDay } from '../bodyLog.js';
import { parseNumber } from '../sessionFlow.js';
import LineChart from './LineChart.jsx';

const comma = (value) => String(value).replace('.', ',');

export default function BodyLog({ body, onChange }) {
  const [date, setDate] = useState(localDay());
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [shown, setShown] = useState('weight');
  const kinds = MEASURES.filter(([key]) => body.some((entry) => entry[key] != null));
  const [key, name, unit] = kinds.find(([id]) => id === shown) || kinds[0] || MEASURES[0];
  const points = body.filter((entry) => entry[key] != null).map((entry) => ({ id: entry.date, at: entry.date + 'T12:00:00', value: entry[key] }));
  const submit = (event) => {
    event.preventDefault();
    const entry = { date };
    for (const [id, label, , min, max] of MEASURES) {
      if (!values[id]?.trim()) continue;
      const number = parseNumber(values[id], 1000, 1);
      if (number == null || number < min || number > max) { setError(`${label}: перевір число, воно має бути від ${min} до ${max}.`); return; }
      entry[id] = number;
    }
    if (Object.keys(entry).length < 2) { setError('Впиши хоча б одне число.'); return; }
    if (!date || date > localDay()) { setError('Перевір дату.'); return; }
    onChange(addBody(body, entry));
    setValues({}); setError('');
  };
  const field = ([id, label, measure]) => <label className="tk-lbl" key={id}>{label}, {measure}
    <input className="tw-input" type="text" inputMode="decimal" maxLength="6" value={values[id] || ''} onChange={(event) => setValues({ ...values, [id]: event.target.value })} /></label>;
  return <section className="tk-card" aria-labelledby="body-title">
    <h2 className="tk-h" id="body-title">Вага та обміри</h2>
    {points.length > 0 && <>
      {kinds.length > 1 && <label className="tk-lbl">Показник<select className="tw-input" value={key} onChange={(event) => setShown(event.target.value)}>{kinds.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
      <LineChart key={key} points={points} label={name} unit={unit} />
      {points.length > 1 && <p className="tk-hint">Від першого запису: {points.at(-1).value - points[0].value > 0 ? '+' : ''}{comma(Math.round((points.at(-1).value - points[0].value) * 10) / 10)} {unit}. Вага протягом тижня коливається, тому порівнюй кілька вимірювань.</p>}
    </>}
    <form className="tw-body" onSubmit={submit} noValidate>
      <label className="tk-lbl">Дата вимірювання<input className="tw-input" type="date" value={date} max={localDay()} onChange={(event) => setDate(event.target.value)} /></label>
      {field(MEASURES[0])}
      <details className="tw-fold"><summary>Додати обміри<small>талія, груди, стегна, плече</small></summary><div>{MEASURES.slice(1).map(field)}</div></details>
      {error && <p className="tw-error" role="alert">{error}</p>}
      <button type="submit" className="tw-second">Записати</button>
    </form>
    {body.length > 0 && <details className="tw-more-list"><summary>Усі вимірювання</summary>
      <ul className="tw-sessions">{body.slice().reverse().map((entry) => <li key={entry.date}><b>{new Date(entry.date + 'T12:00:00').toLocaleDateString('uk-UA')}</b>
        <span>{MEASURES.filter(([id]) => entry[id] != null).map(([id, label, measure]) => `${label} ${comma(entry[id])} ${measure}`).join(', ')}</span>
        <button type="button" className="tk-mini tk-danger" aria-label={'Видалити вимірювання ' + entry.date} onClick={() => onChange(body.filter((item) => item !== entry))}>Видалити</button></li>)}</ul></details>}
    <p className="tk-hint">Ці числа лишаються на пристрої та в резервній копії. У посилання й звіти вони не потрапляють.</p>
  </section>;
}
