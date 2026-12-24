import { useState } from 'react';
import { GOAL_LABEL, LEVEL_LABEL, MUSCLE, PLACE_LABEL, WEEKDAYS } from '../data/labels.js';
import { isHeavy, setsFor, targetFor, weeklyVolume } from '../engine.js';
import './insights.css';

const format = n => n.toLocaleString('uk-UA', { maximumFractionDigits: 1 });
const zones = {
  delts: 'M29 42 Q13 45 15 66 L29 58 Z',
  chest: 'M31 43 L49 47 V68 Q38 75 26 62 Z',
  biceps: 'M15 68 L25 62 Q26 81 12 93 Q8 87 15 68',
  core: 'M30 70 L49 73 V122 L37 115 Z',
  quads: 'M30 125 Q40 122 48 137 L44 191 Q30 187 29 160 Z',
  back: 'M30 42 L49 37 V115 L37 108 L33 83 L26 60 Z',
  triceps: 'M15 68 L25 61 Q25 81 12 94 L10 85 Z',
  glutes: 'M35 111 L49 117 V141 Q39 149 28 137 Z',
  hams: 'M28 141 Q39 149 48 145 L43 189 Q29 181 28 141',
  calves: 'M30 199 L43 198 Q47 218 35 236 Q26 214 30 199',
};
const outline = 'M50 35 L41 34 L40 39 L23 44 Q14 47 13 66 L7 93 L2 122 L1 137 L7 139 L12 124 L22 96 L27 76 L33 105 Q22 136 28 174 L30 194 Q25 209 32 233 L32 249 L25 257 L41 257 L43 234 L46 207 L45 192 L50 147 Z';
const legend = ['Без навантаження', 'Низьке', 'Помірне', 'Високе', 'Дуже високе'];

function Figures({ band, selected, choose }) {
  return <span className="gm-figures" aria-hidden="true">
    {[['delts','chest','biceps','core','quads'],['delts','back','triceps','glutes','hams','calves']].map((groups, side) =>
      <span key={side}><svg viewBox="0 0 100 264">
        <ellipse cx="50" cy="20" rx="13" ry="17" fill="var(--line)" />
        {[false,true].map(mirror => <g key={String(mirror)} transform={mirror ? 'translate(100 0) scale(-1 1)' : undefined}>
          <path d={outline} fill="var(--line)" />
          {groups.map(k => <path key={k} className={'gm-zone gm-' + band(k)} d={zones[k]} stroke={selected === k ? 'var(--ink)' : 'var(--card)'} strokeWidth={selected === k ? 2 : 0.6} onClick={choose ? () => choose(k) : undefined}><title>{MUSCLE[k]}</title></path>)}
        </g>)}
      </svg>{choose && (side ? 'Ззаду' : 'Спереду')}</span>)}
  </span>;
}

export function MusclePreview({ items, onOpen }) {
  const primary = new Set(items.map(item => item.ex.m));
  return <button type="button" className="gm-preview" onClick={onOpen}>
    <Figures band={key => primary.has(key) ? 'active' : 0} />
    <span><strong>Основні м’язи дня</strong>
      <span>{[...primary].map(key => MUSCLE[key]).join(' · ')}</span>
      <b>Карта за тиждень →</b>
    </span>
  </button>;
}

