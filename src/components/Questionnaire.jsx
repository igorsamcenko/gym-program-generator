// Анкета: вік, розклад, місце, ціль, виключення й скринінг перед генерацією.
import { useState, useEffect, useMemo, useRef } from 'react';
import HomeFeasibility from './HomeFeasibility.jsx';
import { ExerciseLibrary } from './Technique.jsx';
import { homeFeasibility } from '../homeFeasibility.js';
import { MUSCLE, HOME_EQUIPMENT_LABEL, WEEKDAYS, PROGRAM_STYLE_LABEL, programStyleNote } from '../data/labels.js';
import {
  SEX, BALANCE, FOCUS, CUSTOM_FOCUS, AVOID, GROUP_CAP, GOAL_GUIDANCE, PROGRESSION, ageFlags, dayLabel, focusForPriority,
} from '../engine.js';

export function ageNote(p) {
  const f = ageFlags(p.age);
  if (f.teen) return 'До 18 років почни з 2–3 силових тренувань на тиждень під наглядом, але не два дні поспіль. Завжди залишай щонайменше два повтори в запасі. Якщо хочеш тренуватися частіше, узгодь із тренером усе навантаження разом зі спортом і фізкультурою.';
  if (f.senior) return 'Від 65 років програма залишає щонайменше два повтори в запасі, у базових вправах дає 8–12 повторів і не додає дроп-сетів та важких підходів.' + (p.balance !== 'steady' ? ' Перевагу мають вправи з опорою, бо в анкеті вказано, що рівновагу тримати непросто.' : '');
  if (p.balance !== 'steady') return 'Перевагу мають вправи з опорою, бо в анкеті вказано, що рівновагу тримати непросто. Вік на це не впливає.';
  return 'Вправи для дорослих підбираємо за стажем, ціллю, рівновагою та чутливими зонами.';
}

function OptRow({ options, value, onChange, multi, ariaLabel }) {
  const active = (k) => (multi ? value.includes(k) : value === k);
  const toggle = (k) => { if (!multi) return onChange(k); onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]); };
  return (
    <div className="tk-opts" {...(ariaLabel ? { role: 'group', 'aria-label': ariaLabel } : {})}>
      {options.map(([k, label]) => (
        <button key={k} type="button" className="tk-opt" aria-pressed={active(k)} onClick={() => toggle(k)}>{label}</button>
      ))}
    </div>
  );
}

export function HelpLabel({ label, note, children }) {
  return (
    <details className="tk-help" name="tk-context-help">
      <summary aria-label={'Пояснення: ' + label + (note ? ' - ' + note : '')}>
        <span className="tk-help-label">{label}</span>
        {note && <span className="tk-help-note"> - {note}</span>}
        <span className="tk-help-icon" aria-hidden="true" />
      </summary>
      <div className="tk-help-body">{children}</div>
    </details>
  );
}

export function HomeEquipmentPanel({ value = [], onChange = () => {} }) {
  const options = [
    ['dumbbell', 'Гантелі', 'звичайні або регульовані'],
    ['band', 'Резинки', 'довгі петлі чи еспандери'],
    ['pullupbar', 'Турнік', 'надійно закріплений'],
    ['step', HOME_EQUIPMENT_LABEL.step, 'неслизький степ або ящик, щоб на нього ставати'],
    ['nordicSupport', HOME_EQUIPMENT_LABEL.nordicSupport, 'тримає ноги під час нордичних згинань'],
    ['lowbar', 'Низька перекладина або кільця', 'надійно закріплені, для горизонтальних тяг'],
    ['bench', 'Горизонтальна лава', 'стійка опора для жимів і тяг'],
    ['inclineBench', 'Регульована лава', 'підійде й для вправ на горизонтальній лаві'],
    ['anchor', 'Кріплення для резинки', 'надійно тримає її на потрібній висоті'],
  ];
  const toggle = (key) => onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
  return (
    <div className="tk-home">
      <strong className="tk-home-title">Що є вдома</strong>
      <p className="tk-home-intro">Познач усе, що маєш.</p>
      <div className="tk-home-grid">
        {options.map(([key, label, note]) => {
          const selected = value.includes(key);
          return (
            <button key={key} type="button" className="tk-home-item" aria-pressed={selected} onClick={() => toggle(key)}>
              <span className="tk-home-check" aria-hidden="true">{selected ? '✓' : ''}</span>
              <span className="tk-home-copy"><b>{label}</b><small>{note}</small></span>
            </button>
          );
        })}
      </div>
      <p className="tk-home-bodyweight"><b>Вага тіла</b> доступна завжди, її не потрібно позначати.</p>
      <div className="tk-home-kit">
        <h4>Що стане у пригоді вдома</h4>
        <div className="tk-home-kit-grid">
          <div>
            <h5>Варто придбати</h5>
            <ul>
              <li>регульовані гантелі — найзручніше для поступового збільшення ваги;</li>
              <li>довгі резинки різного опору та дверне кріплення для них;</li>
              <li>неслизький килимок і стійку лаву або степ;</li>
              <li>турнік — лише з кріпленням, розрахованим на твою вагу.</li>
            </ul>
          </div>
          <div>
            <h5>Можна знайти вдома</h5>
            <ul>
              <li>рюкзак із книжками або пляшками, щоб поступово додавати вагу;</li>
              <li>рушники на гладкій підлозі замість слайдерів;</li>
              <li>низьку стійку сходинку, щоб на неї підійматися;</li>
              <li>важкий стійкий стілець — тільки як опору для рівноваги.</li>
            </ul>
          </div>
        </div>
        <p className="tk-home-safe">Не використовуй стільці на колесах, скляні меблі, хиткі опори або резинки без надійного кріплення. Перед кожним підходом перевіряй стійкість.</p>
      </div>
    </div>
  );
}

