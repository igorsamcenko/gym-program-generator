// Запис тренування: по одній вправі на екран, а для тренера після заняття - списком.
import { useEffect, useRef, useState } from 'react';
import { ExerciseStage } from './ExerciseStage.jsx';
import { Technique } from './Technique.jsx';
import ReserveHelp, { ReserveText } from './ReserveHelp.jsx';
import { isAddedLoad, isLoadable, progressionSuggestion, restFor, restSec, rirFor, setsFor, tempoFor } from '../engine.js';
import { keepAwake, prepareSound, restSignal } from '../restSignal.js';
import { plural, uniLabel } from '../data/labels.js';
import { fillFromPlan, isLogged, loggedCount, pairMate, pairStep, parseNumber, reserveGoal, showNumber, suggestSet, writeSet } from '../sessionFlow.js';

const unit = (item) => (isAddedLoad(item.ex) ? 'кг додатково' : item.ex.eq === 'dumbbell' ? 'кг на гантель' : 'кг');
const weightLabel = (item) => (isAddedLoad(item.ex) ? 'Додаткова вага, кг' : item.ex.eq === 'dumbbell' ? 'Вага гантелі, кг' : 'Вага, кг');

// Вага темна, повтори сині, запас помаранчевий - однаково в усіх екранах.
export function SetValues({ set, item }) {
  const timed = item.ex.u === 'time';
  return <span className="tw-values">
    {set.weight > 0 && <span className="tw-kg">{isAddedLoad(item.ex) ? '+' : ''}{showNumber(set.weight)}<small>кг</small></span>}
    <span className="tw-reps">{set.weight > 0 ? '× ' : ''}{set.reps}<small>{timed ? 'с' : plural(set.reps, 'повтор', 'повтори', 'повторів')}</small></span>
  </span>;
}
const Reserve = ({ value }) => (value == null ? null : <span className="tw-rir">запас {value}{value === 5 ? '+' : ''}</span>);

export function PreviousSets({ previous, item }) {
  if (!previous) return null;
  return <div className="tk-previous"><b>Минуле тренування · {new Date(previous.at).toLocaleDateString('uk-UA')}{previous.sets.some((set) => set.weight > 0) ? ', ' + unit(item) : ''}</b>
    {previous.sets.map((set, index) => <span key={index}><SetValues set={set} item={item} /> <Reserve value={set.rir} /></span>)}
  </div>;
}

function Stepper({ label, value, onChange, step, max, decimals = 0, kind }) {
  const move = (sign) => {
    const now = parseNumber(value, max, 2) ?? 0;
    onChange(showNumber(Math.min(max, Math.max(0, Math.round((now + sign * step) * 100) / 100))));
  };
  return <div className={'tw-step ' + kind}><span className="tw-step-label">{label}</span><div>
    <button type="button" aria-label={label + ', менше'} onClick={() => move(-1)}>−</button>
    <input type="text" inputMode={decimals ? 'decimal' : 'numeric'} aria-label={label} value={value} maxLength="7" placeholder="?"
      onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value)} />
    <button type="button" aria-label={label + ', більше'} onClick={() => move(1)}>+</button>
  </div></div>;
}

