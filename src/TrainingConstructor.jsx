import { BackupTools, LockSettings, ScreenGuard, UnlockBackup } from './components/Protection.jsx';
import { FILE_TYPE, protect, unprotect } from './protectedData.js';
import { MuscleMap, MusclePreview, PlanReasons, Recap } from './components/Insights.jsx';
import PlanReview, { reviewSummary } from './components/PlanReview.jsx';
import SharePanel from './components/SharePanel.jsx';
import UpdateBar from './components/UpdateBar.jsx';
import { downloadProgramXlsx, programTextLines } from './exportProgram.js';
import { anchorsAfterEdit, anchorsFromSession, replacedLogs, sessionExercises, sessionSnapshot, sessionTargets, upcomingLoad } from './journalSession.js';
import { archiveJournal, hasSessionLogs, mergeBackup, newClientId, openWorkspace, packState, programView, syncClient } from './clientStore.js';
import { REPORT_PREFIX, applyReport, decodeReport, encodeReport, makeReport } from './clientReport.js';
import { cleanBody } from './bodyLog.js';
import { keepMotions } from './offlineMotion.js';
import BodyLog from './components/BodyLog.jsx';
import BackupReminder from './components/BackupReminder.jsx';
import { packProgram, restorePlan } from './savedProgram.js';
import { blockFinished, missedSessions, nextSession, pairMate, previousSets, recentlyActive, sessionPrescription, sessionProgress, sessionView, startWeightItems, swapOptions } from './sessionFlow.js';
import Wizard, { ageNote } from './components/Questionnaire.jsx';
import { reviewPlan } from './planReview.js';
import { POSITIONS } from './data/positions.js';
import './guide.css';
import Clients from './components/Clients.jsx';
import ReserveHelp from './components/ReserveHelp.jsx';
import StartWeights from './components/StartWeights.jsx';
import { ReportInbox, ReportPanel } from './components/Report.jsx';
import { GuidedLog, ListLog, Scale, SessionSummary } from './components/WorkoutLog.jsx';
import { useState, useMemo, useEffect, useRef, Component } from "react";
import { ExerciseStage } from './components/ExerciseStage.jsx';
import { TechniqueImage, Technique, ExerciseLibrary } from './components/Technique.jsx';
import { NutritionImport } from './components/NutritionImport.jsx';
import { isTrainingBackup } from './nutrition.js';
import { EX } from './data/exercises.js';
import HealthPlanPanel from './components/HealthPlanPanel.jsx';
import ProgressDashboard from './components/ProgressDashboard.jsx';
import { healthWeekKey } from './healthPlan.ts';
import { completedSetCount, sanitizeHistory } from './journalAnalytics.ts';
import { weekVolumeGuide } from './muscleMapScale.js';
import { applyCoachEdits, prescriptionKey, sanitizeCoachEdits } from './coachTools.ts';
import { lowReadiness, reducedSession, trainingAdaptation } from './trainingAdaptation.ts';
import { CSS } from './styles.js';
import { downloadJson, storage } from './persistence.js';
import {
  REGION, REGION_GROUP, MUSCLE, plural, uniLabel,
  PLACE_LABEL, HOME_EQUIPMENT_LABEL, WEEKDAYS, LEVEL_LABEL, GOAL_LABEL, PROGRAM_STYLE_LABEL,
} from './data/labels.js';
import {
  SEX, FOCUS, CUSTOM_FOCUS, AVOID, GOAL_GUIDANCE, loadFor, loadStepFor, estimated1RM, e1rmConfidence, isAddedLoad, isLoadable, PROGRESSION, canSwap,
  buildPlan, isHeavy, setsFor, rirFor, repsFor, tempoFor, restFor, targetFor,
  weeklyVolume, sessionMinutes, scheduleWarnings, frequency, techMarks, RULES, MIN_WEEKLY_SETS, warmup, warmupMinutes, applySwapsToPlan,
  sanitizeProfile,
} from './engine.js';
import {
  SHARE_PREFIX, START_PROFILE, assignPendingAdaptation, cancelPendingAdaptation, cleanAnchors, cleanJournal, cleanPendingAdaptation, cleanRevisions, decodeSharePayload,
  diffProgramSnapshots, encodeSharePayload, hydrateSwaps, journalKey, makeBackupPayload, makeProgramSnapshot, makeSharePayload,
} from './appState.js';

const STATE_KEY = 'tk-state';
const BEFORE_VARIANT = 'Програма до кнопки «Інший варіант»';
const emptyDay = (plan) => (index) => !plan.days[index].items.length;
const roundDisplay = (value) => Math.round(value * 10) / 10;


/* ============================================================
   ІНТЕРФЕЙС
   ============================================================ */

function LinkArrow() {
  return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 13 L13 3 M4 3 H13 V12" />
  </svg>;
}

// quiet ховає смужку про нову версію там, де людина щось заповнює.
function Header({ theme, onToggle, quiet = false }) {
  const dark = theme === 'dark';
  return (
    <>
      <div className="tk-bar">
        <span className="tk-mark">Конструктор тренувань</span>
        <a className="tk-nutrition-link" href="https://igorsamcenko.github.io/konstruktor-harchuvannya/" target="_blank" rel="noopener noreferrer">Харчування <LinkArrow /></a>
        <button type="button" className="tk-theme" aria-pressed={dark} onClick={onToggle}
          title={dark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}>
          {dark ? '☀ Світла тема' : '◐ Темна тема'}
        </button>
      </div>
      {!quiet && <UpdateBar />}
      <div className="tk-credit" aria-label="Розробник Ihor Samchenko">
        <span>Розробник</span><strong>Ihor Samchenko</strong>
      </div>
    </>
  );
}

function Toast({ toast }) {
  if (!toast) return null;
  return <div className={'tk-toast' + (toast.type === 'bad' ? ' bad' : '')} role="status" aria-live="polite">{toast.message}</div>;
}

function ReadingGuide() {
  const terms = [
    ['Тренувальний блок', 'Усі тижні програми поспіль: спершу легші, потім важчі, далі розвантаження. Тренери називають це мезоциклом. Це не річний план.'],
    ['3 × 8–12', 'Три робочі підходи по 8–12 повторів. Розминочні підходи сюди не входять.'],
    ['Запас 2 (RIR 2)', 'RIR (Reps In Reserve, повтори в запасі). Зупинись приблизно за 2 повтори до відмови. Запас 0 означає, що ще одного чистого повтору вже не вийде.'],
    ['Темп 3-0-2', 'Три секунди опускання, без паузи, дві секунди підйому. X означає швидкий контрольований підйом.'],
    ['База та ізоляція', 'Базова вправа навантажує кілька суглобів і груп м’язів, а ізоляційна здебільшого одну групу.'],
    ['Тижневий обсяг', 'Скільки робочих підходів група м’язів отримує за тиждень. Висота стовпчика показує кількість підходів, а не вагу.'],
    ['Розвантаження (делоад)', 'Розвантажувальний тиждень (англійською deload). Вага менша й підходів менше, щоб відновитися.'],
    ['Важкий блок', 'Підходи на 3–6 повторів у вибраних базових вправах. Перевіряти максимум чи працювати до відмови тут не потрібно.'],
    ['SFR', 'Stimulus-to-Fatigue Ratio, співвідношення стимулу й втоми. Перевагу мають вправи, які добре навантажують м’яз і не втомлюють усе тіло понад міру.'],
    ['Відпочинок', 'Пауза між робочими підходами. Якщо дихання ще не відновилося або техніка погіршилася, відпочинь трохи довше.'],
  ];
  return (
    <details className="tk-reading">
      <summary>
        <span className="tk-reading-heading">
          <strong>Як читати програму</strong>
          <small>Запас повторів, темп, підходи, розвантаження та інші позначення</small>
        </span>
        <span className="tk-reading-arrow" aria-hidden="true">⌄</span>
      </summary>
      <div className="tk-reading-body">
        <p className="tk-reading-intro">Заглядай сюди, якщо якесь позначення біля вправи або тижня незрозуміле.</p>
        <div className="tk-reading-grid">
          {terms.map(([term, explanation]) => (
            <div className="tk-reading-item" key={term}><b>{term}</b><span>{explanation}</span></div>
          ))}
        </div>
      </div>
    </details>
  );
}

function WarmupItem({ item }) {
  const [open, setOpen] = useState(false);
  const text = typeof item === 'string' ? item : item.text;
  const media = typeof item === 'string' ? null : item.media;
  return (
    <li>
      <div className="tk-warm-head">
        <span>{text}</span>
        {media && (
          <button type="button" className="tk-warm-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? 'Сховати техніку' : 'Показати техніку'}
          </button>
        )}
      </div>
      {open && media && (
        <div className="tk-warm-guide">
          <TechniqueImage media={media} name={text} labels={POSITIONS[item.exerciseId]} />
          <div className="tk-warm-notes">
            <div className="tk-warm-note"><b>Підказка</b>{item.cue}</div>
            <div className="tk-warm-note bad"><b>Типова помилка</b>{item.err}</div>
          </div>
        </div>
      )}
    </li>
  );
}