function ExclusionMenu({ value, onChange, floorWarning }) {
  const toggle = (key) => onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
  return (
    <details className="tk-exclude" open={value.length > 0 ? true : undefined}>
      <summary>
        <span className="tk-exclude-heading">
          <strong>Виключити з програми</strong>
          <small>Необов’язково — відкрий, якщо певні рухи тобі не підходять</small>
        </span>
        <span className="tk-exclude-state">{value.length ? `Обрано: ${value.length}` : 'Без виключень'}</span>
      </summary>
      <div className="tk-exclude-body">
        <p className="tk-exclude-intro">Позначених вправ не буде ні в програмі, ні серед замін.</p>
        <div className="tk-exclude-grid">
          {Object.entries(AVOID).map(([key, option]) => {
            const selected = value.includes(key);
            return (
              <button key={key} type="button" className="tk-exclude-item" aria-pressed={selected} onClick={() => toggle(key)}>
                <span className="tk-exclude-box" aria-hidden="true">{selected ? '✓' : ''}</span>
                <span className="tk-exclude-copy"><b>{option.label}</b><small>{option.note}</small></span>
              </button>
            );
          })}
        </div>
        {floorWarning && <p className="tk-exclude-warning">Якщо тренуєшся лише з вагою тіла, вибір вправ помітно зменшиться.</p>}
      </div>
    </details>
  );
}

// Рідкісні налаштування згорнуті, але змінені одразу видно в рядку й відкрито.
function Rare({ title, note, open, children }) {
  const [initial] = useState(open);
  return <details className="tw-fold" open={initial || undefined}><summary>{title}<small>{note}</small></summary><div>{children}</div></details>;
}

function FreqCheck({ p }) {
  const f = {};
  (p.customDays || []).slice(0, p.days).forEach((d) => (d.groups || []).forEach((g) => { f[g] = (f[g] || 0) + 1; }));
  const missing = Object.keys(MUSCLE).filter((k) => !f[k]);
  const once = Object.keys(f).filter((k) => f[k] === 1);
  const empty = Array.from({ length: p.days }).some((_, i) => !(p.customDays[i] && p.customDays[i].groups.length));
  const thin = Array.from({ length: p.days }).map((_, i) => {
    const g = (p.customDays[i] && p.customDays[i].groups) || [];
    return { i, n: g.reduce((a, x) => a + GROUP_CAP[x], 0) };
  }).filter((x) => x.n > 0 && x.n <= 3);
  return (
    <div className="tk-warm" style={{ marginBottom: 0 }}>
      <strong style={{ fontSize: 13 }}>Перевірка розкладки</strong>
      <ul>
        {empty && <li style={{ color: 'var(--hot)' }}>Є день, для якого не обрано жодної групи. Заповни його.</li>}
        {once.length > 0 && <li>Раз на тиждень: {once.map((k) => MUSCLE[k]).join(', ')}. Цього може вистачити, якщо за тиждень досить підходів і всі вони якісні. Другий день часто лише допомагає зручніше розподілити роботу.</li>}
        {missing.length > 0 && <li>Зовсім не працюють: {missing.map((k) => MUSCLE[k]).join(', ')}.</li>}
        {thin.length > 0 && <li>Короткі дні: {thin.map((x) => 'День ' + (x.i + 1)).join(', ')}, не більше {thin[0].n} {thin[0].n === 1 ? 'вправи' : 'вправ'}. Додаткові вправи на малу групу за одне тренування майже нічого не дають, тож додай сусідню групу або залиш як є.</li>}
        {!empty && !once.length && !missing.length && <li>Кожна група працює щонайменше двічі на тиждень. Розкладка збалансована.</li>}
      </ul>
    </div>
  );
}



