import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createProgram, openTab } from './helpers.js';

for (const theme of ['dark', 'light']) {
  test(theme + ': readable journal preserves individual sets and fits the viewport', async ({ page }, testInfo) => {
    await page.goto('./');
    if (await page.locator('.tk').getAttribute('data-theme') !== theme) {
      await page.locator('.tk-theme').click();
    }
    await expect(page.locator('.tk-import')).not.toHaveAttribute('open');
    await page.locator('.tk-import summary').click();
    await expect(page.getByRole('button', { name: 'Імпортувати резервну копію' })).toBeVisible();
    await page.locator('.tk-import summary').click();
    await page.screenshot({ path: testInfo.outputPath(theme + '-form.png'), fullPage: false });
    await page.getByText('Для клієнта', { exact: true }).click();
    await createProgram(page);
    await page.screenshot({ path: testInfo.outputPath(theme + '-today.png') });
    await openTab(page, 'Програма');
    const exercise = page.locator('.tk-ex').first();
    await expect(page.getByRole('heading', { name: 'Тренувальна програма', exact: true })).toBeVisible();
    await expect(page.getByText('Програма готова', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Інший варіант', exact: true })).toBeVisible();
    await expect(exercise.locator('input:visible')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Завершити й зберегти тренування', exact: true })).toBeHidden();
    await exercise.getByRole('button', { name: 'Змінити підходи й вагу', exact: true }).click();
    await expect(exercise.getByLabel('Орієнтир ваги', { exact: true })).toBeHidden();
    await exercise.getByLabel(/^Базова вага, кг/).fill('40');
    await exercise.getByRole('button', { name: 'Закрити редактор', exact: true }).click();
    await expect(exercise.locator('.tk-planned-load')).toBeVisible();
    await expect(exercise.locator('input:visible')).toHaveCount(0);
    await exercise.screenshot({ path: testInfo.outputPath(theme + '-instructor.png') });
    const openJournal = async () => {
      await openTab(page, 'Сьогодні');
      await page.getByRole('button', { name: 'Записати всі підходи', exact: true }).click();
    };
    await openJournal();
    const rows = exercise.locator('.tk-set-row');
    await expect(rows.nth(1)).toBeVisible();
    const first = rows.nth(0).locator('input');
    const second = rows.nth(1).locator('input');
    await first.nth(0).fill('32.5');
    await first.nth(1).fill('10');
    await first.nth(2).fill('0');
    await second.nth(0).fill('30');
    await second.nth(1).fill('8');
    await second.nth(2).fill('2');
    await exercise.getByLabel('Нотатка', { exact: true }).fill('Контроль техніки');
    await exercise.getByLabel('Вправу виконано').check();
    await expect(page.locator('.tk-journal-progress')).toContainText('1/');
    await page.getByRole('button', { name: 'Вийти з журналу', exact: true }).click();
    await expect(rows).toHaveCount(0);
    await openTab(page, 'Програма');
    await expect(exercise.locator('.tk-planned-load')).toBeVisible();
    await openJournal();
    await expect(first.nth(0)).toHaveValue('32.5');
    await expect(exercise.getByLabel('Нотатка', { exact: true })).toHaveValue('Контроль техніки');
    await expect.poll(() => page.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const request = indexedDB.open('training-constructor');
        request.onsuccess = () => resolve(request.result);
      });
      return new Promise((resolve) => {
        const request = db.transaction('key-value').objectStore('key-value').get('tk-state');
        request.onsuccess = () => { db.close(); resolve(String(request.result).includes('Контроль техніки')); };
      });
    })).toBe(true);
    await page.reload();
    await expect(page.locator('.tk-exercise-log')).toHaveCount(0);
    await openJournal();
    await expect(first.nth(0)).toHaveValue('32.5');
    await expect(first.nth(2)).toHaveValue('0');
    await expect(second.nth(0)).toHaveValue('30');
    await expect(second.nth(1)).toHaveValue('8');
    await expect(exercise.getByLabel('Нотатка', { exact: true })).toHaveValue('Контроль техніки');
    await expect(exercise.getByLabel('Вправу виконано')).toBeChecked();
    const bounds = await rows.evaluateAll((items) => items.map((item) => {
      const { x, y, width, height } = item.getBoundingClientRect(); return { x, y, width, height };
    }));
    expect(bounds[1].y).toBeGreaterThanOrEqual(bounds[0].y + bounds[0].height - 1);
    expect(bounds[1].x).toBe(bounds[0].x);
    expect(bounds[1].width).toBe(bounds[0].width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const a11y = await new AxeBuilder({ page }).include('.tk-ex').analyze();
    expect(a11y.violations.filter((v) => ['critical', 'serious'].includes(v.impact))).toEqual([]);
    await exercise.screenshot({ path: testInfo.outputPath(theme + '-exercise.png') });
    if (testInfo.project.name === 'mobile') {
      await page.setViewportSize({ width: 320, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect((await first.nth(0).boundingBox()).width).toBeGreaterThanOrEqual(64);
      await exercise.screenshot({ path: testInfo.outputPath(theme + '-320.png') });
    }
  });
}


test('wide screen shows the start button without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('./');
  await createProgram(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const start = await page.getByRole('button', { name: 'Почати тренування', exact: true }).boundingBox();
  const tabs = await page.getByRole('navigation', { name: 'Розділи', exact: true }).boundingBox();
  expect(start.y + start.height).toBeLessThanOrEqual(tabs.y);
});
