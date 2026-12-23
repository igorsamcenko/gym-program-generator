import { useRef, useState } from 'react';
import { EX } from '../data/exercises.js';
import { MUSCLE, REGION, HOME_EQUIPMENT_LABEL, uniLabel } from '../data/labels.js';
import { isExerciseAllowed } from '../engine.js';
import { POSITIONS } from '../data/positions.js';
import { motionFor } from '../data/motion.js';
import { Motion } from './Motion.jsx';

const equipment = {
  ...HOME_EQUIPMENT_LABEL, abWheel: 'Ролик для преса', bodyweight: 'Власна вага', machine: 'Тренажер', cable: 'Блок',
  barbell: 'Штанга', dipstation: 'Бруси',
};
const equipmentLabel = (ex) => [equipment[ex.eq], ex.id === 'bw_skull' ? 'Лава або низька перекладина' : equipment[ex.needs]].filter(Boolean).join(' + ');

function Frames({ media, name, labels, enlarged, initialFrame = 0, onExpand }) {
  const single = media.src.endsWith('/side-plank.webp');
  const [frame, setFrame] = useState(single ? 2 : initialFrame);
  const [failed, setFailed] = useState(false);
  const [moving, setMoving] = useState(false);
  const motion = motionFor(media.src);
  const alt = labels ? name + '. ' + (frame ? labels[frame - 1] : labels.join('. ')) : media.alt;
  if (failed) return <p role="status">Ілюстрація недоступна. <button className="tk-opt" onClick={() => setFailed(false)}>Спробувати ще</button></p>;
  if (moving) return <figure className="tk-frames"><Motion src={motion} name={name} onClose={() => setMoving(false)} /></figure>;
  return (
    <figure className="tk-frames">
      <div className="tk-frame-window" data-frame={frame} data-hold={single}>
        <img src={import.meta.env.BASE_URL + media.src} width="1200" height="800" alt={alt}
          decoding="async" onError={() => setFailed(true)} />
      </div>
      {labels && <figcaption aria-live="polite">{labels.map((label, i) =>
        (!frame || frame === i + 1) && <span key={label}>{!single && <b>{i + 1}</b>} {label}</span>)}</figcaption>}
      <div className="tk-frame-controls">
        {labels && !single && ['Обидва', 'Кадр 1', 'Кадр 2'].map((label, index) =>
          <button type="button" key={label} aria-pressed={index === frame} onClick={() => setFrame(index)}>{label}</button>)}
        {motion && <button type="button" onClick={() => setMoving(true)}>Рух</button>}
        {!enlarged && <button type="button" aria-label="Збільшити ілюстрацію" onClick={() => onExpand(frame)}>Збільшити</button>}
      </div>
      {media.caption && <p className="tk-hint">{media.caption}</p>}
    </figure>
  );
}

export function TechniqueImage({ media, name, labels }) {
  const dialog = useRef(null);
  const [startFrame, setStartFrame] = useState(null);
  if (!media) return null;
  return <>
    <Frames media={media} name={name} labels={labels} onExpand={(frame) => {
      setStartFrame(frame);
      dialog.current.showModal();
    }} />
    <dialog className="tk-photo-dialog" ref={dialog} aria-label={name} onClose={() => setStartFrame(null)}>
      <div className="tk-dialog-top"><b>{name}</b>
        <button className="tk-opt" onClick={() => dialog.current.close()}>Закрити</button></div>
      {startFrame != null && <Frames media={media} name={name} labels={labels} enlarged initialFrame={startFrame} />}
    </dialog>
  </>;
}

export function Technique({ ex, children }) {
  return <div className="tk-tech">
    {ex.media && <TechniqueImage media={ex.media} name={ex.n} labels={POSITIONS[ex.id]} />}
    <div className="tk-tech-copy">
      <strong>{REGION[ex.rg]}{ex.media && ' · ' + equipmentLabel(ex)}</strong>
      {ex.u === 'time' && <p className="hold-note">Засічи час, тримай положення нерухомо й дихай рівно. Коли втрачаєш контроль, заверши підхід.</p>}
      <p><b>Як виконувати</b>{ex.cue}</p>
      <p className="tk-error-cue"><b>Типові помилки</b>{ex.err}</p>
      {uniLabel(ex) && <p>Повтори вказано {uniLabel(ex)}.</p>}
      {children}
    </div>
  </div>;
}

const normalize = (s) => s.toLowerCase().replace(/[’ʼ']/gu, '').trim();
export function ExerciseLibrary({ profile }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [selected, setSelected] = useState(null);
  const available = EX.filter((ex) => isExerciseAllowed(ex, profile));
  const results = available.filter((ex) => (!group || group === ex.m) &&
    normalize([ex.n, ex.id, REGION[ex.rg], MUSCLE[ex.m], equipmentLabel(ex)].join(' ')).includes(normalize(query)));
  const current = results.find((ex) => ex.id === selected);
  return <details className="tk-library" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>Техніка вправ <span>доступно {available.length} з {EX.length}</span></summary>
    {open && <>
      <p className="tk-hint">Тут вправи, які підходять за стажем, обладнанням та обмеженнями. Перед тренуванням дай відповіді на запитання про здоров’я.</p>
      <div className="tk-find">
        <input type="search" aria-label="Пошук вправи" placeholder="Назва, м’яз або обладнання" value={query}
          onChange={(event) => { setSelected(null); setQuery(event.target.value); }} />
        <select aria-label="Група м’язів" value={group} onChange={(e) => { setSelected(null); setGroup(e.target.value); }}>
          <option value="">Усі групи</option>
          {Object.entries(MUSCLE).map(([key, groupName]) => <option key={key} value={key}>{groupName}</option>)}
        </select>
      </div>
      {current ? <>
        <button className="tk-opt" onClick={() => setSelected(null)}>До результатів</button>
        <h3>{current.n}</h3><Technique ex={current} key={current.id} />
      </> : <div className="tk-catalog">
        {results.map((ex) => <button key={ex.id} onClick={() => setSelected(ex.id)}>
          <img src={import.meta.env.BASE_URL + ex.media.src} alt="" width="96" height="64" loading="lazy" />
          <span>{ex.n}<small>{equipmentLabel(ex)}{ex.manualOnly && ' · лише для ручної заміни'}</small></span>
        </button>)}
        {!results.length && <p role="status">Нічого не знайдено. Перевір назву, групу м’язів і доступне обладнання.</p>}
      </div>}
    </>}
  </details>;
}
