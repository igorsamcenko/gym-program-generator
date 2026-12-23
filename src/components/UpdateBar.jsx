// Картка під верхнім рядком: з'явилася нова версія. Перезавантажує сторінку лише після натискання
// і лише тоді, коли все введене вже записано на пристрій.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { appUpdate } from '../appUpdate.js';
import { storage } from '../persistence.js';

// Диск від штанги зі стрілками оновлення замість канавок.
const Plate = () => <svg viewBox="0 0 54 54" aria-hidden="true">
  <defs>
    <linearGradient id="tw-plate" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2a8f7b" /><stop offset="1" stopColor="#0f4a3e" /></linearGradient>
    <linearGradient id="tw-hub" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f2f7f5" /><stop offset="1" stopColor="#93a69e" /></linearGradient>
  </defs>
  <g className="tw-plate">
    <circle cx="27" cy="27" r="26" fill="url(#tw-plate)" />
    <circle cx="27" cy="27" r="22.6" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.2" />
    <path fill="none" stroke="#c9f5e8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      d="M12.6 24.5A14.6 14.6 0 0 1 38.6 18.2M39.6 11.8V18.9H32.5M41.4 29.5A14.6 14.6 0 0 1 15.4 35.8M14.4 42.2V35.1H21.5" />
  </g>
  <circle cx="27" cy="27" r="6.6" fill="url(#tw-hub)" />
  <circle cx="27" cy="27" r="3.1" fill="#0b2a23" />
</svg>;

export default function UpdateBar({ watcher = appUpdate }) {
  const ready = useSyncExternalStore(watcher.subscribe, watcher.isReady, watcher.isReady);
  // Плавна поява лише першого разу: далі картка просто є на кожному екрані.
  const [fresh] = useState(() => !watcher.wasShown());
  const [step, setStep] = useState('offer');
  useEffect(() => { if (ready) watcher.markShown(); }, [ready, watcher]);
  if (!ready) return null;
  const update = async () => {
    if (step !== 'unsaved') {
      setStep('busy');
      if (!await storage.settled()) { setStep('unsaved'); return; }
    }
    location.reload();
  };
  const unsaved = step === 'unsaved';
  return <div className={'tw-update' + (fresh ? ' is-fresh' : '') + (unsaved ? ' is-unsaved' : '')} role="status"><div>
    <Plate />
    {unsaved
      ? <p>Останні зміни не збереглися. Спершу збережи резервну копію.</p>
      : <p><small>З’явилася</small> <b>нова версія</b></p>}
    <button type="button" disabled={step === 'busy'} onClick={update}>{unsaved ? 'Усе одно оновити' : step === 'busy' ? 'Оновлюю…' : 'Оновити'}</button>
  </div></div>;
}
