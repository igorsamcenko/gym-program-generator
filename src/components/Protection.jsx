import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BACKUP_KEY } from '../progress.js';
import { protect, unprotect } from '../protectedData.js';

const Lock = createContext(null);
const LOCK_KEY = 'tk-screen-lock';
const stampKey = BACKUP_KEY;
const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

function SecretForm({ title, create, submit, cancel, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <form className="gm-secret" onSubmit={async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.secret.value;
    if (create && password.trim().length < 12) return setError('Використай щонайменше 12 символів без крайніх пробілів.');
    if (create && password !== form.elements.repeat.value) return setError('Паролі не збігаються.');
    setBusy(true);
    try { await submit(password); form.reset(); setError(''); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }}>
    <b>{title}</b>
    {children}
    <label>Пароль<input className="tw-input" type="password" required minLength={create ? 12 : 1} name="secret" autoComplete={create ? 'new-password' : 'current-password'} /></label>
    {create && <><label>Повторити пароль<input className="tw-input" type="password" required name="repeat" autoComplete="new-password" /></label>
      <small>Щонайменше 12 символів. Збережи пароль у надійному місці. Відновити його через застосунок неможливо.</small></>}
    {error && <div role="alert">{error}</div>}
    <button className="tk-cta" type="submit" disabled={busy}>{busy ? 'Зачекай…' : title}</button>
    {cancel && <button type="button" className="tw-second" disabled={busy} onClick={cancel}>Скасувати</button>}
  </form>;
}

export function UnlockBackup({ onUnlock, onCancel }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} className="gm-dialog" aria-label="Імпорт захищеної копії" onCancel={onCancel}>
    <SecretForm title="Розшифрувати й відновити" submit={onUnlock} cancel={onCancel} />
  </dialog>;
}

export function BackupTools({ onSave, allowSingle }) {
  const [stamp, setStamp] = useState(() => read(stampKey));
  const [opened] = useState(Date.now);
  const [single, setSingle] = useState(false);
  const [encrypt, setEncrypt] = useState(false);
  const save = async password => {
    await onSave(password, single);
    if (single) { setEncrypt(false); return; }
    const now = new Date().toISOString();
    setStamp(now);
    try { localStorage.setItem(stampKey, now); } catch { /* дата доступна до закриття */ }
    setEncrypt(false);
  };
  return <div className="gm">
    <p>Очищення даних браузера може видалити всі журнали. {single ? 'У файл увійде лише відкритий профіль і його журнал.' : 'Файл містить усі профілі.'} Перевір, що він завантажився.</p>
    {allowSingle && <label className="tk-check"><input type="checkbox" checked={single} onChange={e => setSingle(e.target.checked)} />Лише відкритий профіль</label>}
    {stamp && <p>Останній запит на повну копію — {new Date(stamp).toLocaleString('uk-UA')}.</p>}
    {(!stamp || opened - Date.parse(stamp) >= 7 * 86400000) && <p className="tw-warning">Час створити резервну копію та зберегти її на іншому пристрої.</p>}
    {encrypt ? <SecretForm title="Завантажити захищену копію" create submit={save} cancel={() => setEncrypt(false)} />
      : <button type="button" className="tw-second" onClick={() => setEncrypt(true)}>Створити копію з паролем</button>}
    <details className="gm-table"><summary>Звичайний JSON без шифрування</summary>
      <p>Усі дані у файлі можна прочитати без пароля.</p>
      <button type="button" className="tw-second" onClick={() => save().catch(() => {})}>Зберегти резервну копію</button>
    </details>
  </div>;
}

const check = async (password, token) => {
  if (await unprotect(JSON.parse(token), password) !== 'screen') throw new Error('Перевір пароль.');
};

export function ScreenGuard({ children, theme, css }) {
  const [token, setToken] = useState(() => read(LOCK_KEY));
  const [locked, setLocked] = useState(!!token);
  useEffect(() => {
    const sync = event => {
      if (event.key !== LOCK_KEY) return;
      setToken(event.newValue);
      setLocked(!!event.newValue);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  if (locked) return <main className="tk gm-lock" data-theme={theme}>
    <style>{css}</style>
    <SecretForm title="Розблокувати" submit={async password => { await check(password, token); setLocked(false); }}>
      <p>Конструктор тренувань · екран заблоковано</p>
    </SecretForm>
  </main>;
  return <Lock.Provider value={{ token, setToken, lock: () => setLocked(true) }}>{children}</Lock.Provider>;
}

export function LockSettings() {
  const { token, setToken, lock } = useContext(Lock);
  return <details className="gm-table">
    <summary>Блокування екрана · {token ? 'увімкнено' : 'вимкнено'}</summary>
    <p className="tk-p">Пароль приховує всі профілі після перезавантаження або ручного блокування. Локальні дані браузера залишаються незашифрованими. Створи захищену копію перед увімкненням.</p>
    {token && <button className="tw-second" type="button" onClick={lock}>Заблокувати зараз</button>}
    <SecretForm key={String(!!token)} title={token ? 'Вимкнути блокування' : 'Увімкнути блокування'} create={!token} submit={async password => {
      if (token) {
        await check(password, token);
        localStorage.removeItem(LOCK_KEY);
        setToken(null);
      } else {
        const value = JSON.stringify(await protect('screen', password));
        localStorage.setItem(LOCK_KEY, value);
        setToken(value);
      }
    }} />
  </details>;
}
