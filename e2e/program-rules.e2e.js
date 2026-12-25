import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createProgram, finishByList, openTab, overflow, savedState } from './helpers.js';

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('збережена програма переживає перезавантаження саме такою, якою її записано', async ({ page }) => {
  await createProgram(page);
  await expect.poll(async () => (await savedState(page))?.program?.days?.length).toBe(3);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('training-constructor');
    request.onsuccess = () => {
      const tx = request.result.transaction('key-value', 'readwrite'), store = tx.objectStore('key-value');
      const read = store.get('tk-state');
      read.onsuccess = () => {
        const state = JSON.parse(read.result), turn = (item) => item.program.days[0].items.reverse();
        turn(state); state.clients.forEach((client) => turn(client.state));
        store.put(JSON.stringify(state), 'tk-state');
      };
      tx.oncomplete = () => { request.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  const before = await page.locator('.tw-brief li > span:first-child').allInnerTexts();
  await page.reload();
  await expect(page.locator('.tw-brief li > span:first-child').first()).toHaveText(before.at(-1));
  expect(await page.locator('.tw-brief li > span:first-child').allInnerTexts()).toEqual([...before].reverse());
});

for (const [button, same] of [['Почати з тими самими вправами', true], ['Оновити вправи', false]]) {
  test(`після останнього тренування застосунок пропонує новий блок: ${button.toLowerCase()}`, async ({ page }, info) => {
    await createProgram(page);
    const names = () => page.locator('.tw-brief li > span:first-child').allInnerTexts();
    const first = await names();
    const next = page.getByRole('button', { name: 'Наступний тиждень' });
    while (await next.isEnabled()) await next.click();
    await page.locator('.tk-day').last().click();
    await finishByList(page);
    const card = page.getByRole('region', { name: 'Блок завершено' });
    await expect(card).toBeVisible();
    await expect(page.getByText('Є пропущені тренування')).toHaveCount(0);
    expect(await overflow(page)).toBe(0);
    expect((await new AxeBuilder({ page }).include('.tw-tabbed').analyze()).violations).toEqual([]);
    await page.screenshot({ path: info.outputPath('block.png') });
    page.once('dialog', (dialog) => dialog.accept());
    await card.getByRole('button', { name: button }).click();
    await expect(page.locator('.tw-week')).toContainText('Тиждень 1');
    await expect(card).toHaveCount(0);
    if (same) expect(await names()).toEqual(first); else expect(await names()).not.toEqual(first);
    await expect.poll(async () => { const state = await savedState(page); return [state.history.length, Object.keys(state.journal).length]; }).toEqual([1, 0]);
    await openTab(page, 'Прогрес');
    await expect(page.getByText('Ще немає')).toHaveCount(0);
  });
}

test('у парі підходи чергуються, а пауза починається після обох вправ', async ({ page }) => {
  const profile = { age: 35, sex: 'm', level: 'adv', days: 4, timeCap: 60, place: 'gym', goal: 'hyper', rules: 3 };
  await page.addInitScript((value) => { if (!sessionStorage.getItem('seeded')) { indexedDB.deleteDatabase('training-constructor'); localStorage.setItem('tk-state', value); sessionStorage.setItem('seeded', '1'); } },
    JSON.stringify({ version: 8, personal: true, profile, anchors: {}, swaps: {}, journal: {}, history: [], built: true }));
  await page.goto('./');
  const list = page.locator('.tw-brief li').filter({ hasText: 'пара 1' });
  await expect(list).toHaveCount(2);
  const names = (await list.locator('> span:first-child').allInnerTexts()).map((text) => text.split(' · ')[0].trim());
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  await page.getByRole('navigation', { name: 'Вправи тренування' }).getByRole('button', { name: names[0] }).click();
  const heading = page.locator('.tw-guided h2'), rest = page.getByRole('button', { name: /Пауза .*зупинити/ });
  await expect(heading).toHaveText(names[0]);
  await page.getByRole('button', { name: /^Запас 3, записати/ }).click();
  await expect(heading).toHaveText(names[1]);
  await expect(rest).toHaveCount(0);
  await page.getByRole('button', { name: /^Запас 3, записати/ }).click();
  await expect(heading).toHaveText(names[0]);
  await expect(rest).toBeVisible();
  await page.getByRole('button', { name: 'Скасувати запис' }).click();
  await expect(heading).toHaveText(names[1]);
  await expect(page.locator('.tw-bar-title')).toContainText('записано 1 з');
});
