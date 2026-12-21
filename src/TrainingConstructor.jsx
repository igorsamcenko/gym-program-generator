import PlanReview from './components/PlanReview.jsx';
import SharePanel from './components/SharePanel.jsx';
import { downloadProgramXlsx, programTextLines } from './exportProgram.js';
import { anchorsFromSession, sessionExercises, sessionSnapshot } from './journalSession.js';
import Wizard, { ageNote } from './components/Questionnaire.jsx';
import { reviewPlan } from './planReview.js';
import { POSITIONS } from './data/positions.js';
import './guide.css';
import { useState, useMemo, useEffect, useRef, Component } from "react";
import { TechniqueImage, Technique, ExerciseLibrary } from './components/Technique.jsx';
import { NutritionImport } from './components/NutritionImport.jsx';
import { isTrainingBackup } from './nutrition.js';
import { EX } from './data/exercises.js';
import HealthPlanPanel from './components/HealthPlanPanel.jsx';
import ProgressDashboard from './components/ProgressDashboard.jsx';
import { healthWeekKey } from './healthPlan.ts';
import { completedSetCount, sanitizeHistory } from './journalAnalytics.ts';
import { applyCoachEdits, prescriptionKey, sanitizeClientProfiles, sanitizeCoachEdits } from './coachTools.ts';
import { trainingAdaptation } from './trainingAdaptation.ts';
import { CSS } from './styles.js';
import { downloadJson, storage } from './persistence.js';
import {
  REGION, REGION_GROUP, MUSCLE, uniLabel,
  PLACE_LABEL, HOME_EQUIPMENT_LABEL, WEEKDAYS, LEVEL_LABEL, GOAL_LABEL, PROGRAM_STYLE_LABEL,
} from './data/labels.js';
import {
  SEX, FOCUS, CUSTOM_FOCUS, AVOID, GOAL_GUIDANCE, loadFor, loadStepFor, estimated1RM, e1rmConfidence, isLoadable, PROGRESSION, canSwap,
  buildPlan, isHeavy, setsFor, rirFor, repsFor, tempoFor, restFor, progressionSuggestion, targetFor,
  weeklyVolume, sessionMinutes, scheduleWarnings, frequency, techMarks, warmup, warmupMinutes, applySwapsToPlan,
  sanitizeProfile,
} from './engine.js';
import {
  APP_STATE_VERSION, SHARE_PREFIX, START_PROFILE, assignPendingAdaptation, cancelPendingAdaptation, cleanAnchors, cleanJournal, cleanPendingAdaptation, cleanRevisions, decodeSharePayload,
  diffProgramSnapshots, encodeSharePayload, hasSavedWork, hydrateSwaps, journalKey, makeBackupPayload, makeProgramSnapshot, makeSharePayload,
  serializeSwaps,
} from './appState.js';

const STATE_KEY = 'tk-state';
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

