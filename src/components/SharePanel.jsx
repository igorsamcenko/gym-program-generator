import { useState } from 'react';
import { SHARE_DEFAULTS, shareSummary } from '../appState.js';

// Перед створенням посилання показує, що саме в нього потрапить,
// і дає прибрати робочі ваги та стать. Обмеження програми прибрати не можна.
export default function SharePanel({ state, onShare, onClose }) {
  const [include, setInclude] = useState(SHARE_DEFAULTS);
  const all = shareSummary(state);
  const toggle = (key) => setInclude((current) => ({ ...current, [key]: !current[key] }));
  return <section className="tk-card tk-share" aria-label="Що потрапить у посилання">
    <div className="tk-eyebrow">Поділитися програмою</div>
    <p>Посилання не шифрується: його вміст може прочитати будь-хто, хто його отримає.</p>
    <p><b>Завжди в посиланні:</b> вік, стаж, ціль, розклад, інвентар{all.limits ? `, виключення й чутливі зони (${all.limits})` : ''}. Без них програма втратить захисні правила.</p>
    {all.weights > 0 && <label className="tk-check"><input type="checkbox" checked={include.weights} onChange={() => toggle('weights')} />
      <span>Робочі ваги ({all.weights})</span></label>}
    {all.sex && <label className="tk-check"><input type="checkbox" checked={include.sex} onChange={() => toggle('sex')} />
      <span>Стать (на програму не впливає)</span></label>}
    <p className="tk-hint">Журнал, відповіді скринінгу та ім’я клієнта не передаються. Випадковий код профілю в посиланні потрібен, щоб звіт клієнта потрапив у його журнал.</p>
    <div className="tk-share-actions">
      <button type="button" className="tk-action tk-action-primary" onClick={() => onShare(include)}>Створити посилання</button>
      <button type="button" className="tk-action" onClick={onClose}>Скасувати</button>
    </div>
  </section>;
}