function CoachTextField({ label, value, placeholder, onCommit, pattern, hint }) {
  const [draft, setDraft] = useState(null);
  return <label>{label}<input type="text" maxLength="12" pattern={pattern} title={hint}
    placeholder={placeholder} value={draft ?? value ?? ''} onChange={(event) => setDraft(event.target.value)}
    onBlur={(event) => {
      if (draft === null) return;
      if (event.target.reportValidity()) onCommit(draft);
      setDraft(null);
    }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>;
}

function ExRow({ item, paired, unavailable, personal, idx, week, plan, heavy, tech, onSwap, onCoachEdit, onRemoveCustom, anchors, onAnchor }) {
  const [open, setOpen] = useState(false);
  const [swap, setSwap] = useState(false);
  const [why, setWhy] = useState(false);
  const [edit, setEdit] = useState(false);
  const p = plan.profile;
  const sets = setsFor(item, week, plan, heavy);
  const alts = EX.filter((e) => !unavailable.has(e.id) && canSwap(item.ex, e, p))
    .sort((a, b) => Number(b.rg === item.ex.rg) - Number(a.rg === item.ex.rg));
  const tempo = tempoFor(item, week, heavy);
  const rawAnchor = anchors[item.ex.id];
  const anchor = typeof rawAnchor === 'object' && rawAnchor
    ? rawAnchor
    : rawAnchor ? { weight: rawAnchor, reps: 8, rir: 2 } : {};
  const e1rm = typeof rawAnchor === 'object' && rawAnchor ? estimated1RM(rawAnchor) : null;
  const e1rmQuality = typeof rawAnchor === 'object' && rawAnchor ? e1rmConfidence(rawAnchor) : null;
  const loadUnit = isAddedLoad(item.ex) ? 'кг додатково' : item.ex.eq === 'dumbbell' ? 'кг на одну гантель' : 'кг';
  const plannedLoad = loadFor(item, week, heavy, anchors, plan);

  return (
    <div className="tk-ex">
      <div className="tk-idx">{String(idx + 1).padStart(2, '0')}</div>
      <div className="tk-exbody">
        <div className="tk-exname">
          {item.ex.n}
          {heavy && <span className="tk-badge tk-b-heavy">ВАЖКИЙ БЛОК</span>}
          {paired && <span className="tk-badge tk-b-pair">ПАРА {item.pair}</span>}
          {item.boost && <span className="tk-badge tk-b-prio">ПРІОРИТЕТ</span>}
          {item.ex.manualOnly && <span className="tk-badge tk-b-tech">ЛИШЕ РУЧНА ЗАМІНА</span>}
        </div>
        <dl className="tk-presc">
          <div><dt>Підходи</dt><dd>{sets}</dd></div>
          <div className="is-reps"><dt>{item.ex.u === 'time' ? 'Тривалість' : 'Повтори'}</dt><dd>{repsFor(item, p.goal, week, heavy, plan)}</dd></div>
          {item.ex.u !== 'time' && <div className="is-rir"><dt>Запас</dt><dd>{rirFor(item, week, plan)}</dd></div>}
          <div><dt>Пауза</dt><dd>{restFor(item, plan, heavy)}</dd></div>
        </dl>
        <div className="tk-presc-note">{item.ex.u === 'time' ? 'Утримання' : <>Темп <strong>{tempo}</strong></>}{uniLabel(item.ex) ? ' · ' + uniLabel(item.ex) + (item.ex.alternating ? ' · пауза після обох сторін' : '') : ''}</div>
        {isLoadable(item.ex) && !!plannedLoad && <div className="tk-planned-load"><span>Планова вага</span><strong>{plannedLoad} {loadUnit}</strong></div>}
        <div className="tk-tags">
          {REGION[item.ex.rg]}{item.ex.s && item.ex.s.length ? ' + ' + item.ex.s.map((x) => MUSCLE[x]).join(', ') : ''} · {item.ex.t === 'comp' ? 'базова' : 'ізоляція'}
          {tech && <span className="tk-badge tk-b-tech">за бажанням · дроп-сет в останньому підході</span>}
        </div>
        {!personal && <button className="tk-mini tk-ex-action tk-edit-action" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Закрити редактор' : 'Змінити підходи й вагу'}</button>}
        <button className="tk-mini tk-ex-action tk-see" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Згорнути техніку' : 'Техніка'}</button>
        {alts.length > 0 && <button className="tk-mini tk-ex-action" aria-expanded={swap} onClick={() => setSwap(!swap)}>Замінити</button>}
        {!personal && item.ex.id.startsWith('custom-') && <button className="tk-mini tk-danger" onClick={onRemoveCustom}>Видалити власну вправу</button>}
        {item.why && item.why.length > 0 && <button className="tk-mini" onClick={() => setWhy(!why)}>{why ? 'Згорнути' : 'Чому саме ця вправа'}</button>}
        {!personal && edit && (
          <div className="tk-coach-editor">
            <label>Базові підходи<input type="number" min="1" max="12" placeholder={String(sets)} value={item.coach?.sets ?? ''} onChange={(e) => onCoachEdit('sets', e.target.value)} /></label>
            <CoachTextField label={item.ex.u === 'time' ? 'Тривалість у секундах' : 'Повтори'} placeholder={repsFor(item, p.goal, week, heavy, plan)} value={item.coach?.reps}
              pattern={String.raw`\d{1,3}(?:(?:–|-)\d{1,3}|\s*с)?`} hint="Наприклад 8-12 або 30 с" onCommit={(value) => onCoachEdit('reps', value)} />
            {item.ex.u !== 'time' && <>
            <label>Запас повторів<input type="number" min="0" max="10" placeholder={String(rirFor(item, week, plan))} value={item.coach?.rir ?? ''} onChange={(e) => onCoachEdit('rir', e.target.value)} /></label>
            <CoachTextField label="Темп" placeholder={tempo} value={item.coach?.tempo}
              pattern="[0-9Xx—]-[0-9Xx—]-[0-9Xx—]" hint="Наприклад 2-1-X" onCommit={(value) => onCoachEdit('tempo', value)} />
            </>}
            <label>Пауза<input type="text" maxLength="40" placeholder={restFor(item, plan, heavy)} value={item.coach?.rest ?? ''} onChange={(e) => onCoachEdit('rest', e.target.value)} /></label>
            {isLoadable(item.ex) && <label>Базова вага, {loadUnit}<input type="number" min="0" max="1000" step="0.1" value={item.coach?.load ?? ''} onChange={(e) => onCoachEdit('load', e.target.value)} /></label>}
            {isLoadable(item.ex) && <label>Крок доступної ваги, кг<input type="number" min="0.1" max="50" step="0.1" placeholder={String(loadStepFor(item))} value={item.coach?.loadStep ?? ''} onChange={(e) => onCoachEdit('loadStep', e.target.value)} /></label>}
            {item.coach?.sets && <label className="tk-check"><input type="checkbox" checked={!!item.coach.fixedSets} onChange={(e) => onCoachEdit('fixedSets', e.target.checked)} /><span>Фіксувати підходи в усі тижні</span></label>}
            {isLoadable(item.ex) && item.coach?.load && <label className="tk-check"><input type="checkbox" checked={!!item.coach.fixedLoad} onChange={(e) => onCoachEdit('fixedLoad', e.target.checked)} /><span>Фіксувати вагу в усі тижні</span></label>}
            <p className="tk-hint">Якщо не зафіксувати значення, програма змінюватиме його від тижня до тижня, зокрема на розвантаженні. Крок ваги залежить від обладнання, для гантелей він указаний на одну гантель. Якщо у твого тренажера чи мікродисків інший крок, впиши його.</p>
            {isLoadable(item.ex) && (
              <details className="tk-anchor-settings">
                <summary>Розрахунок ваги за контрольним підходом</summary>
                <p className="tk-hint">Необов’язково. Впиши підхід, який клієнт уже виконує, і програма розрахує орієнтовну вагу на кожен тиждень.</p>
                <div className="tk-load">
                <label className="tk-logfield">Орієнтир, {item.ex.eq === 'dumbbell' ? 'кг на гантель' : 'кг'}
                <input className="tk-wnum" aria-label={item.ex.eq === 'dumbbell' ? 'Орієнтир ваги однієї гантелі' : 'Орієнтир ваги'} type="number" step="0.1" min="0" placeholder="вага, кг"
                  value={anchor.weight || ''} onChange={(e) => onAnchor(item.ex.id, 'weight', e.target.value)} />
                </label>
                <label className="tk-logfield">Повтори
                <input className="tk-wnum" aria-label="Повтори з цією вагою" type="number" step="1" min="1" max="30" placeholder="повтори"
                  value={anchor.reps || ''} onChange={(e) => onAnchor(item.ex.id, 'reps', e.target.value)} />
                </label>
                <label className="tk-logfield">Запас
                <input className="tk-wnum" aria-label="Запас повторів у цьому підході" type="number" step="1" min="0" max="10" placeholder="запас"
                  value={anchor.rir ?? ''} onChange={(e) => onAnchor(item.ex.id, 'rir', e.target.value)} />
                </label>
                {e1rm && <span style={{ fontSize: 11, color: 'var(--steel)' }}>розрахунковий максимум на один повтор ≈ {roundDisplay(e1rm)} кг · {e1rmQuality.label} · планова вага залежить від цілі й тижня</span>}
                {e1rmQuality && !e1rmQuality.eligible && <span style={{ fontSize: 11, color: 'var(--hot)' }}>За цим підходом вагу не розрахувати: потрібно не більше 15 повторів і запас не більше 5.</span>}
                {rawAnchor && typeof rawAnchor !== 'object' && <span style={{ fontSize: 11, color: 'var(--hot)' }}>Цей орієнтир записано давно. Підтвердь повтори або запас, і програма рахуватиме вагу за новим способом.</span>}
                </div>
              </details>
            )}
            <button type="button" className="tk-mini" onClick={() => onCoachEdit('__reset', '')}>Скинути ручні правки</button>
          </div>
        )}
        {why && (
          <div className="tk-why">
            <ul>{item.why.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </div>
        )}
        {open && <Technique ex={item.ex}>
          {heavy && <p><b>Важкий блок</b>Після розминки виконай {sets} × {repsFor(item, p.goal, week, heavy, plan)} у темпі {tempo}. Залиш запланований запас.</p>}
        </Technique>}
        {swap && <div className="tk-swap">{alts.map((a) => (
          <button key={a.id} className="tk-opt" onClick={() => { onSwap(a); setSwap(false); }}>
            <img src={import.meta.env.BASE_URL + a.media.src} loading="lazy" width="84" height="56" alt="" />{a.n}
          </button>
        ))}</div>}
      </div>
    </div>
  );
}

function VolumePanel({ plan, week }) {
  const { byMuscle, byRegion, direct } = weeklyVolume(plan, week);
  const freq = frequency(plan);
  const subs = {};
  Object.entries(byRegion).forEach(([rg, v]) => {
    const g = REGION_GROUP[rg];
    (subs[g] = subs[g] || []).push([rg, Math.round(v)]);
  });
  return (
    <div className="tk-card">
      <div className="tk-eyebrow">Плановий обсяг тижня · робочі підходи</div>
      <MuscleMap plan={plan} week={week} byMuscle={byMuscle} direct={direct} byRegion={byRegion} />
      <details className="gm-table"><summary>Детальний розподіл за м’язами</summary>
      <div className="tk-vol">
        {Object.keys(MUSCLE).map((k) => {
          const peakLimits = targetFor(plan.profile.level, k, plan.flags.teen, plan.profile.sex, plan.profile.goal);
          const [lo, hi] = weekVolumeGuide(peakLimits, week, plan.weeks);
          const v = roundDisplay(byMuscle[k] || 0);
          const fr = freq[k] || 0;
          const cls = v < lo ? 'low' : v > hi ? 'over' : '';
          const parts = (subs[k] || []).filter(([, n]) => n > 0);
          return (
            <div className="tk-volrow" key={k}>
              <span>{MUSCLE[k]}</span>
              <span className="tk-track"><span className={'tk-fill ' + cls} style={{ width: Math.min(100, (v / (hi * 1.25)) * 100) + '%' }} /></span>
              <span className="tk-volnum"><b>{direct[k] || 0} {plural(direct[k] || 0, 'прямий', 'прямі', 'прямих')} · {v.toLocaleString("uk-UA")} разом</b><small>Орієнтир тижня {lo.toLocaleString("uk-UA")}–{hi.toLocaleString("uk-UA")} · пік {peakLimits.join("–")}</small></span>
              {direct[k] > 0 && fr < 2 && <span className="tk-split" style={{ color: 'var(--hot)' }}>{fr === 1 ? 'Ця група працює лише раз на тиждень' : 'Ця група працює рідше, ніж двічі на тиждень'}. Перевір, чи вдається якісно зробити всі підходи: якщо додати другий день, їх буде зручніше розподілити.</span>}
              {parts.length > 0 && <span className="tk-split">{parts.map(([rg, n]) => (REGION[rg].split(' · ')[1] || REGION[rg]) + ' ' + n).join(' · ')}</span>}
            </div>
          );
        })}
      </div>
      </details>
      <p className="tk-hint" style={{ marginTop: 14 }}>
        «Прямі» — це підходи у вправах саме на цю групу. «Разом» враховує й частину підходів, де група лише допомагає. Числа й орієнтири приблизні. У легкі тижні підходів може бути менше за орієнтир.
      </p>
      {Object.keys(plan.volumeTrimmed || {}).length > 0 && (
        <p className="tk-hint">Програма прибрала зайві підходи в найважчий тиждень, щоб жодна група не вийшла за верхню межу.</p>
      )}
      {Object.keys(plan.volumeAdded || {}).length > 0 && (
        <p className="tk-hint">Програма додала підходи там, де їх бракувало, не виходячи за верхню межу й обраний час.</p>
      )}
      {Object.keys(plan.volumeMinimum || {}).length > 0 && (
        <p className="tk-hint" style={{ color: 'var(--hot)' }}>
          Замало для помітного росту: {Object.entries(plan.volumeMinimum).map(([muscle, value]) => MUSCLE[muscle] + ' ' + value.toLocaleString('uk-UA')).join(', ')}.
          Кожній групі зазвичай потрібно щонайменше {MIN_WEEKLY_SETS} підходи на тиждень, а в обраний розклад вони не вміщуються. Щоб додати їх, обери довше тренування або більше днів.
        </p>
      )}
      {Object.keys(plan.volumeBelowFloor || {}).length > 0 && (
        <p className="tk-hint" style={{ color: 'var(--hot)' }}>
          Навіть у найважчий тиждень нижче орієнтира: {Object.entries(plan.volumeBelowFloor).map(([muscle, value]) => MUSCLE[muscle] + ' ' + value.value + ' із ' + value.lo).join(', ')}.
          Причина в доступних вправах, розкладі або обмеженні часу.
        </p>
      )}
    </div>
  );
}

function CoachTools({ days, revisions, onSaveRevision, onRestoreRevision, currentSnapshot, onAddCustom }) {
  const [draft, setDraft] = useState({ day: 0, name: '', muscle: 'back', type: 'comp', sets: 3, reps: '8–12', rir: 2, tempo: '2-0-2', rest: '90 с' });
  const [revisionNote, setRevisionNote] = useState('');
  const change = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  return (
    <details className="tk-card tk-coach-workspace">
      <summary><b>Інструменти тренера</b><span>власні вправи · версії програми</span></summary>
      <div className="tk-coach-body">
        <details className="tk-coach-section"><summary>Додати власну вправу</summary>
        <div className="tk-coach-editor">
          <label>День<select value={draft.day} onChange={(e) => change('day', Number(e.target.value))}>{days.map((day, index) => <option value={index} key={index}>{index + 1}. {day.name}</option>)}</select></label>
          <label>Назва<input type="text" maxLength="120" value={draft.name} onChange={(e) => change('name', e.target.value)} /></label>
          <label>Основна група<select value={draft.muscle} onChange={(e) => change('muscle', e.target.value)}>{Object.entries(MUSCLE).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
          <label>Тип<select value={draft.type} onChange={(e) => change('type', e.target.value)}><option value="comp">базова</option><option value="iso">ізоляція</option></select></label>
          <label>Підходи<input type="number" min="1" max="12" value={draft.sets} onChange={(e) => change('sets', e.target.value)} /></label>
          <label>Повтори<input type="text" maxLength="12" value={draft.reps} onChange={(e) => change('reps', e.target.value)} /></label>
          <label>Запас повторів<input type="number" min="0" max="10" value={draft.rir} onChange={(e) => change('rir', e.target.value)} /></label>
          <button type="button" className="tk-mini" disabled={!draft.name.trim()} onClick={() => { onAddCustom(draft); change('name', ''); }}>Додати до програми</button>
        </div>

        </details>
        <details className="tk-coach-section"><summary>Історія змін програми</summary>
        <div className="tk-revision-add">
          <input aria-label="Опис зміни програми" type="text" maxLength="240" value={revisionNote} onChange={(e) => setRevisionNote(e.target.value)} placeholder="Що і чому змінено" />
          <button type="button" className="tk-mini" onClick={() => { onSaveRevision(revisionNote); setRevisionNote(''); }}>Зберегти версію</button>
        </div>
        {revisions.length ? (
          <ul className="tk-revisions">{revisions.slice(-6).reverse().map((revision, index) => {
            const changes = revision.snapshot ? diffProgramSnapshots(revision.snapshot, currentSnapshot) : [];
            return <li key={revision.id || revision.at + index}>
              <b>{new Date(revision.at).toLocaleDateString('uk-UA')}</b> {revision.summary}
              {revision.snapshot ? <>
                <div><button type="button" className="tk-mini" onClick={() => onRestoreRevision(revision)}>Відновити цю версію</button></div>
                <details><summary>Точна різниця ({changes.length})</summary>
                  {changes.length ? <ul>{changes.slice(0, 30).map((change) => <li key={change.path}><code>{change.path}</code>: {change.before} → {change.after}</li>)}</ul> : <p>Ця версія збігається з поточною.</p>}
                </details>
              </> : <small> Це старий запис, відновити цю версію не можна.</small>}
            </li>;
          })}</ul>
        ) : <p className="tk-hint">Збережених версій ще немає. Вони з’являться, коли складеш нову програму або збережеш зміни вручну.</p>}
        </details>
      </div>
    </details>
  );
}
// Збій однієї програми не має коштувати всіх клієнтів: людина лишається у списку,
// а відкритою стає порожня анкета.
async function closeBroken() {
  try {
    const record = await storage.get(STATE_KEY);
    const { clients } = openWorkspace(record ? JSON.parse(record.value) : null);
    await storage.set(STATE_KEY, JSON.stringify({ ...packState(blankState()), clientId: newClientId(), clients }));
  } catch (e) {}
  location.reload();
}
async function saveRaw() {
  try { downloadJson('gym-program-data.json', JSON.parse((await storage.get(STATE_KEY)).value)); } catch (e) {}
}

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="tk" data-theme={this.props.theme}>
          <style>{CSS}</style>
          <Header theme={this.props.theme} onToggle={this.props.onThemeToggle} />
          <div className="tk-main">
            <div className="tk-alert">
              <b>Щось пішло не так</b>
              Сталася помилка. Найімовірніше, у збереженому профілі застарілі дані.
            </div>
            <button type="button" className="tk-cta" onClick={closeBroken}>Повернутися до списку, дані залишаться</button>
            <button type="button" className="tw-second" onClick={saveRaw}>Зберегти файл із даними</button>
            <button type="button" className="tk-mini tk-danger" onClick={async () => {
              if (!window.confirm('Видалити всіх клієнтів, програми та журнали з цього пристрою?')) return;
              try { await storage.delete(STATE_KEY); } catch (e) {} location.reload();
            }}>Скинути збережені дані й почати заново</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const blankState = (personal = false) => ({ profile: START_PROFILE, built: false, ageConfirmed: false, personal });
const TABS = [
  ['today', 'Сьогодні', 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4'],
  ['program', 'Програма', 'M4 6h16M4 12h16M4 18h10'],
  ['muscles', 'М’язи', 'M6 5l4-2a2 2 0 0 0 4 0l4 2 4 6-4 2-2-3v10H8V10l-2 3-4-2zM8 10q4 3 8 0M12 12v5'],
  ['progress', 'Прогрес', 'M4 20V11M10 20V5M16 20v-7M21 20H3'],
  ['profile', 'Профіль', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6'],
];

function WorkBar({ title, note, backLabel, onBack, theme, onToggle, quiet = false }) {
  const dark = theme === 'dark';
  return <div className="tw-top"><header className="tw-bar">
    {onBack && <button type="button" className="tw-icon" aria-label={backLabel} onClick={onBack}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>}
    <p className="tw-bar-title"><b>{title}</b><small>{note}</small></p>
    <button type="button" className="tk-theme tw-icon" aria-pressed={dark} aria-label="Темна тема" onClick={onToggle}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={dark ? 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5' : 'M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z'} /></svg></button>
  </header>{!quiet && <UpdateBar />}</div>;
}

function TrainingConstructorInner({ theme, onThemeToggle }) {
  const [protectedFile, setProtectedFile] = useState(null);
  const [profile, setProfile] = useState(START_PROFILE);
  const [personal, setPersonal] = useState(true);
  const startedAt = useRef(new Map());
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [anchors, setAnchors] = useState({});
  const [journal, setJournal] = useState({});
  const [sessionHistory, setSessionHistory] = useState([]);
  const [body, setBody] = useState([]);
  const [coachEdits, setCoachEdits] = useState({ prescriptions: {}, customExercises: [] });
  const [programRevisions, setProgramRevisions] = useState([]);
  const [clientName, setClientName] = useState('');
  const [coachRef, setCoachRef] = useState('');
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState('');
  const [autoAdjust, setAutoAdjust] = useState(true);
  const [pendingAdaptation, setPendingAdaptation] = useState(null);
  const [screeningRequired, setScreeningRequired] = useState(false);
  const [wizardVersion, setWizardVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [plan, setPlan] = useState(null);
  const [wk, setWk] = useState(0);
  const [day, setDay] = useState(0);
  // Готова програма, поки план ще не відкрито: отримана за посиланням або з копії.
  const [savedProgram, setSavedProgram] = useState(null);
  const program = useMemo(() => (plan ? packProgram(plan) : savedProgram), [plan, savedProgram]);
  const [swaps, setSwaps] = useState({});
  const [buildErr, setBuildErr] = useState(null);
  const [toast, setToast] = useState(null);
  // Екрани: список людей або одна людина; вкладка; запис тренування.
  const [screen, setScreen] = useState('work');
  const [tab, setTab] = useState('today');
  const [mode, setMode] = useState(null);
  const [startAt, setStartAt] = useState(0);
  const [weightsOpen, setWeightsOpen] = useState(false);
  const [beforeEdit, setBeforeEdit] = useState(null);
  // Відповіді про здоров’я не зберігаються, тож поки вони є, про нову версію не нагадуємо.
  const [answering, setAnswering] = useState(false);
  const [inbox, setInbox] = useState(null);
  const [reportId, setReportId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const toastTimer = useRef(null);
  const importRef = useRef(null);
  const initialLoadRef = useRef(false);
  const storageErrorRef = useRef(false);
  // Адресу з # прибираємо лише після збереження: перезавантаження не має губити програму чи звіт.
  const linkRef = useRef(false);
  const dropLink = () => { linkRef.current = false; history.replaceState(null, '', location.pathname + location.search); };
  const live = useMemo(() => ({
    personal, profile, program, anchors, swaps, journal, body, history: sessionHistory, coachEdits, revisions: programRevisions,
    clientName, coachRef, autoAdjust, pendingAdaptation, built: !!plan, screeningRequired, ageConfirmed,
  }), [personal, profile, program, anchors, swaps, journal, body, sessionHistory, coachEdits, programRevisions, clientName, coachRef, autoAdjust, pendingAdaptation, plan, screeningRequired, ageConfirmed]);
  // Список завжди містить відкриту людину в її поточному стані.
  const allClients = useMemo(() => syncClient(clients, clientId, live), [clients, clientId, live]);
  const set = (patch) => setProfile((s) => ({ ...s, ...patch }));
  const showToast = (message, type = 'ok') => {
    setToast({ message, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  };
  const toTop = () => requestAnimationFrame(() => window.scrollTo(0, 0));
  const openTab = (name) => { setTab(name); setShareOpen(false); setReportId(null); toTop(); };

  // Замінює лише відкриту людину. Список інших тут не змінюється ніколи.
  const applyState = (raw) => {
    if (!raw || typeof raw !== 'object' || !raw.profile) throw new Error('У записі немає анкети');
    const safe = sanitizeProfile(raw.profile);
    const needsScreening = raw.screeningRequired === true;
    const restoredPlan = needsScreening || raw.built === false ? null : restorePlan(safe, raw.program);
    const cleanedJournal = cleanJournal(raw.journal);
    const place = restoredPlan ? nextSession(cleanedJournal, restoredPlan.weeks.length, restoredPlan.days.length, emptyDay(restoredPlan)) : { week: 0, day: 0 };
    startedAt.current.clear();
    setProfile(safe);
    setPersonal(raw.personal === true);
    setAgeConfirmed(raw.ageConfirmed !== false);
    setAnchors(cleanAnchors(raw.anchors));
    setSwaps(hydrateSwaps(raw.swaps, EX));
    setJournal(cleanedJournal);
    setSessionHistory(sanitizeHistory(raw.history));
    setBody(cleanBody(raw.body));
    setCoachEdits(sanitizeCoachEdits(raw.coachEdits));
    setProgramRevisions(cleanRevisions(raw.revisions));
    setClientName(typeof raw.clientName === 'string' ? raw.clientName.slice(0, 120) : '');
    setCoachRef(typeof raw.coachRef === 'string' ? raw.coachRef.slice(0, 100) : '');
    setAutoAdjust(raw.autoAdjust !== false);
    setPendingAdaptation(cleanPendingAdaptation(raw.pendingAdaptation));
    setScreeningRequired(needsScreening);
    setWizardVersion((current) => current + 1);
    setPlan(restoredPlan);
    setSavedProgram(raw.program || null);
    setWk(place.week);
    setDay(place.day);
    setBuildErr(null);
    setMode(null);
    setWeightsOpen(false);
    setBeforeEdit(null);
    setReportId(null);
    setShareOpen(false);
  };
  const openPerson = (list, id, state, message) => {
    applyState(state);
    setClients(list);
    setClientId(id);
    setScreen('work');
    setTab('today');
    toTop();
    if (message) showToast(message);
  };
  const openClient = (id) => {
    const client = allClients.find((item) => item.id === id);
    if (!client) return;
    try { openPerson(allClients, id, client.state); }
    catch (e) { showToast('Не вдалося відкрити профіль: ' + (e.message || String(e)), 'bad'); }
  };
  const newClient = () => openPerson(allClients, newClientId(), blankState());
  const showClients = () => { setClients(allClients); setMode(null); setScreen('clients'); toTop(); };
  const deleteClient = () => {
    if (!window.confirm(`Видалити «${clientName.trim() || 'цей профіль'}» разом із журналом та історією? Без резервної копії повернути дані не вийде.`)) return;
    const rest = allClients.filter((client) => client.id !== clientId);
    openPerson(rest, newClientId(), blankState());
    if (rest.length) setScreen('clients');
    showToast('Профіль видалено');
  };

  const keepChanges = next => screeningRequired || (beforeEdit &&
    JSON.stringify(sanitizeProfile(beforeEdit.profile)) === JSON.stringify(sanitizeProfile(next.profile)));
  // Та сама анкета лишає ту саму програму, нова анкета будується за новими правилами.
  const profileToBuild = () => (keepChanges({ profile }) ? profile : { ...profile, rules: RULES });
  const previewBuild = () => {
    try {
      const next = restorePlan(profileToBuild(), beforeEdit?.program || savedProgram);
      const candidate = applyCoachEdits(applySwapsToPlan(next, keepChanges(next) ? swaps : {}), coachEdits);
      const result = reviewPlan(candidate);
      return { ...reviewSummary(result), empty: result.empty.length > 0 };
    } catch { return null; }
  };
  const build = () => {
    try {
      const nextPlan = restorePlan(profileToBuild(), beforeEdit?.program || savedProgram);
      const firstBuild = !sessionHistory.length && !Object.keys(anchors).length && !screeningRequired;
      const unchanged = keepChanges(nextPlan);
      let nextJournal = journal;
      if (!screeningRequired && !unchanged && hasSessionLogs(journal)
        && window.confirm('Почати нову програму з першого тижня? Записані тренування перейдуть в історію, а журнал тижнів почнеться спочатку. «Скасувати» залишить записи на тих самих тижнях.')) {
        // Старі записи належать попередній програмі, тож і читати їх треба за нею.
        const previous = beforeEdit || { ...live, ...programRevisions.at(-1)?.snapshot, built: true };
        const archived = archiveJournal({ ...previous, journal, history: sessionHistory });
        nextJournal = archived.journal;
        setJournal(archived.journal);
        setSessionHistory(archived.history);
      }
      const place = nextSession(nextJournal, nextPlan.weeks.length, nextPlan.days.length, emptyDay(nextPlan));
      const keepSwaps = unchanged;
      startedAt.current.clear();
      setProfile(nextPlan.profile);
      setPlan(nextPlan);
      setScreeningRequired(false);
      if (!keepSwaps) { setPendingAdaptation(null); setSwaps({}); }
      const revisionAt = new Date().toISOString();
      setProgramRevisions((current) => [...current, {
        at: revisionAt,
        id: 'revision-' + revisionAt,
        summary: screeningRequired ? 'Отриману програму відкрито після опитування про здоров’я' : 'Створено нову версію програми',
        snapshot: makeProgramSnapshot({ profile: nextPlan.profile, anchors, swaps: keepSwaps ? swaps : {}, coachEdits, program: packProgram(nextPlan) }),
      }].slice(-30));
      setWk(place.week); setDay(place.day); setBuildErr(null); setBeforeEdit(null); setTab('today');
      setWeightsOpen(firstBuild && startWeightItems(nextPlan).length > 0);
      toTop();
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  const editProfile = () => { setBeforeEdit(packState(live)); setPlan(null); setMode(null); setWizardVersion((current) => current + 1); toTop(); };
  const variant = () => {
    if (!window.confirm('Скласти інший варіант програми? Вправи зміняться в усіх тижнях, а зроблені заміни зникнуть. Записані тренування залишаться, і попередню програму можна буде повернути.')) return;
    try {
      saveSnapshotRevision(BEFORE_VARIANT);
      const prof = { ...profile, seed: (profile.seed || 0) + 1, rules: RULES };
      setProfile(prof); setPlan(buildPlan(prof)); setSwaps({}); setPendingAdaptation(null); setBuildErr(null);
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  // Новий блок: журнал починається з першого тижня, записане йде в історію, робочі ваги лишаються.
  const nextBlock = (fresh) => {
    if (!window.confirm(fresh ? 'Почати новий блок з іншими вправами? Записані тренування залишаться в історії, а попередню програму можна буде повернути.'
      : 'Почати блок спочатку з тими самими вправами? Записані тренування залишаться в історії, робочі ваги теж.')) return;
    try {
      const archived = archiveJournal({ ...live, journal, history: sessionHistory });
      if (fresh) {
        saveSnapshotRevision(BEFORE_VARIANT);
        const prof = { ...profile, seed: (profile.seed || 0) + 1, rules: RULES };
        const next = buildPlan(prof);
        setProfile(next.profile); setPlan(next); setSwaps({});
      } else saveSnapshotRevision('Початок нового блоку з тими самими вправами');
      startedAt.current.clear();
      setSessionHistory(archived.history); setJournal(archived.journal); setPendingAdaptation(null);
      setWk(0); setDay(0); setBuildErr(null); toTop();
      showToast('Новий блок почато');
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  // Повертає програму, але не чіпає журналу й робочих ваг, набраних після зміни варіанта.
  const undoVariant = (revision) => {
    try {
      const safe = sanitizeProfile({ ...revision.snapshot.profile, fatigue: profile.fatigue }), restored = restorePlan(safe, revision.snapshot.program);
      setProfile(safe); setPlan(restored);
      setSwaps(hydrateSwaps(revision.snapshot.swaps, EX));
      setCoachEdits(sanitizeCoachEdits(revision.snapshot.coachEdits));
      setAnchors((current) => ({ ...cleanAnchors(revision.snapshot.anchors), ...current }));
      setProgramRevisions((current) => current.filter((item) => item !== revision));
      setPendingAdaptation(null); setBuildErr(null);
      showToast('Попередню програму повернуто');
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  const setFatigue = (v) => {
    try {
      const prof = { ...profile, fatigue: v };
      setProfile(prof); setPlan({ ...plan, profile: { ...plan.profile, fatigue: v } }); setBuildErr(null);
    } catch (e) { setBuildErr(e.message || String(e)); }
  };

  // Програма з посилання. Оновлення від того самого тренера продовжує той самий запис.
  const openShared = (shared, list) => {
    const ref = typeof shared.ref === 'string' ? shared.ref.slice(0, 100) : '';
    const known = ref && list.find((client) => client.state.coachRef === ref);
    const incoming = { profile: shared.profile, swaps: shared.swaps, coachEdits: shared.coachEdits, program: shared.program, built: true, screeningRequired: true, ageConfirmed: shared.ageConfirmed !== false };
    if (!known) return openPerson(list, newClientId(), { ...incoming, anchors: shared.anchors, personal: true, coachRef: ref });
    const same = JSON.stringify([sanitizeProfile(known.state.profile), known.state.swaps, shared.program && known.state.program?.days]) === JSON.stringify([sanitizeProfile(shared.profile), shared.swaps || {}, shared.program?.days]);
    const kept = same ? known.state : { ...known.state, ...archiveJournal(known.state), pendingAdaptation: null };
    return openPerson(list, known.id, { ...kept, ...incoming, anchors: { ...cleanAnchors(shared.anchors), ...cleanAnchors(known.state.anchors) } });
  };

  // збереження між сесіями
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    (async () => {
      try {
        const record = await storage.get(STATE_KEY);
        const saved = record ? JSON.parse(record.value) : null;
        const workspace = openWorkspace(saved);
        const list = workspace.clients;
        const hash = location.hash;
        if (workspace.live?.profile) applyState(workspace.live);
        setClients(list);
        setClientId(workspace.clientId);
        const only = list.length === 1 && list[0].id === workspace.clientId ? list[0].state : null;
        setScreen(!list.length || (only && (only.personal || !only.built)) || recentlyActive(workspace.live) ? 'work' : 'clients');
        if (hash.startsWith(SHARE_PREFIX)) {
          let shared;
          try { shared = decodeSharePayload(hash.slice(SHARE_PREFIX.length)); }
          catch { showToast('Не вдалося відкрити програму з посилання', 'bad'); }
          if (shared && (!list.length || window.confirm('Відкрити програму з посилання? Твої програми й журнали на цьому пристрої залишаться.'))) {
            openShared(shared, list);
            linkRef.current = true;
            showToast('Програму отримано. Дай відповіді на запитання про здоров’я, і вона відкриється');
          } else dropLink();
        } else if (hash.startsWith(REPORT_PREFIX)) {
          try { setInbox(decodeReport(hash.slice(REPORT_PREFIX.length))); }
          catch { dropLink(); showToast('Не вдалося прочитати звіт із посилання', 'bad'); }
        }
        setLoaded(true);
      } catch {
        setLoadError(true);
      }
    })();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- одноразове читання сховища під час запуску
  }, []);
  // Ролики вправ програми чекають на пристрої, щоб рух було видно й без інтернету.
  useEffect(() => {
    if (!plan) return undefined;
    const id = setTimeout(() => { keepMotions(plan.days.flatMap((day) => day.items)); }, 4000);
    return () => clearTimeout(id);
  }, [plan]);
  // Звіт може відкритися у вже запущеному застосунку: змінюється лише частина адреси після #.
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith(REPORT_PREFIX)) return;
      try { setInbox(decodeReport(location.hash.slice(REPORT_PREFIX.length))); window.scrollTo(0, 0); }
      catch { setToast({ message: 'Не вдалося прочитати звіт із посилання', type: 'bad' }); }
    };
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await storage.set(STATE_KEY, JSON.stringify({ ...packState(live), clientId, clients: allClients }));
        storageErrorRef.current = false;
        if (linkRef.current) dropLink();
      } catch (e) {
        if (!storageErrorRef.current) showToast('Не вдалося зберегти дані на пристрої. Збережи резервну копію й перевір, чи є вільне місце.', 'bad');
        storageErrorRef.current = true;
      }
    })();
  }, [live, clientId, allClients, loaded]);
  const reset = async () => {
    if (!window.confirm('Видалити всіх клієнтів, програми та журнали з цього пристрою? Перед цим можна зберегти резервну копію.')) return;
    try { await storage.delete(STATE_KEY); }
    catch { showToast('Не вдалося видалити дані з пристрою', 'bad'); return; }
    openPerson([], newClientId(), blankState());
  };
  const updateAnchor = (id, field, raw) => {
    setAnchors((current) => {
      const next = { ...current };
      const previous = typeof current[id] === 'object' && current[id]
        ? current[id]
        : current[id] ? { weight: current[id], reps: 8, rir: 2 } : { reps: 8, rir: 2 };
      const anchor = { ...previous };
      if (raw === '') delete anchor[field];
      else {
        const value = Number(raw);
        if (Number.isFinite(value) && value >= 0) anchor[field] = value;
      }
      if (!anchor.weight || anchor.weight <= 0) delete next[id];
      else next[id] = { weight: anchor.weight, reps: anchor.reps || 8, rir: anchor.rir ?? 2 };
      return next;
    });
  };
  const updateCoachPrescription = (dayIndex, exerciseId, field, raw) => {
    setCoachEdits((current) => {
      const key = prescriptionKey(dayIndex, exerciseId);
      const prescriptions = { ...current.prescriptions };
      if (field === '__reset') delete prescriptions[key];
      else {
        const edit = { ...(prescriptions[key] || {}) };
        if (raw === '') delete edit[field];
        else if (['fixedSets', 'fixedLoad'].includes(field)) edit[field] = !!raw;
        else if (['sets', 'rir', 'load', 'loadStep'].includes(field)) {
          const value = Number(raw);
          if (Number.isFinite(value) && value >= 0) edit[field] = value;
        } else edit[field] = String(raw).slice(0, 40);
        if (Object.keys(edit).length) prescriptions[key] = edit;
        else delete prescriptions[key];
      }
      return sanitizeCoachEdits({ ...current, prescriptions });
    });
  };
  const saveSnapshotRevision = (summary, nextCoachEdits = coachEdits) => {
    const at = new Date().toISOString();
    const revision = {
      id: 'revision-' + at,
      at,
      summary: String(summary || 'Ручні зміни в програмі').trim().slice(0, 240),
      snapshot: makeProgramSnapshot({ profile, anchors, swaps, coachEdits: nextCoachEdits, program }),
    };
    setProgramRevisions((current) => cleanRevisions([...current, revision]));
  };
  const addCustomExercise = (draft) => {
    const id = 'custom-' + new Date().toISOString().replace(/\D/gu, '');
    const next = sanitizeCoachEdits({
      ...coachEdits,
      customExercises: [...coachEdits.customExercises, { ...draft, id }],
    });
    setCoachEdits(next);
    saveSnapshotRevision('Додано власну вправу: ' + draft.name, next);
  };
  const removeCustomExercise = (exerciseId) => {
    const exercise = coachEdits.customExercises.find((item) => item.id === exerciseId);
    const next = sanitizeCoachEdits({
      prescriptions: Object.fromEntries(Object.entries(coachEdits.prescriptions).filter(([key]) => !key.endsWith(':' + exerciseId))),
      customExercises: coachEdits.customExercises.filter((item) => item.id !== exerciseId),
    });
    setCoachEdits(next);
    saveSnapshotRevision('Видалено власну вправу: ' + (exercise?.name || exerciseId), next);
  };
  const saveRevision = (summary) => {
    saveSnapshotRevision(summary);
    showToast('Версію програми збережено');
  };
  const restoreRevision = (revision) => {
    if (!revision?.snapshot || !window.confirm('Відновити цю версію програми? Поточний журнал тренувань залишиться без змін.')) return;
    const safe = sanitizeProfile(revision.snapshot.profile);
    startedAt.current.clear();
    setProfile(safe);
    setAnchors(cleanAnchors(revision.snapshot.anchors));
    setSwaps(hydrateSwaps(revision.snapshot.swaps, EX));
    setCoachEdits(sanitizeCoachEdits(revision.snapshot.coachEdits));
    const restored = restorePlan(safe, revision.snapshot.program);
    setPlan(restored);
    setWk((current) => Math.min(current, restored.weeks.length - 1));
    setDay((current) => Math.min(current, restored.days.length - 1));
    setPendingAdaptation(null);
    showToast('Версію програми відновлено');
  };
  const deleteSession = (id) => {
    if (!window.confirm('Видалити цей запис про тренування? Без резервної копії повернути його не вийде.')) return;
    const removed = sessionHistory.find((session) => session.id === id);
    setSessionHistory((current) => current.filter((session) => session.id !== id));
    if (removed) {
      const key = `session:${removed.week - 1}:${removed.day - 1}`;
      if (journal[key] && (!journal[key].sessionId || journal[key].sessionId === id)) updateLog(key, 'done', false);
      setPendingAdaptation((current) => cancelPendingAdaptation(current, removed.id));
    }
    showToast('Помилковий запис видалено');
  };
  // Виправлення давнього запису. Якщо він із поточного блоку, журнал того дня змінюється теж.
  const editHistory = (before, after) => {
    const [next] = sanitizeHistory([after]);
    const key = `session:${before.week - 1}:${before.day - 1}`, prefix = `${before.week - 1}:${before.day - 1}:`;
    const linked = journal[key]?.sessionId === before.id;
    const rest = sessionHistory.filter((session) => session.id !== before.id), at = Date.parse(next.completedAt);
    const later = rest.some((session) => Date.parse(session.completedAt) > at);
    setSessionHistory(sanitizeHistory([...rest, next].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))));
    if (JSON.stringify(before.exercises) !== JSON.stringify(next.exercises)) {
      const base = applyCoachEdits(applySwapsToPlan(plan, swaps), coachEdits);
      const targetsOf = (session) => (journal[`session:${session.week - 1}:${session.day - 1}`]?.sessionId === session.id ? sessionTargets(base, session.week - 1, session.day - 1) : undefined);
      setAnchors((current) => anchorsAfterEdit(current, before, later ? [] : next.exercises, rest.filter((session) => Date.parse(session.completedAt) < at), linked && journal[key].light === true, targetsOf));
    }
    if (linked) setJournal((current) => {
      const updated = { ...current, [key]: { ...current[key] } };
      if (next.note) updated[key].note = next.note; else delete updated[key].note;
      next.exercises.forEach((exercise) => { if (updated[prefix + exercise.exerciseId]) updated[prefix + exercise.exerciseId] = { ...updated[prefix + exercise.exerciseId], sets: exercise.sets }; });
      return cleanJournal(updated);
    });
    showToast('Запис виправлено');
  };
  const updateLog = (key, field, raw) => {
    const match = key.match(/^session:(\d+):(\d+)$/u) || key.match(/^(\d+):(\d+):/u);
    const meaningful = field !== 'done' && raw !== '' && (field !== 'sets' || raw.some((set) => Object.keys(set).length));
    if (autoAdjust && match && meaningful) {
      const targetWeek = Number(match[1]), targetDay = Number(match[2]);
      const targetDone = journal[`session:${targetWeek}:${targetDay}`]?.done;
      if (!targetDone) setPendingAdaptation((current) => assignPendingAdaptation(current, targetWeek, targetDay, targetDone));
    }
    setJournal((current) => {
      const entry = { ...(current[key] || {}) };
      if (field === 'manualLight') {
        if (raw === true) entry.manualLight = true;
        else delete entry.manualLight;
      } else if (field === 'done') entry.done = !!raw;
      else if (field === 'sets') {
        entry.sets = raw.map((set) => Object.fromEntries(Object.entries(set).flatMap(([key, value]) => {
          const number = Number(value);
          return Number.isFinite(number) && number >= 0 ? [[key, number]] : [];
        })));
        while (entry.sets.length && !Object.keys(entry.sets.at(-1)).length) entry.sets.pop();
        if (!entry.sets.length) delete entry.sets;
      } else if (field === 'note') {
        if (typeof raw === 'string' && raw.trim()) entry.note = raw.slice(0, 1000);
        else delete entry.note;
      }
      else if (raw === '') delete entry[field];
      else {
        const value = Number(raw);
        if (Number.isFinite(value) && value >= 0) entry[field] = value;
      }
      const hasData = entry.done || entry.manualLight || entry.swaps || entry.weight != null || entry.reps != null || entry.rir != null
        || entry.pain != null || entry.sessionRpe != null || entry.readiness != null
        || entry.moderateMinutes != null || entry.vigorousMinutes != null
        || entry.balanceSessions != null || entry.mobilitySessions != null
        || Object.keys(entry).some((key) => key.startsWith('aerobicSession'))
        || (entry.sets && entry.sets.length) || entry.note;
      const next = { ...current };
      if (!hasData) delete next[key];
      else next[key] = { ...entry, updatedAt: new Date().toISOString() };
      return next;
    });
  };
  const sendLink = async (url, title, text, sent) => {
    try {
      if (navigator.share) await navigator.share({ title, text, url });
      else await navigator.clipboard.writeText(url);
      showToast(navigator.share ? sent : 'Посилання скопійовано');
      return true;
    } catch (e) {
      if (e?.name !== 'AbortError') showToast('Не вдалося створити посилання', 'bad');
      return false;
    }
  };
  const shareProgram = async (include) => {
    const payload = makeSharePayload({ profile, anchors, swaps, coachEdits, program, ref: personal ? '' : clientId }, include);
    if (await sendLink(location.href.split('#')[0] + SHARE_PREFIX + encodeSharePayload(payload), 'Моя програма тренувань', 'Відкрий програму тренувань', 'Програму надіслано')) setShareOpen(false);
  };
  const sendReport = async (session, options) => {
    const report = makeReport({ ref: coachRef, sessions: [session], journal, isLight: (item) => journal[`session:${item.week - 1}:${item.day - 1}`]?.light === true }, options);
    if (await sendLink(location.href.split('#')[0] + REPORT_PREFIX + encodeReport(report), 'Звіт про тренування', 'Мій результат тренування', 'Звіт надіслано')) setReportId(null);
  };
  const acceptReport = (id, replace) => {
    const client = allClients.find((item) => item.id === id);
    if (!client) return;
    try {
      const result = applyReport(client.state, inbox, { view: programView(client.state), replace });
      setInbox(null);
      linkRef.current = true;
      openPerson(allClients.map((item) => (item.id === id ? { ...item, savedAt: new Date().toISOString(), state: result.state } : item)), id, result.state,
        result.added || result.updated ? `Звіт додано: ${client.name}` : result.skipped ? 'Звіт не додано: твій запис залишився' : 'Цей звіт уже є в журналі');
      setTab('progress');
    } catch (e) { showToast('Не вдалося додати звіт: ' + (e.message || String(e)), 'bad'); }
  };
  const exportBackup = async (password, onlyCurrent = false) => {
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const profiles = onlyCurrent ? allClients.filter(c => c.id === clientId) : allClients;
      const data = { ...makeBackupPayload({ ...live, clients: profiles }), ...packState(live), clientId };
      const file = password ? await protect(data, password) : data;
      if (new Blob([JSON.stringify(file, null, 2)]).size > 60000000) throw new Error('Розмір копії перевищує 60 МБ.');
      downloadJson(`gym-program-${password ? 'protected' : 'backup'}-${stamp}.json`, file);
      showToast('Перевір завантаження резервної копії');
    } catch (e) {
      showToast('Не вдалося створити резервну копію. ' + e.message, 'bad');
      throw e;
    }
  };
  const restoreBackup = raw => {
    if (!isTrainingBackup(raw)) throw new Error('Потрібен файл тренувань. Для раціону скористайся кнопкою «Взяти дані з раціону».');
    const result = mergeBackup(allClients, raw);
    if (!result.clients.length || !(result.added + result.merged)) throw new Error('У файлі немає збережених програм.');
    const target = result.clients.find((client) => client.id === result.openId);
    if (target) {
      const state = { ...target.state, screeningRequired: true };
      openPerson(result.clients.map((client) => (client.id === target.id ? { ...client, state } : client)), target.id, state);
      showToast(`Додано людей: ${result.added}, об’єднано: ${result.merged}. Перед тренуванням дай відповіді на запитання про здоров’я`);
    } else {
      openPerson(result.clients, newClientId(), blankState());
      setScreen('clients');
      showToast(`Додано людей: ${result.added}, об’єднано: ${result.merged}`);
    }
  };
  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 60000000) throw new Error('Файл перевищує 60 МБ.');
      const raw = JSON.parse(await file.text());
      if (raw?.type === FILE_TYPE) setProtectedFile(raw);
      else restoreBackup(raw);
    } catch (e) {
      showToast('Не вдалося прочитати резервну копію: ' + (e.message || String(e)), 'bad');
    } finally {
      event.target.value = '';
    }
  };

  const adaptation = useMemo(() => {
    if (!autoAdjust) return { level: 'normal', message: 'Автоматичну корекцію вимкнено.' };
    if (!pendingAdaptation) return { level: 'normal', message: 'Наступне тренування буде за планом, без змін.' };
    const target = pendingAdaptation.week == null
      ? 'Чекає на наступне тренування, яке ти почнеш'
      : `Тиждень ${pendingAdaptation.week + 1}, день ${pendingAdaptation.day + 1}`;
    return {
      ...pendingAdaptation.decision,
      message: `${target}: ${pendingAdaptation.decision.message}`,
    };
  }, [autoAdjust, pendingAdaptation]);
  const view = useMemo(() => {
    if (!plan) return null;
    return applyCoachEdits(applySwapsToPlan(plan, swaps), coachEdits);
  }, [plan, swaps, coachEdits]);
  const review = useMemo(() => view ? reviewPlan(view) : null, [view]);
  const currentSnapshot = useMemo(
    () => makeProgramSnapshot({ profile, anchors, swaps, coachEdits }),
    [profile, anchors, swaps, coachEdits],
  );

  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadProgramXlsx({ view, profile, anchors });
    } catch (e) { showToast('Не вдалося зберегти файл: ' + e.message, 'bad'); }
    finally { setExporting(false); }
  };
  const importInput = <><input ref={importRef} className="tk-file" aria-label="Імпорт резервної копії" type="file" accept="application/json,.json" onChange={importBackup} />
    {protectedFile && <UnlockBackup onCancel={() => setProtectedFile(null)} onUnlock={async password => {
      restoreBackup(await unprotect(protectedFile, password));
      setProtectedFile(null);
    }} />}
  </>;

  if (loadError) return (
    <div className="tk" data-theme={theme}><style>{CSS}</style><Header theme={theme} onToggle={onThemeToggle} />
      <div className="tk-main"><div className="tk-alert" role="alert">
        <b>Не вдалося прочитати збережену програму</b>
        Автозбереження зупинено, щоб не стерти попередній запис.
        <button type="button" className="tk-mini" onClick={() => location.reload()}>Спробувати ще раз</button>
        <button type="button" className="tk-mini" onClick={async () => {
          if (!window.confirm('Видалити всі дані конструктора з цього пристрою й почати заново?')) return;
          try { await storage.delete(STATE_KEY); location.reload(); }
          catch { window.alert('Не вдалося видалити дані з пристрою. Перевір, чи дозволено браузеру зберігати дані.'); }
        }}>Видалити дані й почати заново</button>
      </div></div>
    </div>
  );
  const others = clients.some((client) => client.id !== clientId);
  if (inbox) return (
    <div className="tk" data-theme={theme}><style>{CSS}</style>
      <Header theme={theme} onToggle={onThemeToggle} /><Toast toast={toast} />
      <main className="tk-main"><ReportInbox report={inbox} clients={allClients} onAccept={acceptReport} onClose={() => { setInbox(null); dropLink(); toTop(); }} /></main>
    </div>
  );
  if (screen === 'clients') return (
    <div className="tk" data-theme={theme}><style>{CSS}</style>
      <Header theme={theme} onToggle={onThemeToggle} /><Toast toast={toast} />
      <main className="tk-main">
        <Clients clients={allClients} onOpen={openClient} onNew={newClient} onExport={exportBackup} onImport={() => importRef.current?.click()} onReset={reset} />
        {importInput}
      </main>
    </div>
  );
  if (!plan || !view) {
    return (
      <div className={'tk' + (loaded ? '' : ' is-loading')} data-theme={theme}><style>{CSS}</style>
        <Header theme={theme} onToggle={onThemeToggle} quiet={!!beforeEdit || answering} />
        <Toast toast={toast} />
        <main className="tk-main">
          {(others || beforeEdit) && <div className="tw-row">
            {others && <button type="button" className="tk-mini" onClick={showClients}>← Усі клієнти</button>}
            {beforeEdit && <button type="button" className="tk-mini" onClick={() => { try { applyState(beforeEdit); toTop(); } catch (e) { showToast(e.message, 'bad'); } }}>Скасувати зміни анкети</button>}
          </div>}
          {buildErr && (
            <div className="tk-alert">
              <b>Не вдалося скласти програму</b>
              {buildErr}. Перевір анкету й спробуй ще раз.
            </div>
          )}
          {screeningRequired && (
            <div className="tk-alert">
              <b>Спершу дай відповіді на запитання про здоров’я</b>
              Програму завантажено, але чужі відповіді про здоров’я не замінюють твоїх. Заповни анкету нижче. План відкриється лише після цієї перевірки.
            </div>
          )}
          {!others && !screeningRequired && !beforeEdit && <>
          <section className="tk-card tk-entry">
            <h1>Для кого складаємо програму?</h1>
            <div className="tk-roles" role="group" aria-label="Режим роботи">
              <button aria-pressed={personal} onClick={() => setPersonal(true)}><b>Для себе</b><span>Мій план, техніка та журнал</span></button>
              <button aria-pressed={!personal} onClick={() => setPersonal(false)}><b>Для клієнта</b><span>Список клієнтів, редактор і журнали</span></button>
            </div>
            <p className="tk-hint">Анкета та журнал зберігаються автоматично в цьому браузері без шифрування.</p>
          </section>
          </>}
          {importInput}
          <fieldset disabled={!loaded} style={{ display: 'contents' }}>
            <Wizard previewBuild={previewBuild} personal={personal} key={wizardVersion} p={profile} set={set} onBuild={build} ageConfirmed={ageConfirmed} confirmAge={() => setAgeConfirmed(true)}
              clientName={clientName} onClientName={setClientName} onAnswering={setAnswering} />
          </fieldset>
          <div className="tw-imports">
            {!others && !screeningRequired && !beforeEdit && (
              <details className="tk-import tk-import-link">
                <summary><span aria-hidden="true">↺</span> Відновити дані з резервної копії</summary>
                <p className="tk-p">Обери збережену резервну копію, щоб відновити профілі та програми.</p>
                <button disabled={!loaded} className="tk-mini" style={{ paddingLeft: 0 }} onClick={() => importRef.current?.click()}>Імпортувати резервну копію</button>
              </details>
            )}
            {!screeningRequired && loaded && <NutritionImport onApply={(patch) => {
              set(patch);
              if (patch.age != null) setAgeConfirmed(true);
              setWizardVersion((current) => current + 1);
              showToast('Дані перенесено. Перевір стаж і розклад та дай відповіді на запитання про здоров’я.');
            }} />}
          </div>
        </main>
      </div>
    );
  }

  const weeks = view.weeks;
  const week = weeks[Math.min(wk, weeks.length - 1)];
  const sessionKey = `session:${wk}:${day}`;
  const sessionLog = journal[sessionKey] || {};
  const manualLight = sessionLog.manualLight === true;
  const automatic = autoAdjust && pendingAdaptation?.week === wk && pendingAdaptation?.day === day;
  const adjustment = manualLight ? reducedSession : automatic ? pendingAdaptation.decision : null;
  const appliesHere = !!adjustment;
  // today - та сама програма, але із замінами, зробленими лише на це тренування.
  const today = sessionView({ view, plan, swaps, coachEdits, journal, week: wk, day });
  const todayItems = today.days[day].items;
  const sessionPlan = adjustment ? { ...today, adaptation: adjustment } : today;
  const marks = techMarks(view.days[day], week, sessionPlan);
  const warm = warmup(view, today.days[day]);
  const alerts = scheduleWarnings(view);
  const mins = sessionMinutes(today.days[day], week, sessionPlan, day);
  const dayLabelFor = (i) => (profile.weekdays.length === profile.days ? WEEKDAYS[profile.weekdays[i]] + ' · ' : (i + 1) + '. ');
  const saved = sessionLog.done && (sessionHistory.find((session) => session.id === sessionLog.sessionId)
    || (!sessionLog.sessionId && sessionHistory.findLast((session) => session.week === wk + 1 && session.day === day + 1))) || null;
  const rows = sessionPrescription({ view: sessionPlan, weekIndex: wk, day, anchors });
  const logs = Object.fromEntries(rows.map((row) => [row.id, journal[journalKey(wk, day, row.id)] || {}]));
  const progress = sessionProgress({ view: sessionPlan, weekIndex: wk, day, journal });
  // Even an unfinished list entry can contain a weight or a note for a set.
  const started = Object.values(logs).some(log => log.done || log.sets?.length || log.reps != null || log.weight != null || log.rir != null);
  const previewLight = lowReadiness(sessionLog.readiness) && !started && !sessionLog.done
    && !appliesHere && !week.deload && !profile.fatigue;
  const comparison = previewLight ? { ...today, adaptation: reducedSession } : appliesHere ? today : null;
  const comparisonRows = comparison && sessionPrescription({ view: comparison, weekIndex: wk, day, anchors });
  const comparedSets = comparisonRows?.reduce((total, row) => total + row.sets, 0);
  const comparedMinutes = comparison && sessionMinutes(today.days[day], week, comparison, day);
  const changedLoad = comparisonRows?.some((row, i) => row.load !== rows[i].load);
  const previous = previousSets(sessionHistory, saved?.id);
  const logExercise = (id, field, value) => updateLog(journalKey(wk, day, id), field, value);
  const isLight = !!(week.deload || appliesHere || profile.fatigue);
  const laterExists = !!saved && sessionHistory.some((session) => Date.parse(session.completedAt) > Date.parse(saved.completedAt));
  const upcomingFor = (id, log) => (laterExists ? null
    : upcomingLoad({ view: today, weekIndex: wk, day, id, log, anchors, skip: saved ? sessionLog.light === true : isLight }));
  const replaced = replacedLogs({ items: todayItems, journal, week: wk, day });
  const swapToday = (index, id) => {
    const original = plan.days[day].items[index].ex.id;
    setJournal((current) => {
      const entry = current[sessionKey] || {};
      return { ...current, [sessionKey]: { ...entry, done: !!entry.done, swaps: { ...entry.swaps, [original]: [...(entry.swaps?.[original] || []), id].slice(-12) }, updatedAt: new Date().toISOString() } };
    });
  };
  const logSession = (field, value) => updateLog(sessionKey, field, String(value));

  const copy = async () => {
    const out = programTextLines({ view, profile });
    try { await navigator.clipboard.writeText(out.join('\n')); showToast('План скопійовано'); }
    catch { showToast('Не вдалося скопіювати. Спробуй зберегти резервну копію', 'bad'); }
  };
  const unavailable = new Set([...plan.days[day].items, ...view.days[day].items].map((item) => item.ex.id));
  // Перше збереження додає сесію в історію, повторне виправляє той самий запис.
  const completeSession = () => {
    const exercises = sessionExercises({ items: todayItems, journal, week: wk, day });
    const targetsOf = (session) => (session.id === saved?.id ? sessionTargets(today, wk, day) : sessionTargets(view, session.week - 1, session.day - 1));
    const completedSets = completedSetCount(exercises);
    if (!completedSets) {
      showToast('Впиши повтори хоча б в одному підході, щоб завершити тренування', 'bad');
      return false;
    }
    const start = startedAt.current.get(sessionKey);
    const elapsed = start && new Date().getTime() - start;
    const minutes = !saved && elapsed > 0 && elapsed <= 6 * 3600000 ? Math.round(elapsed / 60000) : null;
    startedAt.current.delete(sessionKey);
    const draft = sessionSnapshot({
      exercises, completedSets, week: wk, day, dayName: view.days[day].name, goal: profile.goal, sessionLog,
      plannedSets: saved?.plannedSets ?? progress.planned, ...(saved ? { completedAt: saved.completedAt } : {}),
    });
    const snapshot = saved ? { ...draft, id: saved.id } : draft;
    const at = Date.parse(snapshot.completedAt);
    const rest = sessionHistory.filter((session) => session.id !== snapshot.id);
    const later = rest.some((session) => Date.parse(session.completedAt) > at);
    const nextHistory = sanitizeHistory([...rest, snapshot].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)));
    const light = saved ? sessionLog.light === true : isLight;
    setSessionHistory(nextHistory);
    setAnchors((current) => (saved
      ? anchorsAfterEdit(current, saved, later ? [] : exercises, rest.filter((session) => Date.parse(session.completedAt) < at), light, targetsOf)
      : anchorsFromSession(current, exercises, light, sessionTargets(today, wk, day))));
    const decision = trainingAdaptation(nextHistory);
    if (!later) {
      if (autoAdjust && decision.level !== 'normal') setPendingAdaptation({ week: null, day: null, sourceId: snapshot.id, decision });
      else setPendingAdaptation(null);
    }
    setJournal((current) => ({ ...current, [sessionKey]: { ...(current[sessionKey] || {}), done: true, sessionId: snapshot.id, ...(minutes ? { minutes } : {}), ...(light ? { light: true } : {}), updatedAt: new Date().toISOString() } }));
    showToast(saved ? 'Зміни збережено' : 'Тренування додано до історії' + (!later && decision.level !== 'normal' && autoAdjust ? '. Наступне тренування буде легшим' : ''));
    return true;
  };
  const startLog = (kind) => {
    if (kind === 'guided' && !saved && !progress.logged && !startedAt.current.has(sessionKey)) {
      startedAt.current.set(sessionKey, Date.now());
    }
    setStartAt(Math.max(0, progress.next));
    setMode(kind);
    toTop();
  };
  // Виправлення завершеної сесії не губляться, навіть якщо вийти без кнопки.
  // Порівнюємо лише записане: порожні вправи могли змінитися разом із програмою.
  const written = (exercises) => JSON.stringify(exercises.filter((exercise) => exercise.sets.length || exercise.pain != null)
    .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId)));
  const savedChanged = () => written(sessionExercises({ items: todayItems, journal, week: wk, day })) !== written(saved.exercises)
    || ['readiness', 'sessionRpe', 'note'].some((field) => (sessionLog[field] ?? '') !== (saved[field] ?? ''));
  const closeLog = () => { if (saved && savedChanged() && !completeSession()) return; setMode(null); toTop(); };
  const finishLog = () => { if (!completeSession()) return; setMode(null); setTab('today'); toTop(); };
  const name = clientName.trim() || (personal ? 'Моя програма' : 'Без імені');
  const first = todayItems[0];
  const placeLabel = (item) => `тиждень ${item.week + 1}, ${dayLabelFor(item.day)}${view.days[item.day].name}`;
  const upNext = nextSession(journal, weeks.length, view.days.length, emptyDay(view));
  const nextDay = saved && !journal[`session:${upNext.week}:${upNext.day}`]?.done ? placeLabel(upNext) : null;
  const finishedBlock = blockFinished(journal, weeks.length, view.days.length, emptyDay(view));
  const missed = finishedBlock ? [] : missedSessions(journal, weeks.length, view.days.length, emptyDay(view)).filter((item) => item.week !== wk || item.day !== day);
  const reportSession = sessionHistory.find((session) => session.id === reportId);
  const { title: reviewNote, reason: reviewReason } = reviewSummary(review);

  if (weightsOpen) return (
    <div className="tk tk-program-view" data-theme={theme}><style>{CSS}</style>
      <WorkBar title={name} note="Цей крок можна пропустити" backLabel="До програми" onBack={() => { setWeightsOpen(false); toTop(); }} theme={theme} onToggle={onThemeToggle} />
      <Toast toast={toast} />
      <main className="tk-main"><StartWeights view={view} anchors={anchors} onAnchor={updateAnchor} onClose={() => { setWeightsOpen(false); toTop(); }} /></main>
    </div>
  );
  if (mode) return (
    <div className="tk tk-program-view" data-theme={theme}><style>{CSS}</style>
      <WorkBar title={name} note={`${view.days[day].name} · записано ${progress.logged} з ${progress.planned}`} backLabel="Вийти з журналу" onBack={closeLog} theme={theme} onToggle={onThemeToggle} quiet />
      <Toast toast={toast} />
      <main className="tk-main tw-log">
        {mode === 'guided' && <GuidedLog key={sessionKey} rows={rows} logs={logs} previous={previous} plan={sessionPlan} week={week} start={startAt} upcomingFor={upcomingFor}
          onSwap={swapToday} optionsFor={(index) => (saved ? [] : swapOptions({ view: today, plan, day, index }))}
          onLog={logExercise} onFinishStep={() => { setMode('summary'); toTop(); }} />}
        {mode === 'list' && <>
          <h1 className="tw-title">{view.days[day].name}</h1>
          <ListLog rows={rows} logs={logs} previous={previous} plan={sessionPlan} week={week} onLog={logExercise} upcomingFor={upcomingFor} /></>}
        {(mode === 'list' || mode === 'summary') && <SessionSummary rows={rows} logs={logs} plan={sessionPlan} week={week} session={sessionLog} progress={progress} reopened={!!saved} replaced={replaced} upcomingFor={upcomingFor}
          onSession={logSession} onFinish={finishLog} />}
        {mode === 'summary' && <button type="button" className="tw-second" onClick={() => startLog('guided')}>Повернутися до вправ</button>}
      </main>
    </div>
  );

  const weekPicker = <div className="tw-week" role="group" aria-label="Тиждень програми">
      <button type="button" className="tw-icon" aria-label="Попередній тиждень" disabled={wk === 0} onClick={() => setWk(wk - 1)}>‹</button>
      <span><b>Тиждень {wk + 1} з {weeks.length}</b><small>{week.tag}</small></span>
      <button type="button" className="tw-icon" aria-label="Наступний тиждень" disabled={wk >= weeks.length - 1} onClick={() => setWk(wk + 1)}>›</button>
    </div>;
  const dayTabs = <div className="tk-days">
    {view.days.map((d, i) => (
      <button key={i} type="button" className="tk-day" aria-pressed={i === day} onClick={() => setDay(i)}>{journal[`session:${wk}:${i}`]?.done ? '✓ ' : ''}{dayLabelFor(i)}{d.name}</button>
    ))}
  </div>;
  const dayAlerts = <>
          {view.effectiveTimeCap === 120 && mins > 100 && (
            <div className="tk-alert" style={{ marginTop: -4 }}>
              <b>Довге тренування</b>Близько {mins} хв. 120 хв — це крайня межа, а не мета. Більшості людей краще обрати 60–90 хв, навіть якщо другорядних підходів стане менше.
            </div>
          )}
          {view.days[day].timeCompromised && (
            <div className="tk-alert" style={{ marginTop: 10 }}>
              <b>Довелося скоротити й основні вправи</b>
              Щоб укластися в {view.effectiveTimeCap} хв, програма після ізоляції прибрала ще й частину базових підходів або вправи на окремі групи. Чого бракує, показано червоним у тижневому обсязі на вкладці «Програма». За потреби обери довше тренування або більше днів.
            </div>
          )}
          {view.days[day].underfilled && (
            <div className="tk-alert" style={{ marginTop: 10 }}>
              <b>На цей день замало вправ</b>
              Підійшло вправ: {view.days[day].items.length}. Так вийшло через обране обладнання й обмеження. Якщо тренуєшся вдома й маєш резинку, гантель або закріплену низьку перекладину, познач їх, щоб додати тяги. Або обери менше тренувальних днів.
            </div>
          )}
    {!view.days[day].items.length && <p className="tk-alert">На цей день не знайшлося жодної вправи. Спробуй два або три тренування на все тіло, а свої обмеження залиш.</p>}
  </>;
  const adaptationNote = appliesHere && (
    <div className={'tk-adaptation ' + adjustment.level} role="status">
      <b>Це тренування полегшено</b>
      <div>Підходи {comparedSets} → {progress.planned} · Час ≈ {comparedMinutes} → {mins} хв</div>
      {changedLoad && <div>Планову вагу зменшено з урахуванням доступного кроку.</div>}
      {manualLight && !started && !sessionLog.done &&
        <button type="button" className="tk-mini" onClick={() => updateLog(sessionKey, 'manualLight', false)}>Повернути початковий план</button>}
    </div>
  );

  return (
    <div className="tk tk-program-view" data-theme={theme}>
      <style>{CSS}</style>
      <WorkBar title={name} note={tab === 'today' ? GOAL_LABEL[profile.goal] : `Тиждень ${wk + 1} з ${weeks.length} · ${GOAL_LABEL[profile.goal]}`} backLabel="Усі клієнти"
        onBack={personal && !others ? null : showClients} theme={theme} onToggle={onThemeToggle} />
      <Toast toast={toast} />
      <main className="tk-main tw-tabbed">
        {tab === 'today' && <>
          <h1 className="tw-title">Сьогодні</h1>
          {weekPicker}
          {dayTabs}
          {reviewReason && <div className="tw-warning"><b>{reviewNote}</b><div>{reviewReason}</div><button type="button" className="tk-mini" onClick={() => openTab('program')}>Переглянути перевірку програми</button></div>}
          {saved && <Recap saved={saved} history={sessionHistory} next={nextDay} minutes={sessionLog.minutes} />}
          {finishedBlock && <section className="tk-card" aria-label="Блок завершено">
            <h2 className="tk-h">Блок завершено</h2>
            <p className="tk-p">Усі тижні позаду. Наступний блок знову почнеться з легшого тижня, а робочі ваги продовжаться з останніх записаних.</p>
            <button type="button" className="tk-cta" onClick={() => nextBlock(false)}>Почати з тими самими вправами</button>
            <button type="button" className="tw-second" onClick={() => nextBlock(true)}>Оновити вправи</button>
          </section>}
          {missed.length > 0 && <div className="tw-warning"><b>{missed.length === 1 ? 'Є пропущене тренування' : 'Є пропущені тренування'}</b>
            <div>Його можна надолужити або рухатися далі за планом.</div>
            {missed.map((item) => <button type="button" className="tk-mini" key={item.week + ':' + item.day} onClick={() => { setWk(item.week); setDay(item.day); toTop(); }}>Відкрити: {placeLabel(item)}</button>)}</div>}
          {personal && !others && <BackupReminder sessions={sessionHistory.length} onSave={() => exportBackup()} />}
          {adaptationNote}
          {first && <section className="tk-card tw-hero" id="current-workout" aria-label="Тренування дня">
            <ExerciseStage key={first.ex.id} media={first.ex.media} alt={'Перша вправа: ' + first.ex.n}>
              <h2>{view.days[day].name}</h2>
              <p>{todayItems.length} {plural(todayItems.length, 'вправа', 'вправи', 'вправ')}, {progress.planned} {plural(progress.planned, 'підхід', 'підходи', 'підходів')}, близько {mins} хв</p>
              {progress.planned > 0 && <progress className="tw-completion" aria-label="Записано підходів"
                value={progress.logged} max={progress.planned} aria-valuetext={`${progress.logged} з ${progress.planned}`} />}
            </ExerciseStage>
            <div className="tw-hero-body">
              {saved ? <p className="tw-tip">Тренування записано. Його можна відкрити й виправити.</p> : <div>
                <span className="tk-lbl">Готовність сьогодні</span>
                <Scale label="Готовність до тренування" from={1} to={5} value={sessionLog.readiness} onChange={(value) => logSession('readiness', value)} />
                <p className="tk-hint">1 — сильна втома, 5 — сил повно</p>
                <div role="status">
                  {lowReadiness(sessionLog.readiness) && <div className="tw-warning">
                    <b>{sessionLog.readiness === 1 ? 'Сильна втома. Розглянь відпочинок сьогодні.' : 'Сил мало. За потреби скороти заняття.'}</b>
                    {!appliesHere && (started ? 'Підходи вже внесено. План залишиться без змін. '
                      : week.deload || profile.fatigue ? 'У плані вже передбачено менше навантаження. ' : '')}
                    {autoAdjust
                      ? 'Коли збережеш тренування, застосунок полегшить наступне заняття.'
                      : 'Автоматичне коригування вимкнено в профілі.'}
                  </div>}
                </div>
                {previewLight && (comparedSets < progress.planned || changedLoad) && <div className="tw-light-option">
                  <b>Легший варіант на сьогодні</b>
                  <div>Підходи {progress.planned} → {comparedSets} · Час ≈ {mins} → {comparedMinutes} хв</div>
                  {changedLoad && <div>Планова вага приблизно на 10 % менша з округленням до доступного кроку.</div>}
                  <small>Можна скасувати до першого запису в журналі. Решта програми не зміниться.</small>
                  <button type="button" className="tw-second" onClick={() => updateLog(sessionKey, 'manualLight', true)}>Полегшити сьогоднішнє тренування</button>
                </div>}
                </div>}
              <button type="button" className="tk-cta" onClick={() => startLog('guided')}>{saved ? 'Відкрити запис' : progress.logged ? `Продовжити, ${progress.logged} з ${progress.planned}` : 'Почати тренування'}</button>
              <button type="button" className="tw-second" onClick={() => startLog('list')}>Записати всі підходи</button>
              {saved && personal && <button type="button" className="tw-second" onClick={() => setReportId(saved.id)}>Надіслати результат тренеру</button>}
            </div>
          </section>}
          {first && <MusclePreview items={todayItems} onOpen={() => openTab('muscles')} />}
          {reportSession && <ReportPanel session={reportSession} onSend={sendReport} onClose={() => setReportId(null)} />}
          {dayAlerts}
          {first && <>
            <details className="tw-fold"><summary>Розминка<small>близько {Math.round(warmupMinutes(view, view.days[day]))} хв</small></summary>
              <div className="tk-warm"><ul>{warm.map((item) => <WarmupItem key={item.id} item={item} />)}</ul></div></details>
            <section className="tk-card" aria-label="Вправи дня"><ol className="tw-brief">{rows.map((row) => <li key={row.id}>
              <span>{row.item.ex.n}{pairMate(rows, row.index) >= 0 && <small> · пара {row.item.pair}</small>}</span><span className="tw-values">{row.sets} × <span className="tw-reps">{row.range}</span>{row.load ? <span className="tw-kg">{String(row.load).replace('.', ',')}<small>кг</small></span> : null}</span></li>)}</ol>
              {!Object.keys(anchors).length && startWeightItems(view).length > 0 && <button type="button" className="tk-mini" onClick={() => { setWeightsOpen(true); toTop(); }}>Вказати стартові ваги</button>}</section>
          </>}
          {view.flags.senior && profile.goal !== 'health' && <section className="tk-card" aria-label="Вправи на рівновагу">
            <div className="tk-eyebrow">Щотижня</div>
            <p className="tk-p"><b>Тричі на тиждень тренуй рівновагу.</b> Досить 10–15 хвилин: постій на одній нозі, пройдися, ставлячи п’яту до носка, або плавно перенось вагу з ноги на ногу. Тримайся поруч зі стійкою опорою.</p>
          </section>}
          {profile.goal === 'health' && <details className="tw-fold"><summary>План здоров’я на тиждень<small>аеробна активність, баланс, рухливість</small></summary>
            <HealthPlanPanel showJournal profile={profile} weekIndex={wk} log={journal[healthWeekKey(wk)] || {}} onChange={(field, value) => updateLog(healthWeekKey(wk), field, value)} /></details>}
        </>}

        {tab === 'muscles' && <>
          <h1 className="tw-title">М’язи</h1>
          {weekPicker}
          <VolumePanel plan={view} week={week} />
        </>}

        {tab === 'program' && <>
        <section className="tk-card tk-program-hero" aria-labelledby="program-title">
          <div className="tk-program-heading">
            <div>
              <h1 className="tk-h tk-program-title" id="program-title">Тренувальна програма</h1>
              <p className="tk-p tk-program-lead">{GOAL_LABEL[profile.goal]} · {profile.days} {plural(profile.days, 'день', 'дні', 'днів')} на тиждень · {profile.timeCap || 120} хв. Обери день, переглянь вправи й за потреби заміни їх.</p>
            </div>
            <span className={'tk-program-status' + (reviewReason || review.thin.length ? ' has-warning' : '')}><i aria-hidden="true" /> {reviewNote}</span>
          </div>
          <div className="tk-actions" aria-label="Дії з програмою">
            <button type="button" className="tk-action" disabled={review.empty.length > 0} aria-expanded={shareOpen} onClick={() => setShareOpen(!shareOpen)}><LinkArrow /> Поділитися</button>
            <button type="button" className="tk-action" aria-label="Експорт у Excel" onClick={exportXlsx} disabled={exporting || review.empty.length > 0}><span aria-hidden="true">↓</span> {exporting ? 'Готую файл…' : 'Excel'}</button>
            <button type="button" className="tk-action" disabled={review.empty.length > 0} onClick={copy}><span aria-hidden="true">▣</span> Копіювати</button>
            <button type="button" className="tk-action" onClick={() => openTab('muscles')}>Карта навантаження</button>
            <button type="button" className="tk-action" onClick={editProfile}><span aria-hidden="true">⚙</span> Налаштувати</button>
            <button type="button" className="tk-action" onClick={variant}>Інший варіант</button>
            {programRevisions.at(-1)?.summary === BEFORE_VARIANT && programRevisions.at(-1).snapshot
              && <button type="button" className="tk-action" onClick={() => undoVariant(programRevisions.at(-1))}>Повернути попередню програму</button>}
            {startWeightItems(view).length > 0 && <button type="button" className="tk-action" onClick={() => { setWeightsOpen(true); toTop(); }}>Стартові ваги</button>}
          </div>
          {shareOpen && review.empty.length === 0 && <SharePanel state={{ profile, anchors, coachEdits }} onShare={shareProgram} onClose={() => setShareOpen(false)} />}
        </section>

        <PlanReasons plan={view} />
        <PlanReview review={review} profile={profile} edit={editProfile} />
        {alerts.length > 0 && (
          <div className="tk-alert">
            <b>Відновлення між тренуваннями</b>
            {alerts.map((a, i) => <div key={i} style={{ marginBottom: i < alerts.length - 1 ? 6 : 0 }}>{a}</div>)}
          </div>
        )}
        <div className="tk-card">
          <div className="tk-eyebrow">Тренувальний блок · що вищий стовпчик, то більше підходів</div>
          <div className="tk-ramp">
            {weeks.map((w, i) => (
              <button key={i} className="tk-wk" aria-pressed={i === wk} onClick={() => setWk(i)} title={w.tag}>
                <span style={{ height: Math.round(Math.min(w.mult, 1.5) * 55) + '%', background: w.deload ? 'var(--dl)' : w.heavy ? 'var(--hot)' : 'var(--deep)', opacity: w.deload || w.heavy ? 1 : 0.35 + 0.45 * (w.mult - 0.5) }} />
                <b>{i + 1}{w.deload && <small aria-label="легкий тиждень">↓</small>}</b>
              </button>
            ))}
          </div>
          {weeks.some((w) => w.deload) && <p className="tk-hint">↓ легкий тиждень для відновлення</p>}
          <div className="tk-wkmeta">
            <span className="tk-rir">Запас {week.rb}<small>базові вправи</small></span>
            <span className="tk-rir">Запас {week.ri}<small>ізоляція</small></span>
            <span style={{ fontSize: 13, color: 'var(--steel)' }}>
              Тиждень {wk + 1} з {weeks.length} — {week.tag}
              {week.mult !== 1 && ' · обсяг ' + (week.mult < 1 ? '−' : '+') + Math.round(Math.abs(week.mult - 1) * 100) + ' %'}
            </span>
          </div>
          <p className="tk-p" style={{ marginBottom: 0 }}>{week.note}</p>
          <ReserveHelp check={!view.flags.teen && !view.flags.senior} />
        </div>

        <div className="tk-card tk-card-dense tk-current-workout">
          {dayTabs}
          <div className="tk-meta">
            Близько {mins} хв разом із розминкою (близько {Math.round(warmupMinutes(view, view.days[day]))} хв) · {view.days[day].items.length} {plural(view.days[day].items.length, 'вправа', 'вправи', 'вправ')}
            {' · ' + (view.automaticTimeCap ? 'крайня межа ' : 'обрано до ') + view.effectiveTimeCap + ' хв'}
            {view.days[day].trimmed ? ' · частину підходів скорочено, щоб укластися в час' : ''}
            {mins > view.effectiveTimeCap ? ' · після змін довше за обраний час' : ''}
          </div>
          {adaptationNote}
          {dayAlerts}
          {view.days[day].items.map((it, i) => (
            <ExRow key={day + ':' + it.ex.id} item={it} paired={!!it.pair && view.days[day].items.filter((other) => other.pair === it.pair).length > 1} personal={personal}
              unavailable={unavailable} idx={i} week={week} plan={sessionPlan}
              heavy={isHeavy(day, i, week, view)} tech={marks.has(i)}
              anchors={anchors} onAnchor={updateAnchor}
              onCoachEdit={(field, value) => updateCoachPrescription(day, it.ex.id, field, value)}
              onRemoveCustom={() => removeCustomExercise(it.ex.id)}
              onSwap={(ex) => setSwaps((s) => ({ ...s, [day + ':' + plan.days[day].items[i].ex.id]: ex }))} />
          ))}
        </div>
        {week.test && !appliesHere && !profile.fatigue && (
          <div className="tk-card">
            <div className="tk-eyebrow">Контрольний підхід</div>
            <p className="tk-p" style={{ marginBottom: 10 }}>За бажанням заміни один робочий підхід у знайомій базовій вправі на контрольний.</p>
            <div className="tk-rule"><b>Підготовка</b>Почни з легкої ваги й поступово перейди до робочої. Заверши підхід із запланованим запасом.</div>
            <div className="tk-rule"><b>Що вважати прогресом</b>Порівнюй ту саму вправу з однаковою амплітудою, технікою й запасом. Прогрес — це додатковий повтор із тією самою вагою або більша вага на ту саму кількість повторів. Оцінюй кілька тренувань, а не одне.</div>
            <div className="tk-rule"><b>Чого не робити</b>Не перевіряй максимум, якщо є біль або втома. Для порівняння досить звичайного робочого підходу.</div>
          </div>
        )}

        {!personal && <CoachTools days={view.days} revisions={programRevisions} onSaveRevision={saveRevision} onRestoreRevision={restoreRevision}
          currentSnapshot={currentSnapshot} onAddCustom={addCustomExercise} />}
        <ExerciseLibrary profile={profile} />
        <ReadingGuide />
        <details className="tw-fold"><summary>Правила програми<small>запас, темп, прогрес</small></summary>
        <div>
          <div className="tk-rule"><b>Скільки залишати в запасі</b>У базових вправах {week.rb}, в ізоляції {week.ri}. Це практичний орієнтир, щоб не перевтомитися, а не доведене єдине правильне число. Техніка й відновлення важливіші.</div>
          <div className="tk-rule"><b>По одній зміні за раз</b>Програма окремо змінює кількість підходів або запас, щоб легше було зрозуміти, на що реагує тіло. Це зручне практичне правило, а не обов’язкова умова прогресу.</div>
          <div className="tk-rule"><b>Ціль — {GOAL_LABEL[profile.goal]}</b>{GOAL_GUIDANCE[profile.goal]}</div>
          <div className="tk-rule"><b>Темп</b>Опускання, пауза й підйом у секундах. X означає: піднімай швидко, але без ривка. Головне — контролювати рух.</div>
          <div className="tk-rule"><b>Якщо прогрес зупинився</b>Якщо повтори й вага не зростають, порівняй запас, амплітуду, паузи та відновлення. Якщо втома не минає, тимчасово зменш кількість підходів або вагу.</div>
          <div className="tk-rule"><b>Якого прогресу чекати</b>{PROGRESSION[profile.level]}</div>
          <div className="tk-rule"><b>Акцент програми — {(FOCUS[profile.focus] || CUSTOM_FOCUS).label}</b>{(FOCUS[profile.focus] || CUSTOM_FOCUS).note}</div>
          {profile.avoid.length > 0 && <div className="tk-rule"><b>Особисті виключення</b>Цих вправ не буде ні в програмі, ні серед замін: {profile.avoid.map((key) => AVOID[key].label.toLowerCase()).join(', ')}.</div>}
          {!view.flags.teen && week.tech && !week.deload && <div className="tk-rule"><b>Інтенсивні прийоми</b>Дроп-сети й часткові повтори в розтягнутому положенні роби не більше ніж у 2 підходах за тренування, лише в ізоляції й ніколи в базових вправах. На розвантажувальних тижнях прибери їх повністю. Ці прийоми необов’язкові.</div>}
          {(view.flags.teen || view.flags.senior || profile.balance !== 'steady') && <div className="tk-rule"><b>Індивідуальний вибір вправ</b>{ageNote(profile)}</div>}
        </div>
        </details>
        </>}

        {tab === 'progress' && <>
          <h1 className="tw-title">Прогрес</h1>
          {personal && sessionHistory.length > 0 && !reportSession && <button type="button" className="tw-second" onClick={() => setReportId(sessionHistory.at(-1).id)}>Надіслати останнє тренування тренеру</button>}
          {reportSession && <ReportPanel session={reportSession} onSend={sendReport} onClose={() => setReportId(null)} />}
          <ProgressDashboard history={sessionHistory} onDelete={deleteSession} onEdit={editHistory} plannedSets={progress.planned} plannedSessionsPerWeek={profile.days} />
          <BodyLog body={body} onChange={setBody} />
        </>}

        {tab === 'profile' && <>
          <h1 className="tw-title">Профіль</h1>
          <section className="tk-card" aria-label="Анкета">
            {!personal && <label className="tk-lbl">Ім’я або код клієнта
              <input className="tw-input" type="text" maxLength="120" autoComplete="off" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Наприклад: Клієнт А" /></label>}
          <div className="tk-chips">
            <span className="tk-chip">{profile.age} р.</span>
            {profile.sex !== 'x' && <span className="tk-chip">{SEX[profile.sex].label}</span>}
            <span className="tk-chip">{profile.mode === 'custom' ? 'Власна розкладка' : profile.programStyle === 'auto' ? 'Формат: автоматично' : PROGRAM_STYLE_LABEL[profile.programStyle]}</span>
            <span className="tk-chip">{LEVEL_LABEL[profile.level]}</span>
            <span className="tk-chip">{profile.days} {plural(profile.days, 'день', 'дні', 'днів')} на тиждень</span>
            <span className="tk-chip">{PLACE_LABEL[profile.place]}</span>
            {profile.place === 'home' && profile.homeEquipment.map((item) => <span className="tk-chip" key={'equipment-' + item}>{HOME_EQUIPMENT_LABEL[item]}</span>)}
            <span className="tk-chip">{GOAL_LABEL[profile.goal]}</span>
            <span className="tk-chip">{(FOCUS[profile.focus] || CUSTOM_FOCUS).label}</span>
            <span className="tk-chip">{weeks.length} тижнів</span>
            {profile.priority.map((m) => <span className="tk-chip" key={m}>↑ {MUSCLE[m]}</span>)}
            {profile.avoid.map((key) => <span className="tk-chip" key={'avoid-' + key}>× {AVOID[key].label}</span>)}
          </div>
            <button type="button" className="tw-second" onClick={editProfile}>Змінити анкету</button>
            {startWeightItems(view).length > 0 && <button type="button" className="tw-second" onClick={() => { setWeightsOpen(true); toTop(); }}>Змінити робочі ваги</button>}
          </section>
          <section className="tk-card" aria-label="Навантаження">
            <h2 className="tk-h">Відновлення та навантаження</h2>
            <label className="tk-check">
              <input type="checkbox" checked={profile.fatigue} onChange={(e) => setFatigue(e.target.checked)} />
              <span><b>Полегшити програму, якщо сон погіршився або сил бракує другий тиждень поспіль.</b> Інтенсивних прийомів не буде, в ізоляції стане на один підхід менше, базові вправи не зміняться.</span>
            </label>
            <label className="tk-check">
              <input type="checkbox" checked={autoAdjust} onChange={(e) => { setAutoAdjust(e.target.checked); if (!e.target.checked) setPendingAdaptation(null); }} />
              <span><b>Полегшувати наступне тренування за журналом.</b> Якщо готовність низька, важкість 9–10 або біль від 4 з 10, підходів і планової ваги стане менше.</span>
            </label>
            <div className={'tk-adaptation ' + adaptation.level}><b>Зараз:</b> {adaptation.message}</div>
          </section>
          <section className="tk-card" aria-label="Дані">
            <h2 className="tk-h">Дані на цьому пристрої</h2>
            <p className="tk-p">Усе зберігається автоматично, лише в цьому браузері й без шифрування. За допомогою резервної копії можна перенести всіх людей на інший пристрій.</p>
            <BackupTools key={clientId} onSave={exportBackup} allowSingle={others} />
            <LockSettings />
            <button type="button" className="tw-second" onClick={() => importRef.current?.click()}>Імпортувати резервну копію</button>
            {personal && <button type="button" className="tw-second" onClick={showClients}>Перейти до списку клієнтів</button>}
            <button type="button" className="tk-mini" onClick={() => setPersonal(!personal)}>{personal ? 'Відкрити інструменти тренера для цієї програми' : 'Це моя власна програма'}</button>
            <button type="button" className="tk-mini tk-danger" onClick={deleteClient}>Видалити {personal ? 'цю програму' : 'цього клієнта'}</button>
          </section>
          {importInput}
        <p className="tk-foot">Застосунок розрахований на людей від 14 до 70 років. Автоматичні програми не підходять під час вагітності й після пологів, для реабілітації, у разі остеопорозу або відомих захворювань серця й судин, нирок чи обміну речовин, навіть якщо це гіпертонія під контролем. Це навчальний застосунок, а не медична порада, і дані в ньому не зашифровані. Якщо з’явиться різкий біль, оніміння, біль у грудях, непритомність чи незвична задишка, припини тренування й звернися по медичну допомогу.</p>
          <div className="tk-credit" aria-label="Розробник Ihor Samchenko"><span>Розробник</span><strong>Ihor Samchenko</strong></div>
        </>}
      </main>
      <nav className="tw-nav" aria-label="Розділи">{TABS.map(([key, label, path]) => (
        <button type="button" key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => openTab(key)}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>{label}</button>
      ))}</nav>
    </div>
  );
}

export default function TrainingConstructor() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('tk-theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  });
  useEffect(() => { try { localStorage.setItem('tk-theme', theme); } catch (e) {} }, [theme]);
  const toggleTheme = () => setTheme((value) => value === 'dark' ? 'light' : 'dark');
  return (
    <ErrorBoundary theme={theme} onThemeToggle={toggleTheme}>
      <ScreenGuard css={CSS} theme={theme}><TrainingConstructorInner theme={theme} onThemeToggle={toggleTheme} /></ScreenGuard>
    </ErrorBoundary>
  );
}

// HelpLabel і HomeEquipmentPanel тепер в анкеті; реекспорт зберігає наявні імпорти.
export { HelpLabel, HomeEquipmentPanel } from './components/Questionnaire.jsx';
export { ReadingGuide };