function SetEditor({ row, target, index, start, editing, onSave, onCancel, onClear }) {
  const [weight, setWeight] = useState(showNumber(start.weight));
  const [reps, setReps] = useState(showNumber(start.reps));
  const [error, setError] = useState('');
  const save = (rir) => {
    const count = parseNumber(reps, 600), load = weight === '' ? null : parseNumber(weight, 1000, 2);
    if (!(count > 0)) { setError(row.timed ? 'Впиши, скільки секунд тривав підхід.' : 'Впиши, скільки було повторів.'); return; }
    if (weight !== '' && load == null) { setError('Перевір вагу: тут має бути число.'); return; }
    onSave({ ...(row.loadable && load != null ? { weight: load } : {}), reps: count, ...(rir == null ? {} : { rir }) });
  };
  return <section className="tw-active" aria-label={'Підхід ' + (index + 1)}>
    <header><b>Підхід {index + 1}</b>{editing && <button type="button" className="tk-mini" onClick={onCancel}>Скасувати</button>}</header>
    {!row.timed && <p className="tw-goal"><b>Ціль: повтори {row.range}, <span>запас {target}</span></b>{reserveGoal(target)}</p>}
    <div className={'tw-steps' + (row.loadable ? '' : ' is-single')}>
      {row.loadable && <Stepper kind="is-kg" label={'Вага, ' + unit(row.item)} value={weight} onChange={setWeight} step={row.step} max={1000} decimals={2} />}
      <Stepper kind="is-reps" label={row.timed ? 'Секунди' : 'Повтори'} value={reps} onChange={setReps} step={row.timed ? 5 : 1} max={600} />
    </div>
    {row.timed
      ? <button type="button" className="tk-cta" onClick={() => save(null)}>Записати підхід</button>
      : <div className="tw-reserve" role="group" aria-label="Повтори в запасі"><ReserveHelp label="Скільки ще повторів вийшло б?" />
        <div>{[0, 1, 2, 3, 4, 5].map((value) => <button type="button" key={value} aria-pressed={editing && start.rir === value}
          className={value === Math.min(target, 5) ? 'is-goal' : undefined}
          aria-label={`Запас ${value}${value === 5 ? ' або більше' : ''}, записати підхід${value === Math.min(target, 5) ? `, ${value}${value === 5 ? '+' : ''} ціль` : ''}`} onClick={() => save(value)}>{value}{value === 5 ? '+' : ''}{value === Math.min(target, 5) && <> <i>ціль</i></>}</button>)}</div>
        <small>Натисни число, щоб записати підхід. Торкнися записаного підходу, щоб його змінити.</small></div>}
    {error && <p className="tw-error" role="alert">{error}</p>}
    {editing && <button type="button" className="tk-mini tk-danger" onClick={onClear}>Видалити цей підхід</button>}
  </section>;
}

// Відлік живе в журналі, а не у вправі: перехід до наступної вправи його не зупиняє.
function RestTimer({ until, seconds, sound, onStart, onStop, onEnd }) {
  const [now, setNow] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    if (!until) return undefined;
    const id = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) { clearInterval(id); restSignal(sound); end.current(); }
    }, 250);
    return () => clearInterval(id);
  }, [until, sound]);
  const left = until ? Math.max(0, Math.ceil((until - Math.max(now, until - seconds * 1000)) / 1000)) : 0;
  return <button type="button" className="tw-second" onClick={until ? onStop : onStart}>
    {until ? `Пауза ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}, зупинити` : 'Таймер паузи'}
  </button>;
}

const readSwitch = (key) => { try { return localStorage.getItem(key) !== 'off'; } catch { return true; } };
const saveSwitch = (key, value) => { try { localStorage.setItem(key, value ? 'on' : 'off'); } catch { /* лише на цей сеанс */ } };

const Scale = ({ from, to, value, onChange, label }) => <div className="tw-scale" role="group" aria-label={label}>
  {Array.from({ length: to - from + 1 }, (_, i) => i + from).map((number) =>
    <button type="button" key={number} aria-pressed={value === number} onClick={() => onChange(value === number ? '' : number)}>{number}</button>)}
</div>;
export { Scale };

