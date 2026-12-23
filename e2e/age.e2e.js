import { expect, test } from '@playwright/test';
import { answerScreening, completeForm, next, pick } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('нова анкета не підставляє вік і не складає програму без нього', async ({ page }) => {
  await expect(page.locator('#tk-age')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Вкажи вік' })).toBeDisabled();
  await page.locator('#tk-age').fill('13');
  await expect(page.getByRole('button', { name: 'Перевір вік' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Готовність', exact: true })).toBeDisabled();
  await page.locator('#tk-age').fill('');
  await completeForm(page);
  await page.getByRole('button', { name: 'Про клієнта', exact: true }).click();
  await page.locator('#tk-age').fill('');
  await expect(page.getByRole('button', { name: 'Готовність', exact: true })).toBeDisabled();
  await page.locator('#tk-age').fill('39');
  await page.getByRole('button', { name: 'Готовність', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Скласти програму' })).toBeEnabled();
});

test('вік до 18 років вимагає підтвердити нагляд, а введений вік зберігається після перезавантаження', async ({ page }) => {
  await page.locator('#tk-age').fill('16');
  await next(page);
  await pick(page, 'Тривалість тренування', '75 хв');
  await next(page);
  await next(page);
  await answerScreening(page);
  await expect(page.getByRole('button', { name: 'Підтвердь нагляд' })).toBeDisabled();
  await page.reload();
  await expect(page.locator('#tk-age')).toHaveValue('16');
});
