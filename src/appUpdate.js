// Нова версія застосунку. Service worker (фоновий скрипт браузера) завантажує її сам
// і бере сторінку під контроль, а відкрита сторінка далі працює на старому коді.
// Цю мить ловимо й показуємо смужку «Оновити». Без натискання нічого не перезавантажуємо.
const CHECK_EVERY = 60 * 60 * 1000;

export function createUpdateWatcher() {
  const listeners = new Set();
  let ready = false;
  let shown = false;
  return {
    isReady: () => ready,
    wasShown: () => shown,
    markShown: () => { shown = true; },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start({ worker, page, every = setInterval } = {}) {
      if (!worker) return;
      // Перше встановлення теж змінює контролера, але тоді оновлювати ще нічого.
      let controlled = !!worker.controller;
      worker.addEventListener('controllerchange', () => {
        if (controlled && !ready) {
          ready = true;
          listeners.forEach((listener) => listener());
        }
        controlled = true;
      });
      // Встановлений застосунок днями лежить у фоні, тому питаємо про нову версію,
      // щойно людина до нього повертається, і раз на годину, поки він на екрані.
      const check = async () => {
        if (page.visibilityState !== 'visible') return;
        try { await (await worker.getRegistration())?.update(); }
        catch { /* немає зв'язку: спитаємо наступного разу */ }
      };
      page.addEventListener('visibilitychange', check);
      every(check, CHECK_EVERY);
    },
  };
}

export const appUpdate = createUpdateWatcher();
