import { useState } from 'react';
import { BACKUP_KEY, LATER_KEY, needsBackup } from '../progress.js';

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* лише на цей сеанс */ } };

export default function BackupReminder({ sessions, onSave, place = 'на вкладці «Профіль»' }) {
  const [now] = useState(Date.now);
  const [hidden, setHidden] = useState(false);
  const stamp = read(BACKUP_KEY);
  if (hidden || !needsBackup(sessions, { stamp, later: read(LATER_KEY), now })) return null;
  return <section className="tw-warning" aria-label="Нагадування про резервну копію">
    <b>{stamp ? `Остання копія зроблена ${new Date(stamp).toLocaleDateString('uk-UA')}` : 'Резервної копії ще немає'}</b>
    <div>Журнал зберігається лише в цьому браузері. Якщо очистити його дані або загубити телефон, записи зникнуть. Збережи файл і перенеси його на інший пристрій або в хмару.</div>
    <button type="button" className="tk-mini" onClick={async () => { try { await onSave(); write(BACKUP_KEY, new Date().toISOString()); setHidden(true); } catch { /* про помилку вже повідомлено */ } }}>Зберегти копію зараз</button>
    <button type="button" className="tk-mini" onClick={() => { write(LATER_KEY, new Date(now + 7 * 86400000).toISOString()); setHidden(true); }}>Нагадати за тиждень</button>
    <small>Цей файл без пароля. Копію з паролем можна створити {place}.</small>
  </section>;
}
