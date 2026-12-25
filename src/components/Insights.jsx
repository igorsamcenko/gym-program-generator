import { useRef, useState } from 'react';
import { GOAL_LABEL, LEVEL_LABEL, MUSCLE, PLACE_LABEL, REGION, WEEKDAYS } from '../data/labels.js';
import { isHeavy, setsFor, targetFor, weeklyVolume } from '../engine.js';
import './insights.css';
import Figures, { anatomicalRegions, hasRegionOutline } from './AnatomicalFigures.jsx';
import { mapLoad, weekVolumeGuide } from '../muscleMapScale.js';

const format = n => n.toLocaleString('uk-UA', { maximumFractionDigits: 1 });
const legend = ['Без навантаження', 'Низьке', 'У межах орієнтира', 'Понад орієнтир', 'Значно понад орієнтир'];

export function MusclePreview({ items, onOpen }) {
  const primary = new Set(items.map(item => item.ex.m));
  return <button type="button" className="gm-preview" onClick={onOpen}>
    <Figures mode="anatomy" band={key => primary.has(key) ? 'active' : 0} />
    <span><strong>Основні м’язи дня</strong>
      <span>{[...primary].map(key => MUSCLE[key]).join(' · ')}</span>
      <b>Карта за тиждень →</b>
    </span>
  </button>;
}

export function MuscleMap({ plan, week, direct, byMuscle, byRegion = {} }) {
  const [selected, select] = useState('back');
  const [selectedRegion, selectRegion] = useState(null);
  const [mode, setMode] = useState('anatomy');
  const figureRef = useRef(null);
  const choose = (key, region = null, reveal = false) => {
    select(key);
    selectRegion(region);
    // A tap on the drawing must leave the drawing on screen. If a person
    // chooses a card farther down on mobile, reveal the selected muscle.
    if (reveal && window.matchMedia('(max-width:740px)').matches) {
      requestAnimationFrame(() => {
        const figure = figureRef.current;
        if (!figure) return;
        const { top, bottom } = figure.getBoundingClientRect();
        if (top < 100 || bottom > window.innerHeight - 80) {
          figure.scrollIntoView({ block: 'center' });
        }
      });
    }
  };
  const { level, sex, goal } = plan.profile;
  const peakLimits = key => targetFor(level, key, plan.flags.teen, sex, goal);
  const limits = key => weekVolumeGuide(peakLimits(key), week, plan.weeks);
  const load = key => mapLoad(byMuscle[key], limits(key));
  const band = key => load(key).band;
  const items = plan.days.flatMap((day, d) => day.items.flatMap((item, i) => {
    const main = item.ex.m === selected;
    if (selectedRegion ? !(main && item.ex.rg === selectedRegion) : !main && !item.ex.s?.includes(selected)) return [];
    const sets = setsFor(item, week, plan, isHeavy(d, i, week, plan));
    return [<li key={d + '-' + i}>День {d + 1} · {item.ex.n} × {sets}{main ? '' : ' (допоміжно)'}</li>];
  }));
  return <section className="gm" aria-label="Карта навантаження">
    <h2 id="muscle-map" tabIndex={-1} className="tk-h">Карта м’язів</h2>
    <div className="gm-modes" role="group" aria-label="Режим карти">
      <button type="button" aria-pressed={mode === 'anatomy'} onClick={() => setMode('anatomy')}>Анатомія</button>
      <button type="button" aria-pressed={mode === 'load'} onClick={() => setMode('load')}>Навантаження</button>
    </div>
    {mode === 'load' ? <>
      <p>Колір — відносно орієнтира тижня. % — від його нижньої межі. {week.deload ? 'На розвантаженні менший обсяг запланований.' : ''}</p>
      <div className="gm-legend">{legend.map((text, i) => <span key={text}><i className={'gm-' + i}/>{text}</span>)}</div>
    </> : <p>Помаранчевим показано видимі частини вибраної групи спереду та ззаду. Натисни на малюнок чи назву м’яза.</p>}
    <div className="gm-layout">
      <div className="gm-map-panel" ref={figureRef}>
        <div className="gm-selection" aria-live="polite"><span className="gm-selection-dot" /><strong>{selectedRegion ? REGION[selectedRegion] : MUSCLE[selected]}</strong><button type="button" onClick={() => document.getElementById('muscle-detail')?.scrollIntoView({ block: 'start' })}>Деталі ↓</button></div>
        {selectedRegion && !hasRegionOutline(selectedRegion) && <small className="gm-selection-note">На малюнку показано всю групу.</small>}
        <Figures mode={mode} band={band} color={key => load(key).color} selected={selected} selectedRegion={selectedRegion} choose={choose} />
      </div>
      <div className="gm-keys">{Object.keys(MUSCLE).map(k => <button key={k} type="button" aria-label={MUSCLE[k] + ' · ' + format(byMuscle[k] || 0) + ' · ' + legend[band(k)] + ' · ' + load(k).percent + '% від нижньої межі'} aria-pressed={selected === k} onClick={() => choose(k, null, true)}>
        <i className={'gm-' + band(k)} style={{ '--band': load(k).color }} /><span className="gm-key-name">{MUSCLE[k]}<span className="gm-key-track" aria-hidden="true"><span style={{ width: Math.min(load(k).percent, 100) + '%', background: load(k).color }} /></span></span><b>{format(byMuscle[k] || 0)}<small>{load(k).percent}%</small></b></button>)}</div>
    </div>
    <div id="muscle-detail" className="gm-detail" aria-live="polite">
      <b>{selectedRegion ? REGION[selectedRegion] : MUSCLE[selected]} · {legend[band(selected)]}{selectedRegion ? " (група)" : ""}</b>
      {selectedRegion && <div>Планові прямі підходи для ділянки — {byRegion[selectedRegion] || 0}.</div>}
      <div>{selectedRegion ? MUSCLE[selected] + ': ' : ''}Прямі підходи — {direct[selected] || 0}. Разом із часткою допоміжних — {format(byMuscle[selected] || 0)}. Орієнтир тижня — {limits(selected).map(format).join('–')}. <strong>{load(selected).percent}%</strong> від нижньої межі.</div>
      <small>Орієнтир приблизний і залежить від фази циклу. Орієнтир найважчого тижня: {peakLimits(selected).join('–')}.</small>
      {anatomicalRegions[selected]?.length > 1 && <div className="gm-regions">
        <button type="button" aria-pressed={!selectedRegion} onClick={() => choose(selected, null, true)}>Уся група</button>
        {anatomicalRegions[selected].map(region => <button key={region} type="button" aria-pressed={selectedRegion === region} onClick={() => choose(selected, region, true)}>
          {REGION[region]} · {byRegion[region] || 0}
        </button>)}
      </div>}
      <small>Карта не враховує полегшення окремого заняття та виконані підходи. Окремі ділянки показують прямі підходи за класифікацією вправ. Понад орієнтир не обов’язково означає надмірне навантаження. Значно понад орієнтир — понад 125 % верхньої межі.</small>
      {items.length ? <ul>{items}</ul> : <p>{selectedRegion ? "Для цієї ділянки немає окремо класифікованих прямих підходів." : "На цьому тижні немає вправ для цієї групи."}</p>}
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