export function GuidedLog({ rows, logs, previous, plan, week, start = 0, onLog, onFinishStep, onSwap, optionsFor, upcomingFor }) {
  const [at, setAt] = useState(start);
  const [autoTimer, setAutoTimer] = useState(() => readSwitch('tk-auto-rest'));
  const [sound, setSound] = useState(() => readSwitch('tk-rest-sound'));
  const [rest, setRest] = useState({ until: 0, seconds: 0 });
  const [restOver, setRestOver] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [undo, setUndo] = useState(null);
  const [edit, setEdit] = useState(null);
  const [technique, setTechnique] = useState(false);
  const [reserve, setReserve] = useState(false);
  const active = useRef(null), head = useRef(null);
  const row = rows[at], { item, heavy } = row;
  const log = logs[row.id] || {}, sets = log.sets || [];
  const count = Math.max(row.sets, sets.length);
  const open = Array.from({ length: row.sets }).findIndex((_, index) => !isLogged(sets[index]));
  const current = edit ?? open;
  const last = previous.get(row.id);
  const options = optionsFor?.(at) || [];
  const finished = open < 0;
  const hint = finished ? progressionSuggestion(log, item, week, plan, heavy, upcomingFor?.(row.id, log)) : '';
  const mate = pairMate(rows, at), partner = rows[mate];
  const seconds = restSec(restFor(item, plan, heavy));
  const startRest = () => { prepareSound(); setRestOver(false); setRest({ until: Date.now() + seconds * 1000, seconds }); };
  const stopRest = () => { setRestOver(false); setRest({ until: 0, seconds: 0 }); };
  useEffect(() => keepAwake(), []);
  const go = (index) => {
    setUndo(null); setEdit(null); setTechnique(false); setReserve(false); setSwapping(false);
    if (index >= rows.length) { onFinishStep(); return; }
    setAt(index);
    requestAnimationFrame(() => { window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); });
  };
  const save = (value) => {
    const next = writeSet(sets, current, value, row.sets);
    const step = edit == null ? pairStep(rows, { ...logs, [row.id]: { sets: next } }, at) : { to: at, rest: false };
    if (edit == null) { if (step.rest && autoTimer) startRest(); else stopRest(); }
    setUndo({ index: current, sets, done: !!log.done, at, id: row.id });
    onLog(row.id, 'sets', next);
    if (!log.done && Array.from({ length: row.sets }).every((_, index) => isLogged(next[index]))) onLog(row.id, 'done', true);
    setEdit(null);
    if (step.to !== at) {
      // Інша вправа пари: показуємо її з назвою й рухом, а не лише поле підходу.
      setTechnique(false); setReserve(false); setSwapping(false); setAt(step.to);
      requestAnimationFrame(() => { window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); });
      return;
    }
    requestAnimationFrame(() => active.current?.scrollIntoView({ block: 'center' }));
  };
  const undoSave = () => {
    stopRest();
    onLog(undo.id, 'sets', undo.sets);
    onLog(undo.id, 'done', undo.done);
    setAt(undo.at);
    setUndo(null);
  };
  const clear = () => {
    onLog(row.id, 'sets', sets.map((set, index) => (index === current ? {} : set)));
    if (log.done) onLog(row.id, 'done', false);
    setEdit(null);
  };
  return <div className="tw-guided">
    <nav className="tw-dots" aria-label="Вправи тренування">{rows.map((other, index) => <button type="button" key={other.id}
      aria-label={`${index + 1}. ${other.item.ex.n}`} aria-current={index === at ? 'step' : undefined}
      className={loggedCount(logs[other.id]) >= other.sets ? 'is-done' : ''} onClick={() => go(index)}><i /></button>)}</nav>
    <ExerciseStage key={item.ex.id} media={item.ex.media} alt={item.ex.media?.alt || item.ex.n}>
      <h2 ref={head} tabIndex={-1}>{item.ex.n}</h2>
      <dl><div><dt>підходи</dt><dd>{row.sets}</dd></div>
        <div><dt>{row.timed ? 'тривалість' : 'повтори'}</dt><dd className="is-reps">{row.range}</dd></div>
        {!row.timed && <div><dt><button type="button" className="tw-term" aria-expanded={reserve} aria-label="Запас: що це" onClick={() => setReserve(!reserve)}>запас<span className="tk-help-icon" aria-hidden="true" /></button></dt><dd className="is-rir">{rirFor(item, week, plan)}</dd></div>}
        <div><dt>пауза</dt><dd>{restFor(item, plan, heavy)}</dd></div></dl>
      <p>{[row.timed ? '' : 'Темп ' + tempoFor(item, week, heavy), uniLabel(item.ex), heavy ? 'важкий блок' : ''].filter(Boolean).join(' · ')}</p>
    </ExerciseStage>
    {reserve && !row.timed && <div className="tw-reserve-panel" role="note"><ReserveText /></div>}
    {partner && <p className="tw-tip tw-pair"><b>Вправа в парі.</b> Після кожного підходу переходь до вправи «{partner.item.ex.n}» без паузи, а відпочивай після обох.</p>}
    <PreviousSets previous={last} item={item} />
    <button type="button" className="tk-mini tk-ex-action" aria-expanded={technique} onClick={() => setTechnique(!technique)}>{technique ? 'Згорнути техніку' : 'Техніка'}</button>
    {options.length > 0 && !finished && <button type="button" className="tk-mini tk-ex-action" aria-expanded={swapping} onClick={() => setSwapping(!swapping)}>Замінити на сьогодні</button>}
    {technique && <Technique ex={item.ex} />}
    {swapping && <div className="tw-swap">
      <p className="tk-hint">Заміна діє лише на це тренування.{loggedCount(log) > 0 ? ' Уже записані підходи залишаться, нова вправа отримає решту.' : ''}</p>
      <div className="tk-swap">{options.map((ex) => <button type="button" key={ex.id} className="tk-opt" onClick={() => {
        setSwapping(false); setUndo(null); setEdit(null); setTechnique(false);
        onSwap(at, ex.id);
        requestAnimationFrame(() => { window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); });
      }}><img src={import.meta.env.BASE_URL + ex.media.src} loading="lazy" width="84" height="56" alt="" />{ex.n}</button>)}</div>
    </div>}
    {(item.insteadOf || item.setsBefore > 0) && <p className="tk-hint">{item.insteadOf ? `Сьогодні замість вправи «${item.insteadOf}».` : 'Повернуто вправу з програми.'}{item.setsBefore > 0 ? ` До заміни вже записано ${item.setsBefore} ${plural(item.setsBefore, 'підхід', 'підходи', 'підходів')}.` : ''}</p>}
    {row.stretch && <p className="tw-tip">Щоб перейти на більшу вагу, зроби по {row.stretch} {plural(row.stretch, 'повтору', 'повтори', 'повторів')} у кожному підході.</p>}
    <div role="status">
      {restOver && <p className="tw-tip">Пауза скінчилася, час наступного підходу.</p>}
      {undo && <div className="tw-undo">
        {undo.id === row.id ? '' : `${partner?.item.ex.n || 'Попередня вправа'}: `}{undo.id === row.id ? 'Підхід' : 'підхід'} {undo.index + 1} записано
        <button type="button" className="tk-mini" onClick={undoSave}>Скасувати запис</button>
      </div>}
    </div>
    <ol className="tw-sets">{Array.from({ length: count }, (_, index) => {
      const set = sets[index];
      if (index === current) return <li key={index} ref={active}><SetEditor key={`${row.id}:${index}:${edit}`} row={row} target={rirFor(item, week, plan)} index={index} editing={edit != null}
        start={edit != null && isLogged(set) ? set : { ...suggestSet({ ...row, index, sets, previous: last?.sets }), ...(set || {}) }}
        onSave={save} onCancel={() => setEdit(null)} onClear={clear} /></li>;
      if (isLogged(set)) return <li key={index}><button type="button" className="tw-set" onClick={() => { setUndo(null); setEdit(index); }}>
        <span className="tw-sr">Виправити підхід </span><span className="tw-set-number">{index + 1}</span><SetValues set={set} item={item} /><Reserve value={set.rir} /></button></li>;
      return <li key={index}><div className="tw-set is-planned"><span className="tw-set-number">{index + 1}</span>
        <SetValues set={suggestSet({ ...row, index, sets, previous: last?.sets })} item={item} /><span className="tw-plan-word">за планом</span></div></li>;
    })}</ol>
    {hint && finished && <p className={log.pain >= 4 ? 'tk-alert' : 'tw-tip'}><strong>Наступний крок:</strong> {hint}</p>}
    <details className="tw-fold" open={log.pain > 0 || undefined}><summary>Біль або нотатка{log.pain != null ? ` · біль ${log.pain} з 10` : ''}</summary>
      <div><span className="tk-lbl">Біль під час вправи</span>
        <Scale label="Біль під час вправи" from={0} to={10} value={log.pain} onChange={(value) => onLog(row.id, 'pain', value)} />
        <p className="tk-hint">0 означає, що болю немає. Якщо біль 4 або більше, вагу не підвищуй. Якщо біль різкий, припини вправу.</p>
        <label className="tk-lbl">Нотатка до вправи<input className="tw-input" type="text" maxLength="1000" value={log.note ?? ''} onChange={(e) => onLog(row.id, 'note', e.target.value)} /></label></div>
    </details>
    {rows[at + 1] && mate <= at && <p className="tk-hint">Далі — {rows[at + 1].item.ex.n}</p>}
    <label className="tk-check"><input type="checkbox" checked={autoTimer} onChange={event => {
      const enabled = event.target.checked;
      setAutoTimer(enabled);
      if (!enabled) stopRest();
      saveSwitch('tk-auto-rest', enabled);
    }} />Автоматично запускати паузу після підходу</label>
    <label className="tk-check"><input type="checkbox" checked={sound} onChange={(event) => {
      setSound(event.target.checked);
      if (event.target.checked) prepareSound();
      saveSwitch('tk-rest-sound', event.target.checked);
    }} />Подавати звук, коли пауза скінчиться</label>
    <div className="tw-foot"><RestTimer until={rest.until} seconds={rest.seconds} sound={sound} onStart={startRest} onStop={stopRest} onEnd={() => { setRest({ until: 0, seconds: 0 }); setRestOver(true); }} />
      <button type="button" className={finished ? 'tk-cta' : 'tw-second'} onClick={() => go(at + 1)}>{at + 1 < rows.length ? 'Наступна вправа' : 'До підсумку'}</button></div>
  </div>;
}

