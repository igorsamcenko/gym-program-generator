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
