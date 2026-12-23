import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import UpdateBar from '../components/UpdateBar.jsx';
import { createUpdateWatcher } from '../appUpdate.js';
import { storage } from '../persistence.js';

function setup({ controller = {}, update = vi.fn(async () => {}) } = {}) {
  const worker = Object.assign(new EventTarget(), { controller, getRegistration: async () => ({ update }) });
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const every = vi.fn();
  const watcher = createUpdateWatcher();
  watcher.start({ worker, page, every });
  return { worker, page, every, watcher, update, change: () => worker.dispatchEvent(new Event('controllerchange')) };
}
const html = (watcher) => renderToStaticMarkup(createElement(UpdateBar, { watcher }));

describe('смужка про нову версію', () => {
  it('з’являється лише тоді, коли нова версія вже завантажилась', () => {
    const { watcher, change } = setup();
    const listener = vi.fn();
    watcher.subscribe(listener);
    expect(html(watcher)).toBe('');
    change();
    change();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(html(watcher)).toMatch(/З’явилася<\/small> <b>нова версія/);
    expect(html(watcher)).toContain('Оновити');
  });

  it('мовчить під час першого встановлення, а про наступну версію каже', () => {
    const { watcher, change } = setup({ controller: null });
    change();
    expect(watcher.isReady()).toBe(false);
    change();
    expect(watcher.isReady()).toBe(true);
  });

  it('питає про нову версію після повернення в застосунок і щогодини, але не у фоні', async () => {
    const { page, every, update } = setup();
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(update).not.toHaveBeenCalled();
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(every).toHaveBeenCalledWith(expect.any(Function), 3600000);
  });

  it('без зв’язку чи без підтримки в браузері нічого не ламає', async () => {
    const { every } = setup({ update: async () => { throw new Error('offline'); } });
    await expect(every.mock.calls[0][0]()).resolves.toBeUndefined();
    expect(() => createUpdateWatcher().start({ page: new EventTarget() })).not.toThrow();
  });
});

describe('очікування запису перед оновленням', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('чекає на останній запис і повідомляє, якщо він не вдався', async () => {
    let fail = false;
    vi.stubGlobal('localStorage', { setItem: () => { if (fail) throw new Error('full'); } });
    storage.set('a', '1');
    expect(await storage.settled()).toBe(true);
    fail = true;
    const failed = storage.set('a', '2');
    expect(await storage.settled()).toBe(false);
    await expect(failed).rejects.toThrow('full');
    fail = false;
    await storage.set('a', '3');
    expect(await storage.settled()).toBe(true);
  });
});
