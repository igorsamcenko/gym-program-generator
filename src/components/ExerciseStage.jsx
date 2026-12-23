import { useEffect, useRef, useState } from 'react';
import { motionFor } from '../data/motion.js';
import './motion.css';

const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Картка вправи: ролик іде сам і по колу, без натискань. Малюнок лежить під роликом, доки той вантажиться,
// і лишається сам, якщо ролика немає, він не завантажився, браузер не дав його запустити або анімації вимкнено.
export function ExerciseStage({ media, alt, children }) {
  const motion = motionFor(media?.src);
  const video = useRef(null);
  const [still, setStill] = useState(calm);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const moving = !!motion && !still;
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (paused) el.pause();
    else el.play()?.catch((error) => { if (error.name === 'NotAllowedError') setStill(true); });
  }, [paused, moving]);
  return <div className={'tw-stage' + (moving ? ' is-moving' : '')}>
    {media && <div className="tw-stage-media">
      <img src={import.meta.env.BASE_URL + media.src} alt={alt} width="1200" height="800" />
      {moving && <button type="button" aria-label={paused ? 'Запустити рух' : 'Зупинити рух'} onClick={() => setPaused(!paused)}>
        <video ref={video} className={ready ? 'is-ready' : ''} src={import.meta.env.BASE_URL + motion} width="600" height="800"
          muted loop playsInline preload="auto" aria-hidden="true" onLoadedData={() => setReady(true)} onError={() => setStill(true)} />
      </button>}
    </div>}
    <div className="tw-stage-copy">{children}</div>
  </div>;
}
