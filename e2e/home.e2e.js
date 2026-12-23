import { expect, test } from '@playwright/test';
import { next, pick } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('попереджає про неповний домашній план до генерації та пропонує перевірені зміни', async ({ page }) => {
  await page.locator('#tk-age').fill('39');
  await next(page);
  await pick(page, 'Тривалість тренування', '75 хв');
  await page.getByRole('button', { name: 'Вдома', exact: true }).click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  await next(page);
  await page.getByText('Акцент, пріоритети й виключення').click();
  await page.locator('.tk-exclude summary').click();
  await page.getByRole('button', { name: /Вправи на підлозі/ }).click();
  await page.getByRole('button', { name: 'Поперек', exact: true }).click();

  const note = page.getByRole('status', { name: 'Перевірка домашніх умов' });
  await expect(note).toBeVisible();
  await expect(note.getByText(/Дні без жодної вправи/)).toBeVisible();
  await expect(note.getByText(/Немає жодної вправи на спину/)).toBeVisible();

  await note.getByRole('button', { name: /3 заняття на все тіло/ }).click();
  await expect(note.getByText(/Дні без жодної вправи/)).toHaveCount(0);
  await expect(note.getByText(/Немає жодної вправи на спину/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Поперек', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await note.getByRole('button', { name: /Є гантелі/ }).click();
  await expect(page.getByRole('status', { name: 'Перевірка домашніх умов' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Розклад', exact: true }).click();
  await expect(page.getByRole('button', { name: /Гантелі/ }).first()).toHaveAttribute('aria-pressed', 'true');
});