function ListExercise({ row, index, log, previous, plan, week, onLog, upcomingFor }) {
  const { item, heavy } = row;
  const sets = setsFor(item, week, plan, heavy);
  const count = Math.max(sets, log.sets?.length || 0);
  const progression = progressionSuggestion(log, item, week, plan, heavy, upcomingFor?.(row.id, log));
  const setLog = (at, field, value) => {
    const next = Array.from({ length: count }, (_, i) => ({ ...(log.sets?.[i] || {}) }));
    if (value === '') delete next[at][field]; else next[at][field] = value;
    onLog('sets', next);
  };
  const missing = Array.from({ length: sets }).some((_, i) => !isLogged(log.sets?.[i]));
  return <article className="tk-ex tw-list-ex">
    <div className="tk-exbody">
      <h3 className="tk-exname">{index + 1}. {item.ex.n}</h3>
      <p className="tw-target">План: {sets} × <span className="tw-reps">{row.range}</span>{!row.timed && <> · <span className="tw-rir">запас {rirFor(item, week, plan)}</span></>}{row.load ? <> · <span className="tw-kg">{showNumber(row.load)} {unit(item)}</span></> : ''}</p>
      <PreviousSets previous={previous} item={item} />
      <div className={'tk-log tk-exercise-log' + (log.done ? ' is-done' : '')}>
        <div className="tk-logheading"><button type="button" className="tk-mini" disabled={!missing} onClick={() => onLog('sets', fillFromPlan({ ...row, sets: log.sets, previous: previous?.sets, planned: sets }))}>Підставити вагу й повтори</button>
          <label className="tk-logdone"><input type="checkbox" checked={!!log.done} onChange={(e) => onLog('done', e.target.checked)} /> Вправу виконано</label></div>
        {Array.from({ length: count }, (_, at) => <div key={at} className={'tk-set-row' + (isLoadable(item.ex) ? '' : ' tk-set-bodyweight')} role="group" aria-label={'Підхід ' + (at + 1)}>
          <b className="tk-set-number"><span>Підхід</span> {at + 1}</b>
          {isLoadable(item.ex) && <label className="tk-logfield is-kg">{weightLabel(item)}<input type="number" min="0" step="0.1" value={log.sets?.[at]?.weight ?? ''} onChange={(e) => setLog(at, 'weight', e.target.value)} /></label>}
          <label className="tk-logfield is-reps">{row.timed ? 'Секунди' : 'Повтори'}<input type="number" min="0" step="1" value={log.sets?.[at]?.reps ?? ''} onChange={(e) => setLog(at, 'reps', e.target.value)} /></label>
          {!row.timed && <label className="tk-logfield is-rir">Запас<input type="number" min="0" max="10" step="1" value={log.sets?.[at]?.rir ?? ''} onChange={(e) => setLog(at, 'rir', e.target.value)} /></label>}
        </div>)}
        <div className="tk-log-notes"><label className="tk-logfield">Біль 0–10
          <input type="number" min="0" max="10" step="1" value={log.pain ?? ''} onChange={(e) => onLog('pain', e.target.value)} /></label>
        <label className="tk-logfield tk-note-field">Нотатка
          <input type="text" maxLength="1000" value={log.note ?? ''} onChange={(e) => onLog('note', e.target.value)} /></label></div>
      </div>
      {progression && <p className="tk-hint"><b>Наступний крок:</b> {progression}</p>}
    </div>
  </article>;
}

