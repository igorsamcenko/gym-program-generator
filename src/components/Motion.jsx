import { useEffect, useRef, useState } from 'react';
import './motion.css';

// Ролик створюється лише після натискання «Рух», тому каталог не завантажує його наперед.
export function Motion({ src, name, onClose }) {
  const video = useRef(null);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.defaultPlaybackRate = el.playbackRate = slow ? 0.5 : 1;
    if (playing) el.play()?.catch((error) => { if (error.name === 'NotAllowedError') setPlaying(false); });
    else el.pause();
  }, [playing, slow]);
  return <>
    <div className="tk-motion">
      {failed ? <p role="status">Відео не завантажилося. Перевір інтернет і спробуй ще раз.</p>
        : <video ref={video} src={import.meta.env.BASE_URL + src} width="600" height="800" muted loop playsInline
          preload="metadata" aria-label={name + ': рух вправи'} onError={() => setFailed(true)} />}
    </div>
    <div className="tk-frame-controls">
      {!failed && <>
        <button type="button" onClick={() => setPlaying(!playing)}>{playing ? 'Пауза' : 'Пуск'}</button>
        <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>Повільно</button>
      </>}
      <button type="button" onClick={onClose}>Малюнок</button>
    </div>
  </>;
}
