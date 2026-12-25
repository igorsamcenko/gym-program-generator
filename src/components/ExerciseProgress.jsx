import { useMemo, useState } from 'react';
import { exerciseSeries } from '../progress.js';
import { plural } from '../data/labels.js';
import LineChart from './LineChart.jsx';

const comma = (value) => String(value).replace('.', ',');
const UNIT = { max: 'кг', added: 'кг', reps: '' };
const MEANING = {
  max: 'Лінія показує розрахунковий максимум на один повтор із найкращого підходу дня. Одна точка нижче за попередню ще нічого не означає, дивись на кілька тижнів.',
  added: 'Лінія показує найбільшу додаткову вагу за тренування.',
  reps: 'Лінія показує найбільше повторів або секунд за один підхід.',
};
const setText = (set) => (set.weight > 0 ? comma(set.weight) + ' кг × ' : '') + set.reps + (set.rir != null ? `, запас ${set.rir}` : '');

export default function ExerciseProgress({ history }) {
  const series = useMemo(() => exerciseSeries(history), [history]);
  const [id, setId] = useState('');
  if (!series.length) return null;
  const item = series.find((entry) => entry.id === id) || series[0];
  return <section className="tk-card" aria-labelledby="exercise-progress">
    <h2 className="tk-h" id="exercise-progress">Прогрес у вправі</h2>
    <label className="tk-lbl">Вправа
      <select className="tw-input" value={item.id} onChange={(event) => setId(event.target.value)}>
        {series.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.points.length})</option>)}
      </select></label>
    <LineChart key={item.id} points={item.points} label={'Прогрес: ' + item.name} unit={UNIT[item.kind] || plural(item.points.at(-1).value, 'повтор', 'повтори', 'повторів')} describe={(point) => setText(point.best)} />
    <p className="tk-hint">{MEANING[item.kind]}</p>
    <details className="tw-more-list"><summary>Усі підходи цієї вправи</summary>
      <ul className="tw-sessions">{item.points.slice().reverse().map((point) => <li key={point.id}><b>{new Date(point.at).toLocaleDateString('uk-UA')}</b><span>{point.sets.map(setText).join('; ')}</span></li>)}</ul></details>
  </section>;
}
