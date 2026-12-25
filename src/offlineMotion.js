// Рух вправ програми для роботи без інтернету. Весь каталог не вантажимо, лише те, що в плані.
import { motionFor } from './data/motion.js';

export const MOTION_CACHE = 'exercise-motion-v1';
export async function keepMotions(items, { store = globalThis.caches, load = globalThis.fetch, base = import.meta.env.BASE_URL } = {}) {
  if (!store || !load || navigator.connection?.saveData || !navigator.serviceWorker?.controller) return 0;
  let saved = 0;
  try {
    const cache = await store.open(MOTION_CACHE);
    for (const file of new Set(items.map(({ ex }) => motionFor(ex.media?.src)).filter(Boolean))) {
      const url = base + file;
      if (await cache.match(url)) continue;
      const response = await load(url);
      if (response.status !== 200) continue;
      await cache.put(url, response);
      saved += 1;
    }
  } catch { /* немає зв’язку чи місця: наступного разу спробуємо знову */ }
  return saved;
}
