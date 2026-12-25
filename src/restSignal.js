// Сигнал кінця паузи та ввімкнений екран під час тренування.
let audio = null;

// Браузер дозволяє звук лише після дотику, тому готуємо його, коли людина записує підхід.
export function prepareSound() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio = audio || new Context();
    if (audio.state !== 'running') audio.resume()?.catch?.(() => {});
  } catch { audio = null; }
}

export function restSignal(sound = true) {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* немає вібрації */ }
  if (!sound || !audio) return;
  try {
    [0, 0.25, 0.5].forEach((delay, index) => {
      const at = audio.currentTime + delay, tone = audio.createOscillator(), level = audio.createGain();
      tone.frequency.value = index === 2 ? 1175 : 880;
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      tone.connect(level).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.22);
    });
  } catch { /* без звуку лишається напис на екрані */ }
}

// Не дає екрану згаснути. Після повернення до вкладки браузер забирає дозвіл, тож просимо знову.
export function keepAwake() {
  let lock = null, active = true;
  const ask = async () => {
    if (!active || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const next = await navigator.wakeLock.request('screen');
      if (active) lock = next; else await next.release();
    } catch { /* економія заряду або старий браузер */ }
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', ask);
    lock?.release?.().catch(() => {});
  };
}
