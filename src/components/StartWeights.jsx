import { useMemo } from 'react';
import ReserveHelp from './ReserveHelp.jsx';
import { showNumber, parseNumber, startWeightItems } from '../sessionFlow.js';

// Усі стартові ваги одним списком. Крок можна пропустити.
export default function StartWeights({ view, anchors, onAnchor, onClose }) {
  const items = useMemo(() => startWeightItems(view), [view]);
  const filled = items.filter(({ ex }) => anchors[ex.id]).length;
  const read = (id, field) => {
    const value = anchors[id];
    if (!value) return '';
    return typeof value === 'object' ? value[field] ?? '' : field === 'weight' ? value : field === 'reps' ? 8 : 2;
  };
  return <section className="tk-card" aria-labelledby="weights-title">
    <h2 className="tk-h" id="weights-title">Стартові ваги</h2>
    <p className="tk-p">Якщо ці вправи тобі знайомі, запиши для кожної звичний підхід, який виконуєш без болю: вагу, кількість повторів і скільки ще повторів вийшло б до відмови. Якщо не пам’ятаєш, залиш поля порожніми. Вагу підбереш на першому тренуванні.</p>
    <ReserveHelp />
    <ul className="tw-weights">{items.map(({ ex }) => <li key={ex.id}>
      <b>{ex.n}</b>
      <div>
        {[['weight', ex.eq === 'dumbbell' ? 'Вага гантелі, кг' : 'Вага, кг', 'is-kg', '', 1000, 2], ['reps', 'Повтори', 'is-reps', '8', 30, 0], ['rir', 'Запас', 'is-rir', '2', 10, 0]].map(([field, label, kind, hint, max, decimals]) =>
          <WeightField key={field} label={label} name={`${ex.n}, ${label}`} kind={kind} hint={hint} value={read(ex.id, field)} disabled={field !== 'weight' && !anchors[ex.id]}
            onCommit={(text) => {
              const number = parseNumber(text, max, decimals);
              if (text.trim() === '') { if (field === 'weight') onAnchor(ex.id, field, ''); return; }
              if (number != null) onAnchor(ex.id, field, String(number));
            }} />)}
      </div>
    </li>)}</ul>
    <div className="tw-foot"><button type="button" className="tk-cta" onClick={onClose}>{filled ? `Готово, вказано ${filled} з ${items.length}` : 'Пропустити'}</button></div>
  </section>;
}

function WeightField({ label, name, kind, hint, value, disabled, onCommit }) {
  return <label className={'tk-logfield ' + kind}>{label}
    <input type="text" inputMode="decimal" maxLength="7" aria-label={name} placeholder={hint} disabled={disabled}
      key={String(value)} defaultValue={showNumber(value)} onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  </label>;
}