export default function Wizard({ p, set, onBuild, previewBuild, personal, ageConfirmed, confirmAge, clientName = '', onClientName = () => {}, onAnswering }) {
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(0);
  const title = useRef(null);
  const goStep = (next) => {
    setStep(next);
    setSeen((current) => Math.max(current, next));
    requestAnimationFrame(() => { title.current?.scrollIntoView({ block: 'start' }); title.current?.focus({ preventScroll: true }); });
  };
  const [screen, setScreen] = useState({ activity: '', symptoms: '', condition: '', intensity: '', supervision: false });
  const answering = Object.values(screen).some(Boolean);
  useEffect(() => { onAnswering?.(answering); }, [answering, onAnswering]);
  // Нова анкета не підставляє вік: від нього залежать правила для підлітків, тож його вводять явно.
  const [ageDraft, setAgeDraft] = useState(ageConfirmed ? String(p.age) : '');
  // eslint-disable-next-line react-hooks/set-state-in-effect -- імпорт профілю синхронізує зовнішнє значення
  useEffect(() => { if (ageConfirmed) setAgeDraft(String(p.age)); }, [p.age, ageConfirmed]);
  const draftAge = ageDraft.trim() === '' ? NaN : Number(ageDraft);
  const ageInRange = Number.isInteger(draftAge) && draftAge >= 14 && draftAge <= 70;
  const changeAge = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2), age = Number(digits);
    setAgeDraft(digits);
    if (digits.length < 2 || age < 14 || age > 70) return;
    if (age !== p.age) set({ age });
    if (!ageConfirmed) confirmAge();
  };
  const validAge = ageInRange && draftAge === p.age && ageConfirmed;
  const setDay = (i, groups) => {
    const cd = Array.from({ length: Math.max(p.days, i + 1) }).map((_, k) => p.customDays[k] || { groups: [] });
    cd[i] = { groups };
    set({ customDays: cd });
  };
  const setDays = (n) => {
    // При зменшенні днів старі weekdays/customDays можуть лишити «мертві» записи
    // за межами нової кількості — обрізаємо; при збільшенні добудовуємо порожніми.
    const weekdays = p.weekdays.slice(0, n);
    const customDays = Array.from({ length: n }).map((_, i) => p.customDays[i] || { groups: [] });
    const programStyle = (p.programStyle === 'fullbody' && n > 4) || (p.programStyle === 'split' && n < 3) ? 'auto' : p.programStyle;
    set({ days: n, weekdays, customDays, programStyle });
  };
  const toggleDay = (i) => {
    let w = p.weekdays.includes(i) ? p.weekdays.filter((x) => x !== i) : [...p.weekdays, i];
    w.sort((a, b) => a - b);
    if (w.length > p.days) w = w.slice(w.length - p.days);
    set({ weekdays: w });
  };
  const steps = [personal ? 'Про тебе' : 'Про клієнта', 'Розклад', 'Ціль', 'Готовність'];
  const changeSex = (sex) => set({ sex });
  const changeFocus = (focus) => set({ focus, priority: FOCUS[focus].priority.slice() });
  const changePriority = (priority) => {
    const limited = priority.slice(-2);
    set({ priority: limited, focus: focusForPriority(limited) });
  };
  const focusInfo = FOCUS[p.focus] || CUSTOM_FOCUS;
  const customReady = p.mode !== 'custom' || Array.from({ length: p.days }).every((_, i) => p.customDays[i] && p.customDays[i].groups.length);
  const screenComplete = screen.activity && screen.symptoms && screen.condition && screen.intensity;
  const medicalBlock = screen.symptoms === 'yes' || screen.condition === 'yes' || screen.condition === 'unsure';
  const teenReady = p.age >= 18 || screen.supervision;
  const timeCapReady = [45, 60, 75, 90, 120].includes(p.timeCap);
  const ready = validAge && customReady && screenComplete && !medicalBlock && teenReady && timeCapReady;
  // Причина, з якої крок ще не завершено. Остання перевірка перед складанням охоплює всі кроки.
  const ageReason = ageDraft.trim() ? 'Перевір вік' : 'Вкажи вік';
  const blockers = [
    validAge ? '' : ageReason,
    !customReady ? 'Заповни всі дні розкладки' : !timeCapReady ? 'Обери тривалість тренування' : '',
    '',
    !screenComplete ? 'Заповни опитування про здоров’я' : medicalBlock ? 'Спершу порадься з лікарем' : !teenReady ? 'Підтвердь нагляд' : '',
  ];
  const reason = blockers.find(Boolean) || '';
  const check = step === 3 && ready ? previewBuild?.() : null;
  const feasibility = useMemo(() => (p.place === 'home' ? homeFeasibility(p) : null), [p]);
  return (
    <div className="tk-card tk-card-dense tw-wizard">
      <div className="tk-eyebrow">{personal ? 'Мої параметри' : 'Параметри клієнта'} · крок {step + 1} з 4</div>
      <ol className="tw-steps-nav">{steps.map((name, index) => <li key={name}>
        <button type="button" aria-current={index === step ? 'step' : undefined} className={index > seen || blockers[index] ? '' : 'is-done'}
          disabled={index > step && blockers.slice(0, index).some(Boolean)} onClick={() => goStep(index)}>{name}</button></li>)}</ol>
      <h2 className="tk-h" ref={title} tabIndex={-1}>{steps[step]}</h2>

      <div hidden={step !== 0}>
      {!personal && <div className="tk-field">
        <label className="tk-lbl" htmlFor="tk-client-name">Ім’я або код клієнта</label>
        <input id="tk-client-name" className="tw-input" type="text" maxLength="120" autoComplete="off" value={clientName} onChange={(e) => onClientName(e.target.value)} placeholder="Наприклад: Клієнт А" />
        <div className="tk-hint">Замість імені можна вписати код. У посилання на програму ім’я не потрапляє.</div>
      </div>}
      <div className="tk-field">
        <label className="tk-lbl" htmlFor="tk-age">Вік</label>
        <input id="tk-age" className="tk-num" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2}
          value={ageDraft} aria-invalid={!validAge} onChange={(e) => changeAge(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setAgeDraft(ageConfirmed ? String(p.age) : '');
          }} />
        {!validAge && <div className="tk-hint" role="status">Вкажи вік від 14 до 70 років.</div>}
        {validAge && <div className="tk-hint">{ageNote(p)}</div>}
      </div>

      <div className="tk-field">
        <HelpLabel label="Баланс і контроль руху">Оціни не силу, а те, чи вдається тримати положення, не хитаючись, не збиваючись із руху й не хапаючись за опору. Якщо це важко, програма замінить нестійкі вправи на варіанти з опорою.</HelpLabel>
        <OptRow options={Object.entries(BALANCE).map(([k, v]) => [k, v.label])} value={p.balance} onChange={(v) => set({ balance: v })} />
        <div className="tk-hint">{BALANCE[p.balance].note}</div>
      </div>

      <div className="tk-field">
        <HelpLabel label="Стаж силових тренувань">Рахуй лише час регулярних тренувань, а не роки від першого походу в зал. Після довгої перерви краще на якийсь час обрати нижчий рівень: від нього залежать складність вправ, кількість підходів і тривалість програми.</HelpLabel>
        <OptRow options={[['beg', 'До 6 місяців'], ['int', '6–24 місяці'], ['adv', 'Понад 2 роки']]} value={p.level} onChange={(v) => set({ level: v })} />
        <details className="tw-optional">
          <summary>Як змінюватиметься навантаження за {{ beg: 5, int: 7, adv: 11 }[p.level]} тижнів?</summary>
          <p className="tk-hint">{PROGRESSION[p.level]}</p>
        </details>
      </div>
      <details className="tk-field tw-optional">
        <summary>Стать · необов’язково</summary>
        <OptRow options={Object.entries(SEX).map(([k, v]) => [k, v.label])} value={p.sex} onChange={changeSex} />
        <div className="tk-hint">{SEX[p.sex].note}</div>
      </details>
      </div>

      <div hidden={step !== 1}>
      <div className="tk-field">
        <span className="tk-lbl">Днів на тиждень</span>
        <OptRow options={[['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']]} value={String(p.days)} onChange={(v) => setDays(Number(v))} />
        <div className="tk-hint">Обери стільки днів, скільки справді зможеш тренуватися щотижня.</div>
      </div>

      <div className="tk-field">
        <HelpLabel label="Формат тренувань">Фулбоді: на кожному тренуванні працюють основні групи м’язів усього тіла. Спліт: різні групи працюють у різні дні. Якщо обрати автоматичний варіант, формат залежатиме від кількості тренувань. Групи на кожен день можна обрати й самостійно, нижче в «Розкладці днів».</HelpLabel>
        <OptRow ariaLabel="Формат тренувань" options={[
          ['auto', PROGRAM_STYLE_LABEL.auto],
          ...(p.days <= 4 ? [['fullbody', PROGRAM_STYLE_LABEL.fullbody]] : []),
          ...(p.days >= 3 ? [['split', PROGRAM_STYLE_LABEL.split]] : []),
        ]} value={p.mode === 'custom' ? '' : p.programStyle} onChange={(programStyle) => set({ mode: 'auto', programStyle })} />
        <div className="tk-hint">{p.mode === 'custom'
          ? 'Зараз групи по днях налаштовано вручну. Обери формат, щоб повернутися до готової програми; твоя розкладка збережеться.'
          : programStyleNote(p.programStyle, p.days)}</div>
      </div>

      <div className="tk-field">
        <span className="tk-lbl">Дні тижня <span style={{ fontWeight: 400, color: 'var(--steel)' }}>— обери рівно {p.days}</span></span>
        <div className="tk-wdays">
          {WEEKDAYS.map((w, i) => (
            <button key={i} type="button" className="tk-wd" aria-pressed={p.weekdays.includes(i)} onClick={() => toggleDay(i)}>{w}</button>
          ))}
        </div>
        <div className="tk-hint">
          {p.weekdays.length === p.days
            ? 'Програма перевірить, чи досить часу на відновлення між тренуваннями на ті самі м’язи.'
            : 'Якщо обрати не всі дні, програма запропонує типовий розклад.'}
        </div>
      </div>

      <div className="tk-field">
        <HelpLabel label="Тривалість одного тренування" note="обов’язково">Сюди входять розминка, робочі підходи й відпочинок. Якщо часу бракує, програма спершу скорочує допоміжні вправи, а основні береже.</HelpLabel>
        <OptRow ariaLabel="Тривалість тренування" options={[['45', '45 хв'], ['60', '60 хв'], ['75', '75 хв'], ['90', '90 хв'], ['120', '120 хв · максимум']]}
          value={p.timeCap == null ? '' : String(p.timeCap)} onChange={(v) => set({ timeCap: Number(v) })} />
        <div className="tk-hint">Більшості людей вистачає 60–90 хв. 120 хв — це крайня межа, а не рекомендація. Якщо часу мало, програма спершу прибирає ізоляційні підходи й другорядні вправи, а базові скорочує останніми.</div>
      </div>

      <div className="tk-field">
        <span className="tk-lbl">Місце тренувань</span>
        <OptRow options={[['gym', 'Зал'], ['home', 'Вдома']]} value={p.place}
          onChange={(place) => set({ place, bar: place === 'gym' || p.homeEquipment.includes('pullupbar') })} />
        {p.place === 'home' && <HomeEquipmentPanel value={p.homeEquipment} onChange={(homeEquipment) => set({ homeEquipment, bar: homeEquipment.includes('pullupbar') })} />}
      </div>

      <Rare title="Розкладка днів" note={p.mode === 'custom' ? 'дні вручну' : 'готова програма'} open={p.mode === 'custom'}>
      <div className="tk-field">
        <HelpLabel label="Як скласти програму">Готова програма сама розподілить групи по днях. Якщо налаштовуєш дні вручну, ти обираєш групи на кожен день, а застосунок підбирає вправи, їхній порядок і кількість підходів.</HelpLabel>
        <OptRow options={[['auto', 'Готова програма'], ['custom', 'Налаштувати дні вручну']]} value={p.mode} onChange={(v) => set({ mode: v })} />
        <div className="tk-hint">{p.mode === 'auto' ? 'Застосунок сам розподілить вправи й підходи за обраним форматом.' : 'Обери групи для кожного дня. Більші групи м’язів отримають більше вправ. Самі вправи та їхній порядок програма підбере так само, як у готовому варіанті.'}</div>
      </div>

      {p.mode === 'custom' && (
        <div className="tk-field">
          {Array.from({ length: p.days }).map((_, i) => (
            <div key={i} style={{ marginBottom: 14 }}>
              <span className="tk-lbl">День {i + 1} <span style={{ fontWeight: 400, color: 'var(--steel)' }}>{(p.customDays[i] && p.customDays[i].groups.length) ? '— ' + dayLabel(p.customDays[i].groups) : '— групи не обрано'}</span></span>
              <OptRow multi options={Object.entries(MUSCLE)} value={(p.customDays[i] && p.customDays[i].groups) || []}
                onChange={(v) => setDay(i, v)} />
            </div>
          ))}
          <FreqCheck p={p} />
        </div>
      )}
      </Rare>
      </div>

      <div hidden={step !== 2}>
      <div className="tk-field">
        <HelpLabel label="Головна ціль">Для росту м’язів програма поступово додає підходи. Для сили підходи важчі, а відпочинок довший. Для здоров’я навантаження помірне. Для зниження ваги паузи коротші, але вага все одно залежить насамперед від харчування.</HelpLabel>
        <OptRow options={[['hyper', 'Збільшення м’язової маси'], ['strength', 'Сила'], ['fatloss', 'Зниження ваги'], ['health', 'Здоров’я']]} value={p.goal} onChange={(v) => set({ goal: v })} />
        <div className="tk-hint">{GOAL_GUIDANCE[p.goal]}</div>
      </div>

      <div className="tk-field">
        <HelpLabel label="Чутливі зони">Вправ, які можуть потурбувати позначену зону, не буде ні в програмі, ні серед замін. Це запобіжник, а не діагноз. Якщо біль гострий або посилюється, зупинись і звернися до фахівця.</HelpLabel>
        <OptRow multi options={[['knee', 'Коліна'], ['lowback', 'Поперек'], ['shoulder', 'Плечі']]} value={p.limits} onChange={(v) => set({ limits: v })} />
      </div>

      <Rare title="Акцент, пріоритети й виключення" note={[focusInfo.label, p.avoid.length ? 'виключень: ' + p.avoid.length : ''].filter(Boolean).join(', ')} open={p.priority.length > 0 || p.avoid.length > 0}>
      <div className="tk-field">
        <HelpLabel label="Акцент програми">Від акценту залежить, які групи працюватимуть частіше і які з рівноцінних вправ програма обере першими. Решта тіла теж тренуватиметься.</HelpLabel>
        <OptRow options={Object.entries(FOCUS).map(([k, v]) => [k, v.label])} value={p.focus} onChange={changeFocus} />
        <div className="tk-hint">{focusInfo.note} Акцент можна обрати будь-який, незалежно від статі.</div>
      </div>

      <div className="tk-field">
        <HelpLabel label="Пріоритетні групи" note="не більше двох">Обрані групи отримають більше підходів, а вправи на них стоятимуть ближче до початку тренування. Якщо пріоритетів більше двох, акцент губиться, а тренування надто затягується.</HelpLabel>
        <OptRow multi options={Object.entries(MUSCLE)} value={p.priority} onChange={changePriority} />
        <div className="tk-hint">Починай з основних вправ. Скільки підходів отримають пріоритетні групи, залежить від обладнання й часу.</div>
      </div>

      <div className="tk-field">
        <ExclusionMenu value={p.avoid} onChange={(avoid) => set({ avoid })}
          floorWarning={p.place === 'home' && p.homeEquipment.length === 0 && p.avoid.includes('floor')} />
      </div>
      </Rare>
      <ExerciseLibrary profile={p} />
      </div>

      <div hidden={step !== 3}>
      <div className="tk-field">
        <HelpLabel label="Коротке опитування про здоров’я">Відповіді не зберігаються й не потрапляють у посилання. Це не діагностика, а запобіжник: так застосунок перевіряє, чи можна складати програму автоматично.</HelpLabel>
        <div className="tk-hint">Автоматична програма не підходить під час вагітності й після пологів, для реабілітації, у разі остеопорозу та відомих захворювань, навіть якщо це гіпертонія під контролем. Тут потрібен індивідуальний підхід.</div>
        <span className="tk-lbl" style={{ marginTop: 14 }}>Чи були в тебе регулярні тренування останніми місяцями?</span>
        <OptRow ariaLabel="Регулярна активність" options={[['yes', 'Так'], ['no', 'Ні']]} value={screen.activity} onChange={(activity) => setScreen((s) => ({ ...s, activity }))} />
        <span className="tk-lbl" style={{ marginTop: 10 }}>Чи бувають у тебе біль у грудях, запаморочення, непритомність або незвична задишка?</span>
        <OptRow ariaLabel="Симптоми" options={[['no', 'Ні'], ['yes', 'Так']]} value={screen.symptoms} onChange={(symptoms) => setScreen((s) => ({ ...s, symptoms }))} />
        <span className="tk-lbl" style={{ marginTop: 10 }}>Чи є в тебе відоме захворювання серця й судин, нирок або обміну речовин?</span>
        <OptRow ariaLabel="Відомі захворювання" options={[['no', 'Ні'], ['yes', 'Так'], ['unsure', 'Не знаю']]} value={screen.condition} onChange={(condition) => setScreen((s) => ({ ...s, condition }))} />
        <span className="tk-lbl" style={{ marginTop: 10 }}>Наскільки інтенсивно плануєш тренуватися?</span>
        <OptRow ariaLabel="Запланована інтенсивність" options={[['moderate', 'Помірна'], ['vigorous', 'Висока']]} value={screen.intensity} onChange={(intensity) => setScreen((s) => ({ ...s, intensity }))} />
        {!screenComplete && !medicalBlock && <div className="tk-screen-state tk-screen-pending">Дай відповідь на всі чотири запитання, і тут з’явиться результат перевірки.</div>}
        {screenComplete && !medicalBlock && <div className="tk-screen-state tk-screen-ok"><span aria-hidden="true">✓</span> Перевірку завершено, можна складати програму.</div>}
        {medicalBlock && <div className="tk-alert" style={{ marginTop: 10 }}><b>Потрібна консультація лікаря</b>Якщо є симптоми, відоме захворювання або ти не знаєш точної відповіді, програма автоматично не складається. Порадься з лікарем, чи можна починати тренування і з якою інтенсивністю.</div>}
        {screen.activity === 'no' && screen.intensity === 'vigorous' && !medicalBlock && <div className="tk-hint">Після перерви почни з помірної інтенсивності й нарощуй її поступово.</div>}
      </div>
      {ageConfirmed && p.age < 18 && (
        <label className="tk-check">
          <input type="checkbox" checked={screen.supervision} onChange={(e) => setScreen((s) => ({ ...s, supervision: e.target.checked }))} />
          <span>Тренування проходитимуть під наглядом відповідального дорослого або кваліфікованого тренера, з належним навчанням техніки.</span>
        </label>
      )}
      </div>
      {step > 0 && !medicalBlock && (!check || check.reason) && <HomeFeasibility result={feasibility} apply={set} />}
      {check && (!feasibility || !check.reason) && <div role="status" className={check.empty ? 'tk-alert' : check.reason ? 'tw-warning' : 'tw-tip'}>
        <b>{check.reason ? check.title : check.thin ? 'Усі дні заповнені, але деяким м’язам дістанеться мало роботи.' : 'Усі дні заповнені, основні групи м’язів залучені.'}</b>
        {check.reason && <><div>{check.reason}</div><button type="button" className="tk-mini" onClick={() => goStep(1)}>Змінити розклад або обладнання</button></>}
      </div>}
      <div className="tw-foot">
        {step > 0 && <button type="button" className="tw-second" onClick={() => goStep(step - 1)}>Назад</button>}
        {step < 3
          ? <button type="button" className="tk-cta" disabled={!!blockers[step]} onClick={() => goStep(step + 1)}>{blockers[step] || 'Далі: ' + steps[step + 1].toLocaleLowerCase('uk')}</button>
          : <button type="button" className="tk-cta" disabled={!ready} onClick={() => onBuild()}>{reason || ((check ? check.reason : feasibility) ? 'Скласти програму з обмеженнями' : 'Скласти програму')}</button>}
      </div>
    </div>
  );
}
