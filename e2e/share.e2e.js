import { expect, test } from '@playwright/test';
import { createProgram, openTab } from './helpers.js';

test('перед поширенням показує вміст посилання й дозволяє скасувати', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await createProgram(page);
  await openTab(page, 'Програма');

  await page.getByRole('button', { name: 'Поділитися' }).click();
  const panel = page.getByRole('region', { name: 'Що потрапить у посилання' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/Завжди в посиланні/)).toBeVisible();
  await expect(panel.getByText(/про здоров’я та ім’я клієнта не передаються/)).toBeVisible();
  await panel.getByRole('button', { name: 'Скасувати' }).click();
  await expect(panel).toHaveCount(0);
});
