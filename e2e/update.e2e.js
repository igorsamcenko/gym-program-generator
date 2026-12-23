import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { completeForm, createProgram, openTab, overflow } from './helpers.js';

// У режимі розробки service worker немає, тож подію про нову версію надсилаємо самі.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const worker = Object.assign(new EventTarget(), { controller: {}, getRegistration: async () => undefined });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker });
  });
});
const release = (page) => page.evaluate(() => { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); });
const notice = (page) => page.locator('.tw-update');

test('під час запису тренування смужки немає, а після «Оновити» записаний підхід на місці', async ({ page }) => {
  await page.goto('./');
  await createProgram(page);
  await expect(notice(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Записати всі підходи', exact: true }).click();
  await release(page);
  await expect(notice(page)).toHaveCount(0);
  await page.getByLabel('Повтори', { exact: true }).first().fill('9');
  await page.getByRole('button', { name: 'Вийти з журналу', exact: true }).click();
  await expect(notice(page)).toContainText('З’явилася нова версія');
  await Promise.all([page.waitForEvent('load'), notice(page).getByRole('button', { name: 'Оновити', exact: true }).click()]);
  await expect(page.getByRole('heading', { name: 'Сьогодні', exact: true })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Записати всі підходи', exact: true }).click();
  await expect(page.getByLabel('Повтори', { exact: true }).first()).toHaveValue('9');
});

test('смужка не перебиває відповідей про здоров’я', async ({ page }) => {
  await page.goto('./');
  await release(page);
  await expect(notice(page)).toBeVisible();
  await completeForm(page);
  await expect(notice(page)).toHaveCount(0);
});

for (const theme of ['light', 'dark']) {
  test(theme + ': смужка вміщується на вузькому екрані й лишається вгорі', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript((value) => localStorage.setItem('tk-theme', value), theme);
    await page.goto('./');
    await release(page);
    await expect(notice(page)).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: testInfo.outputPath(theme + '-form.png') });
    await createProgram(page);
    await openTab(page, 'Програма');
    await page.evaluate(() => window.scrollTo(0, 600));
    const strip = await notice(page).boundingBox();
    const bar = await page.locator('.tw-bar').boundingBox();
    expect(Math.abs(bar.y)).toBeLessThan(2);
    expect(Math.abs(strip.y - bar.y - bar.height)).toBeLessThan(2);
    const text = await notice(page).locator('b').evaluate((el) => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect().right; });
    const button = await notice(page).getByRole('button').boundingBox();
    expect(text).toBeLessThanOrEqual(button.x);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).include('.tw-update').analyze();
    expect(violations).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(theme + '-program.png') });
  });
}