export function MuscleMap({ plan, week, direct, byMuscle }) {
  const [selected, select] = useState('back');
  const choose = key => {
    select(key);
    if (window.matchMedia('(max-width:740px)').matches) {
      requestAnimationFrame(() => document.getElementById('muscle-detail')?.scrollIntoView({ block: 'center' }));
    }
  };
  const { level, sex, goal } = plan.profile;
  const limits = key => targetFor(level, key, plan.flags.teen, sex, goal);
  const band = key => {
    const [lo, hi] = limits(key);
    const n = Math.round((byMuscle[key] || 0) * 10) / 10;
    return !n ? 0 : n < lo ? 1 : n <= hi ? 2 : n <= hi * 1.25 ? 3 : 4;
  };
  const items = plan.days.flatMap((day, d) => day.items.flatMap((item, i) => {
    const main = item.ex.m === selected;
    if (!main && !item.ex.s?.includes(selected)) return [];
    const sets = setsFor(item, week, plan, isHeavy(d, i, week, plan));
    return [<li key={d + '-' + i}>День {d + 1} · {item.ex.n} × {sets}{main ? '' : ' (допоміжно)'}</li>];
  }));
  return <section className="gm" aria-label="Карта навантаження">
    <h2 id="muscle-map" tabIndex={-1} className="tk-h">Карта навантаження</h2>
    <p>Обери м’яз на схемі або в списку. Орієнтир — обсяг для найважчого тижня. {week.deload ? 'На розвантаженні менший обсяг запланований.' : ''}</p>
    <div className="gm-legend">{legend.map((text, i) => <span key={text}><i className={'gm-' + i}/>{text}</span>)}</div>
    <div className="gm-layout">
      <Figures band={band} selected={selected} choose={choose} />
      <div className="gm-keys">{Object.keys(MUSCLE).map(k => <button key={k} type="button" aria-label={MUSCLE[k] + ' · ' + format(byMuscle[k] || 0) + ' · ' + legend[band(k)]} aria-pressed={selected === k} onClick={() => choose(k)}>
        <i className={'gm-' + band(k)} />{MUSCLE[k]}<b>{format(byMuscle[k] || 0)}</b></button>)}</div>
    </div>
    <div id="muscle-detail" className="gm-detail" aria-live="polite">
      <b>{MUSCLE[selected]} · {legend[band(selected)]}</b>
      <div>Прямі підходи — {direct[selected] || 0}. Разом із часткою допоміжних — {format(byMuscle[selected] || 0)}. Орієнтир — {limits(selected).join('–')}.</div>
      <small>Помірне — у межах орієнтира. Дуже високе — понад 125 % верхньої межі.</small>
      {items.length ? <ul>{items}</ul> : <p>На цьому тижні немає вправ для цієї групи.</p>}
    </div>
  </section>;
}

export function PlanReasons({ plan }) {
  const p = plan.profile;
  const totals = plan.weeks.map(w => Object.values(weeklyVolume(plan, w).direct).reduce((sum, n) => sum + n, 0));
  const peak = plan.weeks[totals.indexOf(Math.max(...totals))];
  return <details className="tw-fold"><summary>Чому саме така програма?</summary>
    <div className="gm"><ul>
      <li>Ціль «{GOAL_LABEL[p.goal]}» визначає обсяг роботи й паузи. Рівень «{LEVEL_LABEL[p.level]}» впливає на складність вправ і тривалість блоку ({plan.weeks.length} тижнів).</li>
      <li>{p.weekdays.map(d => WEEKDAYS[d]).join(' · ')} — {plan.days.map(d => d.name).join(', ')}. {p.mode === 'custom' ? 'Використано твою розкладку.' : 'Розклад враховує кількість занять на тиждень.'}</li>
      <li>{PLACE_LABEL[p.place]} · на заняття відведено до {plan.effectiveTimeCap} хв із розминкою. {plan.days.some(d => d.timeCompromised) && 'Через обмеження часу скорочено частину основних підходів.'}</li>
      {!!p.priority?.length && <li>Акцент — {p.priority.map(k => MUSCLE[k]).filter(Boolean).join(', ')}.</li>}
      <li>Перший тиждень — {plan.weeks[0].tag.toLowerCase()}. Найбільше підходів заплановано на тиждень {plan.weeks.indexOf(peak)+1}. {plan.weeks.at(-1).deload && 'Останній тиждень полегшений для відновлення.'}</li>
    </ul></div>
  </details>;
}

export function Recap({ saved, history, next, minutes }) {
  const count = saved.exercises.filter(e => e.sets.some(s => s.reps > 0)).length;
  const signature = s => s.exercises.filter(e => e.sets.some(set => set.reps > 0)).map(e => e.exerciseId).sort().join('|');
  const key = signature(saved);
  const last = history.findLast(s => s.completedAt < saved.completedAt && s.goal === saved.goal && signature(s) === key);
  const delta = last?.volume > 0 && saved.volume > 0 ? 100 * (saved.volume / last.volume - 1) : null;
  return <section className="gm gm-detail" aria-label="Підсумок тренування">
    <b>Тренування завершено</b>
    <p>Вправи {count} із {saved.exercises.length} · Підходи {saved.completedSets}{saved.plannedSets ? ' із ' + saved.plannedSets : ''}{minutes != null && ' · ' + minutes + ' хв від старту'}</p>
    {saved.volume > 0 && <p>Обсяг за внесеною вагою — {format(saved.volume)} кг{delta != null && ' (' + (delta > 0 ? '+' : '') + format(delta) + ' % до попереднього заняття з тими ж вправами)'}</p>}
    <strong>{next ? 'Наступне заняття — ' + next : 'Усі заняття блоку записано.'}</strong>
  </section>;
}