export function ListLog({ rows, logs, previous, plan, week, onLog, upcomingFor }) {
  const done = rows.filter((row) => logs[row.id]?.done).length;
  return <>
    <p className="tk-p">Кнопка «Підставити вагу й повтори» бере числа з плану та минулого тренування. Запас треба вписати самостійно: від нього залежить порада щодо ваги.</p>
    <ReserveHelp />
    <div className="tk-journal-progress"><span><b>{done}/{rows.length}</b> вправ виконано</span><span>Зберігається автоматично</span></div>
    {rows.map((row, index) => <ListExercise key={row.id} row={row} index={index} log={logs[row.id] || {}} previous={previous.get(row.id)} plan={plan} week={week} upcomingFor={upcomingFor} onLog={(field, value) => onLog(row.id, field, value)} />)}
  </>;
}

export function SessionSummary({ rows, logs, plan, week, session, progress, reopened, replaced = [], onSession, onFinish, upcomingFor }) {
  return <section className="tk-card tw-summary" aria-labelledby="summary-title">
    <h2 className="tk-h" id="summary-title">Підсумок тренування</h2>
    <p className={progress.logged < progress.planned ? 'tk-alert' : 'tw-tip'}>{progress.logged < progress.planned
      ? `Записано ${progress.logged} з ${progress.planned} підходів. Можна дописати решту або завершити так, а виправити потім.`
      : `Записано всі підходи: ${progress.logged}.`}</p>
    {replaced.length > 0 && <p className="tk-hint">Збережено й підходи замінених вправ: {replaced.map(({ name, log }) => `${name}, ${loggedCount(log)}`).join('; ')}.</p>}
    <div className="tk-field"><span className="tk-lbl">Готовність до тренування</span>
      <Scale label="Готовність до тренування" from={1} to={5} value={session.readiness} onChange={(value) => onSession('readiness', value)} />
      <p className="tk-hint">1 — сильна втома, 5 — сил повно</p></div>
    <div className="tk-field"><span className="tk-lbl">Наскільки важким було тренування</span>
      <Scale label="Важкість тренування" from={0} to={10} value={session.sessionRpe} onChange={(value) => onSession('sessionRpe', value)} />
      <p className="tk-hint">0 — зовсім легко, 10 — на межі сил</p></div>
    <label className="tk-lbl">Нотатка про тренування<input className="tw-input" type="text" maxLength="1000" value={session.note ?? ''} onChange={(e) => onSession('note', e.target.value)} /></label>
    {progress.logged > 0 && <details className="tw-fold"><summary>Що робити наступного разу</summary><ul className="tw-next">
      {rows.map((row) => <li key={row.id}><b>{row.item.ex.n}</b><span>{progressionSuggestion(logs[row.id], row.item, week, plan, row.heavy, upcomingFor?.(row.id, logs[row.id])) || 'Поради немає: записано не всі підходи або це вправа на час.'}</span></li>)}
    </ul></details>}
    <button type="button" className="tk-cta" onClick={onFinish}>{reopened ? 'Зберегти зміни' : 'Завершити й зберегти тренування'}</button>
  </section>;
}