function Header({ theme, onToggle }) {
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
      <div className="tk-credit" aria-label="Developed by Ihor Samchenko">
        <span>developed by</span><strong>Ihor Samchenko</strong>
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
    ['Тренувальний блок', 'Послідовність тижнів програми: від входження в навантаження до важчих фаз і розвантаження. У спортивній термінології це мезоцикл, а не річний макроцикл.'],
    ['3 × 8–12', 'Три робочі підходи по 8–12 повторів. Розминочні та підвідні підходи сюди не входять.'],
    ['RIR 2', 'Зупини підхід, коли відчуваєш, що зміг би виконати ще приблизно два чисті повтори. RIR 0 — повторів у запасі немає.'],
    ['Темп 3-0-2', 'Три секунди опускання, без паузи, дві секунди підйому. X означає швидкий контрольований підйом.'],
    ['База та ізоляція', 'Базова вправа навантажує кілька суглобів і груп; ізоляційна переважно спрямована на одну групу.'],
    ['Тижневий обсяг', 'Кількість робочих підходів на м’язову групу за тиждень. Висота стовпчика показує відносний обсяг, а не вагу.'],
    ['Делоад / DL', 'Запланований легший тиждень зі зменшеними вагою й кількістю підходів для відновлення.'],
    ['Важкий блок', 'Підходи на 3–6 повторів у вибраних базових вправах. Це не тест максимуму й не вимога працювати до відмови.'],
    ['SFR', 'Співвідношення тренувального стимулу до втоми: перевагу отримує варіант, що добре навантажує м’яз без зайвої системної втоми.'],
    ['Відпочинок', 'Зазначений час між робочими підходами. Якщо дихання або техніка ще не відновилися, відпочинь трохи довше.'],
  ];
  return (
    <details className="tk-reading">
      <summary>
        <span className="tk-reading-heading">
          <strong>Як читати програму</strong>
          <small>RIR, темп, підходи, делоад та інші позначення</small>
        </span>
        <span className="tk-reading-arrow" aria-hidden="true">⌄</span>
      </summary>
      <div className="tk-reading-body">
        <p className="tk-reading-intro">Відкрий цей словник у будь-який момент, якщо позначення біля вправи або тижня незрозуміле.</p>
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

function ExRow({ item, unavailable, previous, personal, idx, week, plan, heavy, tech, onSwap, onCoachEdit, onRemoveCustom, anchors, onAnchor, log, onLog, showJournal }) {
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
  const loadUnit = item.ex.eq === 'dumbbell' ? 'кг на одну гантель' : 'кг';
  const plannedLoad = loadFor(item, week, heavy, anchors, plan);
  const progression = progressionSuggestion(log, item, week, plan, heavy);
  const setLog = (index, field, value) => {
    const next = Array.from({ length: sets }, (_, i) => ({ ...((log.sets || [])[i] || {}) }));
    if (value === '') delete next[index][field];
    else next[index][field] = value;
    onLog('sets', next);
  };

  return (
    <div className="tk-ex">
      <div className="tk-idx">{String(idx + 1).padStart(2, '0')}</div>
      <div className="tk-exbody">
        <div className="tk-exname">
          {item.ex.n}
          {heavy && <span className="tk-badge tk-b-heavy">ВАЖКИЙ БЛОК</span>}
          {item.boost && <span className="tk-badge tk-b-prio">ПРІОРИТЕТ</span>}
          {item.ex.manualOnly && <span className="tk-badge tk-b-tech">ЛИШЕ РУЧНА ЗАМІНА</span>}
        </div>
        <dl className="tk-presc">
          <div><dt>Підходи</dt><dd>{sets}</dd></div>
          <div><dt>{item.ex.u === 'time' ? 'Тривалість' : 'Повторення'}</dt><dd>{repsFor(item, p.goal, week, heavy, plan)}</dd></div>
          {item.ex.u !== 'time' && <div><dt>RIR · у запасі</dt><dd>{rirFor(item, week, plan)}</dd></div>}
          <div><dt>Відпочинок</dt><dd>{restFor(item, plan, heavy)}</dd></div>
        </dl>
        <div className="tk-presc-note">{item.ex.u === 'time' ? 'Утримання' : <>Темп <strong>{tempo}</strong></>}{uniLabel(item.ex) ? ' · ' + uniLabel(item.ex) + (item.ex.alternating ? ' · пауза після обох сторін' : '') : ''}</div>
        {isLoadable(item.ex) && !!plannedLoad && <div className="tk-planned-load"><span>Планова вага</span><strong>{plannedLoad} {loadUnit}</strong></div>}
        <div className="tk-tags">
          {REGION[item.ex.rg]}{item.ex.s && item.ex.s.length ? ' + ' + item.ex.s.map((x) => MUSCLE[x]).join(', ') : ''} · {item.ex.t === 'comp' ? 'базова' : 'ізоляція'}
          {tech && <span className="tk-badge tk-b-tech">за бажанням · дроп-сет в останньому підході</span>}
        </div>
        {!personal && <button className="tk-mini tk-ex-action tk-edit-action" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Закрити редактор' : 'Редагувати призначення'}</button>}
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
            <label>RIR<input type="number" min="0" max="10" placeholder={String(rirFor(item, week, plan))} value={item.coach?.rir ?? ''} onChange={(e) => onCoachEdit('rir', e.target.value)} /></label>
            <CoachTextField label="Темп" placeholder={tempo} value={item.coach?.tempo}
              pattern="[0-9Xx—]-[0-9Xx—]-[0-9Xx—]" hint="Наприклад 2-1-X" onCommit={(value) => onCoachEdit('tempo', value)} />
            </>}
            <label>Пауза<input type="text" maxLength="40" placeholder={restFor(item, plan, heavy)} value={item.coach?.rest ?? ''} onChange={(e) => onCoachEdit('rest', e.target.value)} /></label>
            {isLoadable(item.ex) && <label>Базова вага, {loadUnit}<input type="number" min="0" max="1000" step="0.1" value={item.coach?.load ?? ''} onChange={(e) => onCoachEdit('load', e.target.value)} /></label>}
            {isLoadable(item.ex) && <label>Крок доступної ваги, кг<input type="number" min="0.1" max="50" step="0.1" placeholder={String(loadStepFor(item))} value={item.coach?.loadStep ?? ''} onChange={(e) => onCoachEdit('loadStep', e.target.value)} /></label>}
            {item.coach?.sets && <label className="tk-check"><input type="checkbox" checked={!!item.coach.fixedSets} onChange={(e) => onCoachEdit('fixedSets', e.target.checked)} /><span>Фіксувати підходи в усі тижні</span></label>}
            {isLoadable(item.ex) && item.coach?.load && <label className="tk-check"><input type="checkbox" checked={!!item.coach.fixedLoad} onChange={(e) => onCoachEdit('fixedLoad', e.target.checked)} /><span>Фіксувати вагу в усі тижні</span></label>}
            <p className="tk-hint">Без фіксації ручне значення є базовим і змінюється за тижневою періодизацією та на делоаді. Крок ваги за замовчуванням залежить від типу обладнання; для гантелей значення вказується на одну гантель. Для конкретного стека чи мікродисків введи фактичний крок.</p>
            {isLoadable(item.ex) && (
              <details className="tk-anchor-settings">
                <summary>Розрахунок ваги за контрольним підходом</summary>
                <p className="tk-hint">Необов’язково: вкажи відомий підхід клієнта, щоб розрахувати орієнтовну вагу за тижнями.</p>
                <div className="tk-load">
                <label className="tk-logfield">Орієнтир, {item.ex.eq === 'dumbbell' ? 'кг/гантель' : 'кг'}
                <input className="tk-wnum" aria-label={item.ex.eq === 'dumbbell' ? 'Орієнтир ваги однієї гантелі' : 'Орієнтир ваги'} type="number" step="0.1" min="0" placeholder={item.ex.eq === 'dumbbell' ? 'кг/гантель' : 'вага, кг'}
                  value={anchor.weight || ''} onChange={(e) => onAnchor(item.ex.id, 'weight', e.target.value)} />
                </label>
                <label className="tk-logfield">Повтори
                <input className="tk-wnum" aria-label="Повтори з орієнтирною вагою" type="number" step="1" min="1" max="30" placeholder="повтори"
                  value={anchor.reps || ''} onChange={(e) => onAnchor(item.ex.id, 'reps', e.target.value)} />
                </label>
                <label className="tk-logfield">RIR
                <input className="tk-wnum" aria-label="RIR орієнтирного підходу" type="number" step="1" min="0" max="10" placeholder="RIR"
                  value={anchor.rir ?? ''} onChange={(e) => onAnchor(item.ex.id, 'rir', e.target.value)} />
                </label>
                {e1rm && <span style={{ fontSize: 11, color: 'var(--steel)' }}>орієнтовний 1ПМ ≈ {roundDisplay(e1rm)} кг · {e1rmQuality.label} · планова вага залежить від цілі й тижня</span>}
                {e1rmQuality && !e1rmQuality.eligible && <span style={{ fontSize: 11, color: 'var(--hot)' }}>Цей підхід не є якірним для e1RM: автоматичний розрахунок не використовує понад 15 повторів або RIR понад 5.</span>}
                {rawAnchor && typeof rawAnchor !== 'object' && <span style={{ fontSize: 11, color: 'var(--hot)' }}>старий орієнтир: підтвердь повтори або RIR, щоб перейти на розрахунок від орієнтовного 1ПМ</span>}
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
          {heavy && <p><b>Важкий блок</b>Після розминки виконай {sets} × {repsFor(item, p.goal, week, heavy, plan)} у темпі {tempo}. Збережи запланований запас.</p>}
        </Technique>}
        {swap && <div className="tk-swap">{alts.map((a) => (
          <button key={a.id} className="tk-opt" onClick={() => { onSwap(a); setSwap(false); }}>
            <img src={import.meta.env.BASE_URL + a.media.src} loading="lazy" width="84" height="56" alt="" />{a.n}
          </button>
        ))}</div>}
        {showJournal && (
          <>
            {previous && <div className="tk-previous">
              <b>Минуле тренування · {previous.date}</b>
              {previous.sets.map((s, i) => <span key={i}>{s.weight > 0 ? s.weight + (item.ex.eq === 'dumbbell' ? ' кг/гантель × ' : ' кг × ') : ''}{s.reps}{item.ex.u === 'time' ? ' с' : ' повт.'}{s.rir != null ? ' · RIR ' + s.rir : ''}</span>)}
            </div>}
            <div className={'tk-log tk-exercise-log' + (log.done ? ' is-done' : '')}>
              <div className="tk-logheading"><strong>Журнал підходів</strong><label className="tk-logdone">
                <input type="checkbox" checked={!!log.done} onChange={(e) => onLog('done', e.target.checked)} />
                Вправу виконано
              </label></div>
              {Array.from({ length: sets }, (_, setIndex) => (
                <div key={setIndex} className={'tk-set-row' + (isLoadable(item.ex) ? '' : ' tk-set-bodyweight')} role="group" aria-label={'Підхід ' + (setIndex + 1)}>
                  <b className="tk-set-number"><span>Підхід</span> {setIndex + 1}</b>
                  {isLoadable(item.ex) && <label className="tk-logfield">{item.ex.eq === 'dumbbell' ? 'кг/гантель' : 'кг'}<input type="number" min="0" step="0.1" value={log.sets?.[setIndex]?.weight ?? ''} onChange={(e) => setLog(setIndex, 'weight', e.target.value)} /></label>}
                  <label className="tk-logfield">{item.ex.u === 'time' ? 'сек' : 'повт.'}<input type="number" min="0" step="1" value={log.sets?.[setIndex]?.reps ?? ''} onChange={(e) => setLog(setIndex, 'reps', e.target.value)} /></label>
                  {item.ex.u !== 'time' && <label className="tk-logfield">RIR<input type="number" min="0" max="10" step="1" value={log.sets?.[setIndex]?.rir ?? ''} onChange={(e) => setLog(setIndex, 'rir', e.target.value)} /></label>}
                </div>
              ))}
              <div className="tk-log-notes"><label className="tk-logfield">Біль 0–10
                <input type="number" min="0" max="10" step="1" value={log.pain ?? ''} onChange={(e) => onLog('pain', e.target.value)} />
              </label>
              <label className="tk-logfield tk-note-field">Нотатка
                <input type="text" maxLength="1000" value={log.note ?? ''} onChange={(e) => onLog('note', e.target.value)} />
              </label></div>
            </div>
            {progression && <div className="tk-hint" style={{ marginTop: 7 }}><b>Наступний крок:</b> {progression}</div>}
          </>
        )}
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
      <div className="tk-eyebrow">Тижневий обсяг · робочі підходи</div>
      <div className="tk-vol">
        {Object.keys(MUSCLE).map((k) => {
          const [lo, hi] = targetFor(plan.profile.level, k, plan.flags.teen, plan.profile.sex, plan.profile.goal);
          const v = roundDisplay(byMuscle[k] || 0);
          const fr = freq[k] || 0;
          const cls = v < lo ? 'low' : v > hi ? 'over' : '';
          const parts = (subs[k] || []).filter(([, n]) => n > 0);
          return (
            <div className="tk-volrow" key={k}>
              <span>{MUSCLE[k]}</span>
              <span className="tk-track"><span className={'tk-fill ' + cls} style={{ width: Math.min(100, (v / (hi * 1.25)) * 100) + '%' }} /></span>
              <span className="tk-volnum"><b>{direct[k] || 0} прямих · {v} разом</b><small>Орієнтир у піковий тиждень {lo}-{hi}</small></span>
              {v > 0 && fr < 2 && <span className="tk-split" style={{ color: 'var(--hot)' }}>частота {fr}×/тиж — перевір, чи зручно виконати весь обсяг якісно; другий день може лише полегшити його розподіл</span>}
              {parts.length > 0 && <span className="tk-split">{parts.map(([rg, n]) => (REGION[rg].split(' · ')[1] || REGION[rg]) + ' ' + n).join(' · ')}</span>}
            </div>
          );
        })}
      </div>
      <p className="tk-hint" style={{ marginTop: 14 }}>
        Прямі підходи навантажують групу як основну. Сума включає частку роботи у допоміжній ролі. Коефіцієнти й діапазони приблизні. Легкі тижні можуть бути нижче орієнтира.
      </p>
      {Object.keys(plan.volumeTrimmed || {}).length > 0 && (
        <p className="tk-hint">Генератор автоматично зменшив зайві підходи на піковому тижні, щоб жодна група не перевищувала свою верхню межу.</p>
      )}
      {Object.keys(plan.volumeAdded || {}).length > 0 && (
        <p className="tk-hint">Генератор додав підходи до нижніх орієнтирів там, де це не порушувало стелю обсягу або вибраний ліміт часу.</p>
      )}
      {Object.keys(plan.volumeBelowFloor || {}).length > 0 && (
        <p className="tk-hint" style={{ color: 'var(--hot)' }}>
          Нижній орієнтир не досягнуто для: {Object.entries(plan.volumeBelowFloor).map(([muscle, value]) => MUSCLE[muscle] + ' ' + value.value + '/' + value.lo).join(', ')}.
          Причина — доступні вправи, розклад або ліміт часу; це позначено явно, а не приховано.
        </p>
      )}
    </div>
  );
}

function CoachWorkspacePanel({
  days, clientName, onClientName, revisions, onSaveRevision, onRestoreRevision, currentSnapshot,
  autoAdjust, onAutoAdjust, adaptation, onAddCustom, clients, onSaveClient, onLoadClient, onDeleteClient,
}) {
  const [draft, setDraft] = useState({ day: 0, name: '', muscle: 'back', type: 'comp', sets: 3, reps: '8–12', rir: 2, tempo: '2-0-2', rest: '90 с' });
  const [revisionNote, setRevisionNote] = useState('');
  const change = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  return (
    <details className="tk-card tk-coach-workspace">
      <summary><b>Робоче місце тренера</b><span>клієнти · власні вправи · версії програми</span></summary>
      <div className="tk-coach-body">
        <label className="tk-wide-label">Ім’я або код клієнта
          <input type="text" maxLength="120" value={clientName} onChange={(e) => onClientName(e.target.value)} placeholder="Наприклад: Клієнт А" />
        </label>
        <p className="tk-hint">Профілі зберігаються лише в цьому браузері. Для приватності використовуй код клієнта; резервна копія переносить профілі на інший пристрій.</p>
        <div className="tk-client-actions">
          <button type="button" className="tk-mini" disabled={!clientName.trim()} onClick={onSaveClient}>Зберегти профіль клієнта</button>
          {clients.map((client) => (
            <span className="tk-client" key={client.id}>
              <button type="button" className="tk-mini" onClick={() => onLoadClient(client.id)}>{client.name}</button>
              <button type="button" className="tk-mini tk-danger" aria-label={'Видалити профіль ' + client.name} onClick={() => onDeleteClient(client.id)}>×</button>
            </span>
          ))}
        </div>
        <details className="tk-coach-section"><summary>Корекція навантаження за журналом</summary>
        <label className="tk-check">
          <input type="checkbox" checked={autoAdjust} onChange={(e) => onAutoAdjust(e.target.checked)} />
          <span><b>Автоматично коригувати наступну сесію за журналом.</b> Низька готовність, session-RPE 9–10 або біль ≥4/10 зменшують підходи й планову вагу.</span>
        </label>
        <div className={'tk-adaptation ' + adaptation.level}><b>Поточне рішення:</b> {adaptation.message}</div>
        </details>

        <details className="tk-coach-section"><summary>Додати власну вправу</summary>
        <div className="tk-coach-editor">
          <label>День<select value={draft.day} onChange={(e) => change('day', Number(e.target.value))}>{days.map((day, index) => <option value={index} key={index}>{index + 1}. {day.name}</option>)}</select></label>
          <label>Назва<input type="text" maxLength="120" value={draft.name} onChange={(e) => change('name', e.target.value)} /></label>
          <label>Основна група<select value={draft.muscle} onChange={(e) => change('muscle', e.target.value)}>{Object.entries(MUSCLE).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
          <label>Тип<select value={draft.type} onChange={(e) => change('type', e.target.value)}><option value="comp">базова</option><option value="iso">ізоляція</option></select></label>
          <label>Підходи<input type="number" min="1" max="12" value={draft.sets} onChange={(e) => change('sets', e.target.value)} /></label>
          <label>Повтори<input type="text" maxLength="12" value={draft.reps} onChange={(e) => change('reps', e.target.value)} /></label>
          <label>RIR<input type="number" min="0" max="10" value={draft.rir} onChange={(e) => change('rir', e.target.value)} /></label>
          <button type="button" className="tk-mini" disabled={!draft.name.trim()} onClick={() => { onAddCustom(draft); change('name', ''); }}>Додати до програми</button>
        </div>

        </details>
        <details className="tk-coach-section"><summary>Історія змін програми</summary>
        <div className="tk-revision-add">
          <input aria-label="Опис зміни програми" type="text" maxLength="240" value={revisionNote} onChange={(e) => setRevisionNote(e.target.value)} placeholder="Що і чому змінено" />
          <button type="button" className="tk-mini" onClick={() => { onSaveRevision(revisionNote); setRevisionNote(''); }}>Зберегти ревізію</button>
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
              </> : <small> Старий запис без знімка — відкат недоступний.</small>}
            </li>;
          })}</ul>
        ) : <p className="tk-hint">Ревізій ще немає. Згенерована або вручну зафіксована зміна з’явиться тут.</p>}
        </details>
      </div>
    </details>
  );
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
              Сталася непередбачена помилка. Найімовірніша причина — застарілі дані в збереженому профілі.
            </div>
            <button className="tk-cta" onClick={async () => { try { await storage.delete('tk-state'); } catch (e) {} location.reload(); }}>
              Скинути збережені дані й почати заново
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function TrainingConstructorInner({ theme, onThemeToggle }) {
  const [profile, setProfile] = useState(START_PROFILE);
  const [personal, setPersonal] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [anchors, setAnchors] = useState({});
  const [journal, setJournal] = useState({});
  const [showJournal, setShowJournal] = useState(false);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [coachEdits, setCoachEdits] = useState({ prescriptions: {}, customExercises: [] });
  const [programRevisions, setProgramRevisions] = useState([]);
  const [clientName, setClientName] = useState('');
  const [clients, setClients] = useState([]);
  const [autoAdjust, setAutoAdjust] = useState(true);
  const [pendingAdaptation, setPendingAdaptation] = useState(null);
  const [screeningRequired, setScreeningRequired] = useState(false);
  const [wizardVersion, setWizardVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [plan, setPlan] = useState(null);
  const [wk, setWk] = useState(0);
  const [day, setDay] = useState(0);
  const [swaps, setSwaps] = useState({});
  const [buildErr, setBuildErr] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const importRef = useRef(null);
  const initialLoadRef = useRef(false);
  const storageErrorRef = useRef(false);
  const set = (patch) => setProfile((s) => ({ ...s, ...patch }));
  const showToast = (message, type = 'ok') => {
    setToast({ message, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  };
  const applyPortableState = (raw, includeJournal = true, requireScreening = false) => {
    if (!raw || typeof raw !== 'object' || !raw.profile) throw new Error('Файл не містить профілю програми');
    const safe = sanitizeProfile(raw.profile);
    setPersonal(!includeJournal || raw.personal === true);
    const needsScreening = requireScreening || raw.screeningRequired === true;
    const restoredPlan = needsScreening || raw.built === false ? null : buildPlan(safe);
    setProfile(safe);
    setAgeConfirmed(raw.ageConfirmed !== false);
    setAnchors(cleanAnchors(raw.anchors));
    setSwaps(hydrateSwaps(raw.swaps, EX));
    setJournal(includeJournal ? cleanJournal(raw.journal) : {});
    setSessionHistory(includeJournal ? sanitizeHistory(raw.history) : []);
    setCoachEdits(sanitizeCoachEdits(raw.coachEdits));
    setProgramRevisions(includeJournal ? cleanRevisions(raw.revisions) : []);
    setClientName(includeJournal && typeof raw.clientName === 'string' ? raw.clientName.slice(0, 120) : '');
    setClients(includeJournal ? sanitizeClientProfiles(raw.clients) : []);
    setAutoAdjust(!includeJournal || raw.autoAdjust !== false);
    setPendingAdaptation(includeJournal ? cleanPendingAdaptation(raw.pendingAdaptation) : null);
    setScreeningRequired(needsScreening);
    setWizardVersion((current) => current + 1);
    setPlan(restoredPlan);
    setWk(0);
    setDay(0);
    setBuildErr(null);
  };
  const build = (p) => {
    try {
      const prof = p || profile;
      const nextPlan = buildPlan(prof);
      setProfile(nextPlan.profile);
      setPlan(nextPlan);
      setScreeningRequired(false);
      if (!screeningRequired) setPendingAdaptation(null);
      const revisionAt = new Date().toISOString();
      setProgramRevisions((current) => [...current, {
        at: revisionAt,
        id: 'revision-' + revisionAt,
        summary: screeningRequired ? 'Імпортований план допущено після нового скринінгу' : 'Створено нову версію програми',
        snapshot: makeProgramSnapshot({ profile: prof, anchors, swaps: screeningRequired ? swaps : {}, coachEdits }),
      }].slice(-30));
      if (!screeningRequired) setSwaps({});
      setWk(0); setDay(0); setBuildErr(null);
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  const variant = () => {
    try {
      const prof = { ...profile, seed: (profile.seed || 0) + 1 };
      setProfile(prof); setPlan(buildPlan(prof)); setSwaps({}); setPendingAdaptation(null); setBuildErr(null);
    } catch (e) { setBuildErr(e.message || String(e)); }
  };
  const setFatigue = (v) => {
    try {
      const prof = { ...profile, fatigue: v };
      setProfile(prof); setPlan(buildPlan(prof)); setBuildErr(null);
    } catch (e) { setBuildErr(e.message || String(e)); }
  };

  // збереження між сесіями
  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;
    (async () => {
      try {
        const record = await storage.get(STATE_KEY);
        const saved = record ? JSON.parse(record.value) : null;
        if (location.hash.startsWith(SHARE_PREFIX)) {
          let shared;
          try {
            shared = decodeSharePayload(location.hash.slice(SHARE_PREFIX.length));
          } catch {
            showToast('Не вдалося відкрити програму з посилання', 'bad');
          }
          history.replaceState(null, '', location.pathname + location.search);
          if (shared && (!hasSavedWork(saved) || window.confirm('Замінити локальну програму, журнал і збережені профілі програмою з посилання? Щоб спершу зберегти резервну копію, натисни «Скасувати».'))) {
            applyPortableState(shared, false, true);
            showToast('Посилання отримано - заверши власний скринінг перед відкриттям плану');
            setLoaded(true);
            return;
          }
        }
        if (record) applyPortableState(saved, true);
        setLoaded(true);
      } catch {
        setLoadError(true);
      }
    })();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await storage.set(STATE_KEY, JSON.stringify({
          version: APP_STATE_VERSION,
          personal, profile,
          anchors: cleanAnchors(anchors),
          swaps: serializeSwaps(swaps),
          journal: cleanJournal(journal),
          history: sanitizeHistory(sessionHistory),
          coachEdits: sanitizeCoachEdits(coachEdits),
          revisions: cleanRevisions(programRevisions),
          clientName,
          clients: sanitizeClientProfiles(clients),
          autoAdjust,
          pendingAdaptation: cleanPendingAdaptation(pendingAdaptation),
          built: !!plan,
          screeningRequired,
          ageConfirmed,
        }));
        storageErrorRef.current = false;
      } catch (e) {
        if (!storageErrorRef.current) showToast('Не вдалося зберегти дані на пристрої. Експортуй резервну копію та перевір вільне місце браузера.', 'bad');
        storageErrorRef.current = true;
      }
    })();
  }, [personal, profile, anchors, swaps, journal, sessionHistory, coachEdits, programRevisions, clientName, clients, autoAdjust, pendingAdaptation, plan, loaded, screeningRequired, ageConfirmed]);
  const reset = async () => {
    if (!window.confirm('Скинути профіль, параметри програми, журнал та всі збережені профілі клієнтів? Перед цим можна зберегти резервну копію.')) return;
    try { await storage.delete(STATE_KEY); }
    catch { showToast('Не вдалося скинути локальні дані', 'bad'); return; }
    setProfile(START_PROFILE);
    setAgeConfirmed(false);
    setPersonal(false);
    setAutoAdjust(true);
    setWk(0);
    setDay(0);
    setShowJournal(false);
    setBuildErr(null);
    setWizardVersion((current) => current + 1);
    setAnchors({});
    setSwaps({});
    setJournal({});
    setSessionHistory([]);
    setCoachEdits({ prescriptions: {}, customExercises: [] });
    setProgramRevisions([]);
    setClientName('');
    setClients([]);
    setPendingAdaptation(null);
    setScreeningRequired(false);
    setPlan(null);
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
      summary: String(summary || 'Ручне коригування призначень').trim().slice(0, 240),
      snapshot: makeProgramSnapshot({ profile, anchors, swaps, coachEdits: nextCoachEdits }),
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
  const saveClientProfile = () => {
    const name = clientName.trim();
    if (!name) return;
    const state = makeBackupPayload({
      profile, anchors, swaps, coachEdits, journal, history: sessionHistory,
      revisions: programRevisions, clientName: name, autoAdjust, pendingAdaptation, built: !!plan,
    });
    setClients((current) => {
      const existing = current.find((client) => client.name.toLocaleLowerCase('uk-UA') === name.toLocaleLowerCase('uk-UA'));
      const saved = { id: existing?.id || 'client-' + Date.now().toString(36), name, savedAt: new Date().toISOString(), state };
      return sanitizeClientProfiles([...current.filter((client) => client.id !== saved.id), saved]);
    });
    showToast('Профіль клієнта збережено');
  };
  const loadClientProfile = (id) => {
    const client = clients.find((item) => item.id === id);
    if (!client) return;
    applyPortableState(client.state, true, false);
    setClients(clients);
    setClientName(client.name);
    showToast('Профіль клієнта відкрито');
  };
  const deleteClientProfile = (id) => {
    const client = clients.find((item) => item.id === id);
    if (!client || !window.confirm('Видалити локальний профіль клієнта «' + client.name + '»?')) return;
    setClients((current) => current.filter((item) => item.id !== id));
    showToast('Профіль клієнта видалено');
  };
  const saveRevision = (summary) => {
    saveSnapshotRevision(summary);
    showToast('Ревізію програми зі знімком збережено');
  };
  const restoreRevision = (revision) => {
    if (!revision?.snapshot || !window.confirm('Відновити цю версію програми? Поточний журнал тренувань залишиться без змін.')) return;
    const safe = sanitizeProfile(revision.snapshot.profile);
    setProfile(safe);
    setAnchors(cleanAnchors(revision.snapshot.anchors));
    setSwaps(hydrateSwaps(revision.snapshot.swaps, EX));
    setCoachEdits(sanitizeCoachEdits(revision.snapshot.coachEdits));
    setPlan(buildPlan(safe));
    setWk(0);
    setDay(0);
    setPendingAdaptation(null);
    showToast('Версію програми відновлено');
  };
  const deleteSession = (id) => {
    if (!window.confirm('Видалити цей завершений запис? Дію неможливо скасувати без резервної копії.')) return;
    const removed = sessionHistory.find((session) => session.id === id);
    setSessionHistory((current) => current.filter((session) => session.id !== id));
    if (removed) {
      updateLog(`session:${removed.week - 1}:${removed.day - 1}`, 'done', false);
      setPendingAdaptation((current) => cancelPendingAdaptation(current, removed.id));
    }
    showToast('Помилковий запис видалено');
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
      if (field === 'done') entry.done = !!raw;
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
      const hasData = entry.done || entry.weight != null || entry.reps != null || entry.rir != null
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
  const shareProgram = async (include) => {
    try {
      const payload = makeSharePayload({ profile, anchors, swaps, coachEdits }, include);
      const url = location.href.split('#')[0] + SHARE_PREFIX + encodeSharePayload(payload);
      if (navigator.share) await navigator.share({ title: 'Моя програма тренувань', text: 'Відкрий програму тренувань', url });
      else await navigator.clipboard.writeText(url);
      setShareOpen(false);
      showToast(navigator.share ? 'Програму надіслано' : 'Посилання скопійовано');
    } catch (e) {
      if (e?.name !== 'AbortError') showToast('Не вдалося створити посилання', 'bad');
    }
  };
  const exportBackup = () => {
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(`gym-program-backup-${stamp}.json`, makeBackupPayload({ profile, anchors, swaps, coachEdits, journal, history: sessionHistory, revisions: programRevisions, clientName, clients, autoAdjust, pendingAdaptation, built: !!plan }));
      showToast('Резервну копію збережено');
    } catch (e) { showToast('Не вдалося створити резервну копію', 'bad'); }
  };
  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 15000000) throw new Error('Файл перевищує 15 МБ.');
      const raw = JSON.parse(await file.text());
      if (!isTrainingBackup(raw)) throw new Error('Потрібен файл тренувань. Для раціону скористайся кнопкою «Взяти дані з раціону».');
      applyPortableState(raw, true, true);
      showToast('Копію відновлено — заверши новий скринінг перед тренуванням');
    } catch (e) {
      showToast('Не вдалося прочитати резервну копію: ' + (e.message || String(e)), 'bad');
    } finally {
      event.target.value = '';
    }
  };

  const adaptation = useMemo(() => {
    if (!autoAdjust) return { level: 'normal', message: 'Автоматичну корекцію вимкнено.' };
    if (!pendingAdaptation) return { level: 'normal', message: 'Одноразову корекцію наступної сесії не заплановано.' };
    const target = pendingAdaptation.week == null
      ? 'Очікує першої фактично розпочатої незавершеної сесії'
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

  const [exporting, setExporting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadProgramXlsx({ view, profile, anchors });
    } catch (e) { showToast('Експорт не вдався: ' + e.message, 'bad'); }
    finally { setExporting(false); }
  };

  if (loadError) return (
    <div className="tk" data-theme={theme}><style>{CSS}</style><Header theme={theme} onToggle={onThemeToggle} />
      <div className="tk-main"><div className="tk-alert" role="alert">
        <b>Не вдалося прочитати збережену програму</b>
        Автозбереження призупинено, щоб захистити попередній запис.
        <button type="button" className="tk-mini" onClick={() => location.reload()}>Спробувати ще раз</button>
        <button type="button" className="tk-mini" onClick={async () => {
          if (!window.confirm('Видалити локальні дані конструктора й почати заново?')) return;
          try { await storage.delete(STATE_KEY); location.reload(); }
          catch { window.alert('Не вдалося видалити локальні дані. Перевір доступ браузера до сховища.'); }
        }}>Скинути локальні дані</button>
      </div></div>
    </div>
  );
  if (!plan || !view) {
    return (
      <div className="tk" data-theme={theme}><style>{CSS}</style>
        <Header theme={theme} onToggle={onThemeToggle} />
        <Toast toast={toast} />
        <div className="tk-main">
          {buildErr && (
            <div className="tk-alert">
              <b>Не вдалося скласти програму</b>
              {buildErr}. Найімовірніша причина — застарілий збережений профіль. Спробуй скинути дані й заповнити анкету заново.
              <div style={{ marginTop: 10 }}>
                <button className="tk-mini" style={{ paddingLeft: 0 }} onClick={reset}>Скинути збережені дані</button>
              </div>
            </div>
          )}
          {screeningRequired && (
            <div className="tk-alert">
              <b>Імпортований план ще не допущено до виконання</b>
              Дані програми завантажено, але відповіді іншої людини не замінюють твій скринінг. Заповни анкету нижче; план відкриється лише після проходження перевірки.
            </div>
          )}
          <section className="tk-card tk-entry">
            <div className="tk-eyebrow">Харчування і тренування</div>
            <h1>Для кого складаємо програму?</h1>
            <div className="tk-roles" role="group" aria-label="Режим роботи">
              <button aria-pressed={personal} onClick={() => setPersonal(true)}><b>Для себе</b><span>Мій план, техніка та журнал</span></button>
              <button aria-pressed={!personal} onClick={() => setPersonal(false)}><b>Для клієнта</b><span>Редактор плану та передача клієнту</span></button>
            </div>
            <p className="tk-hint">Анкета та журнал зберігаються автоматично в цьому браузері без шифрування. Зміна режиму не змінює людину.</p>
            {!screeningRequired && loaded && <NutritionImport onApply={(patch) => {
              set(patch);
              if (patch.age != null) setAgeConfirmed(true);
              setWizardVersion((current) => current + 1);
              showToast('Дані перенесено. Перевір стаж, розклад і пройди скринінг.');
            }} />}
          </section>
          <details className="tk-import tk-import-link">
            <summary><span aria-hidden="true">↺</span> Відновити дані з резервної копії</summary>
            <p className="tk-p">Обери збережену резервну копію, щоб відновити профілі та програми.</p>
            <button disabled={!loaded} className="tk-mini" style={{ paddingLeft: 0 }} onClick={() => importRef.current?.click()}>Імпортувати резервну копію</button>
            <input ref={importRef} className="tk-file" aria-label="Імпорт резервної копії" type="file" accept="application/json,.json" onChange={importBackup} />
          </details>
          <fieldset disabled={!loaded} style={{ display: 'contents' }}>
            <Wizard personal={personal} key={wizardVersion} p={profile} set={set} onBuild={build} ageConfirmed={ageConfirmed} confirmAge={() => setAgeConfirmed(true)} />
          </fieldset>
        </div>
      </div>
    );
  }

  const weeks = view.weeks;
  const week = weeks[Math.min(wk, weeks.length - 1)];
  const appliesHere = autoAdjust && pendingAdaptation?.week === wk && pendingAdaptation?.day === day;
  const sessionPlan = appliesHere ? { ...view, adaptation: pendingAdaptation.decision } : view;
  const marks = techMarks(view.days[day], week, sessionPlan);
  const warm = warmup(view, view.days[day]);
  const alerts = scheduleWarnings(view);
  const mins = sessionMinutes(view.days[day], week, sessionPlan, day);
  const dayLabelFor = (i) => (profile.weekdays.length === profile.days ? WEEKDAYS[profile.weekdays[i]] + ' · ' : (i + 1) + '. ');

  const copy = async () => {
    const out = programTextLines({ view, profile });
    try { await navigator.clipboard.writeText(out.join('\n')); showToast('План скопійовано'); }
    catch { showToast('Скопіювати не вдалося — спробуй резервну копію', 'bad'); }
  };
  const dayDone = view.days[day].items.reduce((total, item) => total + (journal[journalKey(wk, day, item.ex.id)]?.done ? 1 : 0), 0);
  const unavailable = new Set([...plan.days[day].items, ...view.days[day].items].map((item) => item.ex.id));
  const previous = new Map();
  if (showJournal) {
    for (const session of sessionHistory) {
      if (session.week === wk + 1 && session.day === day + 1) continue;
      for (const exercise of session.exercises) {
        const sets = exercise.sets.filter((s) => s.reps > 0);
        if (sets.length) previous.set(exercise.exerciseId, { sets, date: new Date(session.completedAt).toLocaleDateString('uk-UA') });
      }
    }
  }
  const sessionKey = `session:${wk}:${day}`;
  const sessionLog = journal[sessionKey] || {};
  const completeSession = () => {
    if (sessionLog.done) {
      showToast('Цю сесію вже збережено. Видали помилковий запис в історії, якщо потрібно записати її заново.', 'bad');
      return;
    }
    const exercises = sessionExercises({ items: view.days[day].items, journal, week: wk, day });
    const completedSets = completedSetCount(exercises);
    if (!completedSets) {
      showToast('Заповни фактичні повтори хоча б одного підходу перед завершенням сесії', 'bad');
      return;
    }
    const snapshot = sessionSnapshot({
      exercises, completedSets, week: wk, day, dayName: view.days[day].name, goal: profile.goal, sessionLog,
      plannedSets: view.days[day].items.reduce((sum, item, index) => sum + setsFor(item, week, sessionPlan, isHeavy(day, index, week, sessionPlan)), 0),
    });
    setSessionHistory((current) => sanitizeHistory([...current, snapshot]));
    setAnchors((current) => anchorsFromSession(current, exercises, !!(week.deload || appliesHere || profile.fatigue)));
    const decision = trainingAdaptation([...sessionHistory, snapshot]);
    if (autoAdjust && decision.level !== 'normal') {
      setPendingAdaptation({ week: null, day: null, sourceId: snapshot.id, decision });
    } else setPendingAdaptation(null);
    updateLog(sessionKey, 'done', true);
    showToast('Сесію додано до історії' + (decision.level !== 'normal' && autoAdjust ? '; корекція застосовується до наступної фактично розпочатої сесії' : ''));
  };

  return (
    <div className="tk tk-program-view" data-theme={theme}>
      <style>{CSS}</style>
      <Header theme={theme} onToggle={onThemeToggle} />
      <Toast toast={toast} />
      <div className="tk-main">
        <section className="tk-card tk-program-hero" aria-labelledby="program-title">
          <div className="tk-program-heading">
            <div>
              <div className="tk-eyebrow tk-eyebrow-accent">{personal ? 'Мій план' : 'Простір інструктора'}</div>
              <h2 className="tk-h tk-program-title" id="program-title">Тренувальна програма</h2>
              <p className="tk-p tk-program-lead">{GOAL_LABEL[profile.goal]} · {profile.days} дн/тиж · {profile.timeCap || 120} хв. Обери день, перевір техніку й запиши результат.</p>
            </div>
            <span className="tk-program-status"><i aria-hidden="true" /> {review.empty.length ? 'Неповна програма' : review.over.length ? 'Перевір тривалість' : (review.missing.length || !review.pull) ? 'Перевір навантаження' : 'Програма готова'}</span>
          </div>
          <div className="tk-chips">
            {clientName && <span className="tk-chip">Клієнт: {clientName}</span>}
            <span className="tk-chip">{profile.age} р.</span>
            {profile.sex !== 'x' && <span className="tk-chip">{SEX[profile.sex].label}</span>}
            <span className="tk-chip">{profile.mode === 'custom' ? 'Власна розкладка' : profile.programStyle === 'auto' ? 'Формат: авто' : PROGRAM_STYLE_LABEL[profile.programStyle]}</span>
            <span className="tk-chip">{LEVEL_LABEL[profile.level]}</span>
            <span className="tk-chip">{profile.days} дн/тиж</span>
            <span className="tk-chip">{PLACE_LABEL[profile.place]}</span>
            {profile.place === 'home' && profile.homeEquipment.map((item) => <span className="tk-chip" key={'equipment-' + item}>{HOME_EQUIPMENT_LABEL[item]}</span>)}
            <span className="tk-chip">{GOAL_LABEL[profile.goal]}</span>
            <span className="tk-chip">{(FOCUS[profile.focus] || CUSTOM_FOCUS).label}</span>
            <span className="tk-chip">{weeks.length} тижнів</span>
            {profile.priority.map((m) => <span className="tk-chip" key={m}>↑ {MUSCLE[m]}</span>)}
            {profile.avoid.map((key) => <span className="tk-chip" key={'avoid-' + key}>× {AVOID[key].label}</span>)}
          </div>
          <div className="tk-actions" aria-label="Дії з програмою">
            <button type="button" className="tk-action" onClick={() => setPersonal(!personal)}>{personal ? 'До редактора' : 'Перегляд для себе'}</button>
            <a className="tk-action tk-action-primary tk-action-session" href="#current-workout"><span aria-hidden="true">↓</span> До тренування</a>
            <button className="tk-action" title="Змінити параметри" onClick={() => setPlan(null)}><span aria-hidden="true">⚙</span> Налаштувати</button>
            <button className="tk-action" disabled={review.empty.length > 0} onClick={copy}><span aria-hidden="true">▣</span> Копіювати</button>
            <button className="tk-action" disabled={review.empty.length > 0} aria-expanded={shareOpen} onClick={() => setShareOpen(!shareOpen)}><LinkArrow /> Поділитися</button>
            <button className="tk-action" aria-label="Експорт у Excel" onClick={exportXlsx} disabled={exporting || review.empty.length > 0}><span aria-hidden="true">↓</span> {exporting ? 'Готую файл…' : 'Excel'}</button>
            <details className="tk-action-menu">
              <summary className="tk-action"><span aria-hidden="true">•••</span> Ще</summary>
              <div className="tk-action-menu-panel">
                <button type="button" onClick={variant}>Створити інший варіант</button>
                <button type="button" onClick={exportBackup}>Зберегти резервну копію</button>
                <button type="button" onClick={() => importRef.current?.click()}>Імпортувати дані</button>
                <button type="button" className="tk-danger" onClick={reset}>Скинути всі дані</button>
              </div>
            </details>
          </div>
          <input ref={importRef} className="tk-file" aria-label="Імпорт резервної копії" type="file" accept="application/json,.json" onChange={importBackup} />
          {shareOpen && review.empty.length === 0 && <SharePanel state={{ profile, anchors, coachEdits }} onShare={shareProgram} onClose={() => setShareOpen(false)} />}
          <p className="tk-hint">Посилання містить анкету, обмеження й правки тренера без шифрування. Робочі ваги та стать можна не передавати. Журнал залишається на пристрої.</p>
          <details className="tk-plan-adjustments"><summary>Відновлення та навантаження{profile.fatigue ? ' · запобіжник увімкнено' : ''}</summary>
          <label className="tk-check" style={{ marginTop: 12, marginBottom: 0 }}>
            <input type="checkbox" checked={profile.fatigue} onChange={(e) => setFatigue(e.target.checked)} />
            <span>Сон або енергія просіли другий тиждень поспіль — увімкнути запобіжник. Інтенсивні техніки знімаються, з ізоляції йде по одному підходу, база лишається недоторканою.</span>
          </label></details>
        </section>

        <PlanReview review={review} profile={profile} edit={() => { setPlan(null); window.scrollTo(0, 0); }} />
        {alerts.length > 0 && (
          <div className="tk-alert">
            <b>Відновлення між сесіями</b>
            {alerts.map((a, i) => <div key={i} style={{ marginBottom: i < alerts.length - 1 ? 6 : 0 }}>{a}</div>)}
          </div>
        )}

        {appliesHere && (
          <div className={'tk-alert tk-adaptation ' + pendingAdaptation.decision.level}><b>Одноразова корекція цієї сесії</b>
            Підходи ×{pendingAdaptation.decision.setFactor}; планова вага ×{pendingAdaptation.decision.loadFactor}. Решта плану й експорт не змінені.
          </div>
        )}

        <ExerciseLibrary profile={profile} />
        <div className="tk-card">
          <div className="tk-eyebrow">Тренувальний блок · висота стовпчика = обсяг тижня</div>
          <div className="tk-ramp">
            {weeks.map((w, i) => (
              <button key={i} className="tk-wk" aria-pressed={i === wk} onClick={() => setWk(i)} title={w.tag}>
                <span style={{ height: Math.round(Math.min(w.mult, 1.5) * 55) + '%', background: w.deload ? 'var(--dl)' : w.heavy ? 'var(--hot)' : 'var(--deep)', opacity: w.deload || w.heavy ? 1 : 0.35 + 0.45 * (w.mult - 0.5) }} />
                <b>{i + 1}{w.deload && <small>розвантаження</small>}</b>
              </button>
            ))}
          </div>
          <div className="tk-wkmeta">
            <span className="tk-rir">RIR {week.rb}<small>база</small></span>
            <span className="tk-rir">RIR {week.ri}<small>ізоляція</small></span>
            <span style={{ fontSize: 13, color: 'var(--steel)' }}>
              Тиждень {wk + 1} з {weeks.length} — {week.tag} · темп {week.tempo}
              {week.mult !== 1 && ' · обсяг ' + (week.mult < 1 ? '−' : '+') + Math.round(Math.abs(week.mult - 1) * 100) + ' %'}
            </span>
          </div>
          <p className="tk-p" style={{ marginBottom: 0 }}>{week.note}</p>
        </div>

        <div className="tk-card tk-card-dense tk-current-workout" id="current-workout">
          <div className="tk-days">
            {view.days.map((d, i) => (
              <button key={i} className="tk-day" aria-pressed={i === day} onClick={() => setDay(i)}>{dayLabelFor(i)}{d.name}</button>
            ))}
          </div>
          <div className="tk-meta">
            ~{mins} хв разом із розминкою (~{roundDisplay(warmupMinutes(view, view.days[day]))} хв) · {view.days[day].items.length} вправ
            {' · ' + (view.automaticTimeCap ? 'аварійна межа для старого профілю ' : 'обраний ліміт ') + view.effectiveTimeCap + ' хв'}
            {view.days[day].trimmed ? ' · обсяг скорочено за пріоритетами' : ''}
            {mins > view.effectiveTimeCap ? ' · після змін перевищено ліміт часу' : ''}
          </div>
          {view.effectiveTimeCap === 120 && mins > 100 && (
            <div className="tk-alert" style={{ marginTop: -4 }}>
              <b>Довга сесія</b>{mins} хв. Межа 120 хв є аварійним запобіжником, а не цільовою тривалістю. Для більшості клієнтів доцільніше обрати 60–90 хв і прийняти явно показаний недобір другорядного обсягу.
            </div>
          )}
          {view.days[day].timeCompromised && (
            <div className="tk-alert" style={{ marginTop: 10 }}>
              <b>Компроміс заради обраного часу</b>
              Щоб суворо вкластися у {view.effectiveTimeCap} хв, конструктор після ізоляції скоротив частину базового обсягу або покриття груп. Перевір червоний список недобраного тижневого обсягу нижче; за потреби обери довшу сесію або більше тренувальних днів.
            </div>
          )}
          {view.days[day].underfilled && (
            <div className="tk-alert" style={{ marginTop: 10 }}>
              <b>День не вдалося повністю наповнити</b>
              Доступна кількість вправ: {view.days[day].items.length}. Це наслідок вибраного інвентарю та обмежень. Для домашніх тяг обери доступну резинку, гантель або закріплену низьку перекладину. Можна також обрати менше тренувальних днів.
            </div>
          )}
          {!view.days[day].items.length && <p className="tk-alert">На цей день немає доступних вправ. Спробуй два або три заняття на все тіло, зберігши свої обмеження.</p>}
          {view.days[day].items.length > 0 && <>
          <div className="tk-warm">
            <strong style={{ fontSize: 13 }}>Розминка</strong>
            <ul>{warm.map((item) => <WarmupItem key={item.id} item={item} />)}</ul>
          </div>
          <div className="tk-journal-toggle">
            <div><strong>{personal ? 'Мій журнал' : 'Журнал клієнта · за бажанням'}</strong><p>Записи ваг, повторень і самопочуття. Для складання та експорту програми вони не потрібні.</p></div>
            <button type="button" className="tk-opt" aria-expanded={showJournal} onClick={() => setShowJournal((value) => !value)}>
              {showJournal ? 'Сховати журнал' : 'Відкрити журнал'}
            </button>
          </div>

          {showJournal && (
            <>
              <div className="tk-journal-progress">
                <span><b>{dayDone}/{view.days[day].items.length}</b> вправ виконано</span>
                <span>Журнал зберігається на пристрої</span>
              </div>
              <div className="tk-log tk-session-log">
                <label className="tk-logfield">Готовність до сесії 1–5
                  <input type="number" min="1" max="5" step="1" value={sessionLog.readiness ?? ''} onChange={(e) => updateLog(sessionKey, 'readiness', e.target.value)} />
                </label>
                <label className="tk-logfield">Session-RPE 0–10
                  <input type="number" min="0" max="10" step="1" value={sessionLog.sessionRpe ?? ''} onChange={(e) => updateLog(sessionKey, 'sessionRpe', e.target.value)} />
                </label>
                <label className="tk-logfield tk-note-field">Нотатка тренера / про сесію
                  <input type="text" maxLength="1000" value={sessionLog.note ?? ''} onChange={(e) => updateLog(sessionKey, 'note', e.target.value)} />
                </label>
              </div>
            </>
          )}
          {view.days[day].items.map((it, i) => {
            const key = journalKey(wk, day, it.ex.id);
            return (
              <ExRow key={day + ':' + it.ex.id} item={it} personal={personal}
                previous={previous.get(it.ex.id)} unavailable={unavailable} idx={i} week={week} plan={sessionPlan}
                heavy={isHeavy(day, i, week, view)} tech={marks.has(i)}
                anchors={anchors} onAnchor={updateAnchor} showJournal={showJournal}
                log={journal[key] || {}} onLog={(field, value) => updateLog(key, field, value)}
                onCoachEdit={(field, value) => updateCoachPrescription(day, it.ex.id, field, value)}
                onRemoveCustom={() => removeCustomExercise(it.ex.id)}
                onSwap={(ex) => setSwaps((s) => ({ ...s, [day + ':' + plan.days[day].items[i].ex.id]: ex }))} />
            );
          })}
          {showJournal && <button className="tk-cta" style={{ marginTop: 14 }} onClick={completeSession} disabled={!!sessionLog.done}>
            {sessionLog.done ? 'Сесію вже збережено' : 'Завершити та зберегти сесію'}
          </button>}
          </>}
        </div>

        {week.test && !appliesHere && !profile.fatigue && (
          <div className="tk-card">
            <div className="tk-eyebrow">Протокол тесту</div>
            <p className="tk-p" style={{ marginBottom: 10 }}>Контрольний підхід за бажанням замінює один робочий підхід у знайомій базовій вправі.</p>
            <div className="tk-rule"><b>Підготовка</b>Почни з легкої ваги й поступово перейди до робочої. Заверши підхід із запланованим запасом.</div>
            <div className="tk-rule"><b>Критерій успіху</b>Порівнюй той самий рух за однакової амплітуди, техніки й запасу повторів. Прогресом може бути додатковий повтор із тією самою вагою або більша вага за тих самих повторів. Оцінюй тенденцію за кількома сесіями.</div>
            <div className="tk-rule"><b>Чого не робити</b>Не перевіряй максимум за наявності болю або втоми. Для порівняння достатньо звичайного робочого підходу.</div>
          </div>
        )}

        <VolumePanel plan={view} week={week} />

        {profile.goal === 'health' && (
          <HealthPlanPanel showJournal={showJournal} profile={profile} weekIndex={wk} log={journal[healthWeekKey(wk)] || {}} onChange={(field, value) => updateLog(healthWeekKey(wk), field, value)} />
        )}

        <ReadingGuide />

        {!personal && <CoachWorkspacePanel days={view.days} clientName={clientName} onClientName={setClientName}
          revisions={programRevisions} onSaveRevision={saveRevision} onRestoreRevision={restoreRevision} currentSnapshot={currentSnapshot}
          autoAdjust={autoAdjust} onAutoAdjust={(value) => { setAutoAdjust(value); if (!value) setPendingAdaptation(null); }}
          adaptation={adaptation} onAddCustom={addCustomExercise} clients={clients}
          onSaveClient={saveClientProfile} onLoadClient={loadClientProfile} onDeleteClient={deleteClientProfile} />}

        {showJournal && (
          <ProgressDashboard history={sessionHistory} onDelete={deleteSession}
            plannedSets={view.days[day].items.reduce((sum, item, index) => sum + setsFor(item, week, sessionPlan, isHeavy(day, index, week, sessionPlan)), 0)} plannedSessionsPerWeek={profile.days} />
        )}

        <div className="tk-card tk-card-dense">
          <div className="tk-eyebrow">Правила блоку</div>
          <div className="tk-rule"><b>RIR як практичний орієнтир</b>Базові рухи — {week.rb}, ізоляція — {week.ri}. Це шаблон керування втомою, а не доведена єдина оптимальна дистанція до відмови; техніка й відновлення мають вищий пріоритет.</div>
          <div className="tk-rule"><b>Одна змінна за раз</b>Шаблон змінює обсяг або близькість до відмови окремо, щоб легше оцінювати реакцію. Це практичне правило контролю, а не обов’язкова умова прогресу.</div>
          <div className="tk-rule"><b>Ціль — {GOAL_LABEL[profile.goal]}</b>{GOAL_GUIDANCE[profile.goal]}</div>
          <div className="tk-rule"><b>Темп</b>Опускання, пауза й підйом у секундах. X означає намір підняти вагу швидко без ривка. Головне - зберігати контроль руху.</div>
          <div className="tk-rule"><b>Правило застою</b>Якщо повтори й вага не зростають, порівняй запас, амплітуду, паузи та відновлення. За стійкої втоми тимчасово зменш обсяг чи опір.</div>
          <div className="tk-rule"><b>Реалістичний темп прогресу</b>{PROGRESSION[profile.level]}</div>
          <div className="tk-rule"><b>Акцент програми — {(FOCUS[profile.focus] || CUSTOM_FOCUS).label}</b>{(FOCUS[profile.focus] || CUSTOM_FOCUS).note}</div>
          {profile.avoid.length > 0 && <div className="tk-rule"><b>Особисті виключення</b>Не потрапляють у програму та заміни: {profile.avoid.map((key) => AVOID[key].label.toLowerCase()).join(', ')}.</div>}
          {!view.flags.teen && week.tech && !week.deload && <div className="tk-rule"><b>Ліміт інтенсивних технік</b>Дроп-сети й часткові повтори в розтягнутій позиції — максимум 2 підходи на всю сесію, лише в ізоляції, ніколи в базових рухах. На делоад-тижнях прибрати повністю. Ці прийоми необов’язкові.</div>}
          {(view.flags.teen || profile.balance !== 'steady') && <div className="tk-rule"><b>Індивідуальний вибір вправ</b>{ageNote(profile)}</div>}
        </div>

        <p className="tk-foot">Межі продукту: 14–70 років; автоматичні плани не призначені для вагітності чи післяпологового періоду, реабілітації, остеопорозу або відомих серцево-судинних, метаболічних чи ниркових станів, зокрема контрольованої гіпертензії. Це навчальний локальний прототип, не медична порада і не зашифрована комерційна CRM. Різкий біль, оніміння, біль у грудях, непритомність чи незвична задишка — привід зупинити тренування й звернутися по медичну допомогу.</p>
      </div>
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
      <TrainingConstructorInner theme={theme} onThemeToggle={toggleTheme} />
    </ErrorBoundary>
  );
}

// HelpLabel і HomeEquipmentPanel тепер в анкеті; реекспорт зберігає наявні імпорти.
export { HelpLabel, HomeEquipmentPanel } from './components/Questionnaire.jsx';
export { ReadingGuide };
