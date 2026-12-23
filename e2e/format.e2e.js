import { test, expect } from '@playwright/test';
import { next, overflow, pick } from './helpers.js';

test('Формат обирають під кількістю днів, а ручна розкладка лишається доступною', async ({ page }) => {
  await page.goto('./');
  await page.getByText('Для себе', { exact: true }).click();
  await page.locator('#tk-age').fill('39');
  await next(page);

  const format = page.getByRole('group', { name: 'Формат тренувань', exact: true });
  const option = (name) => format.getByRole('button', { name, exact: true });
  await expect(option('Спліт')).toBeVisible();
  await pick(page, 'Формат тренувань', 'Спліт');
  await expect(option('Спліт')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('summary').filter({ hasText: 'Розкладка днів' }).click();
  await page.getByRole('button', { name: 'Налаштувати дні вручну', exact: true }).click();
  await expect(option('Спліт')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('Зараз групи по днях налаштовано вручну.')).toBeVisible();

  await pick(page, 'Формат тренувань', 'Фулбоді');
  await expect(option('Фулбоді')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Готова програма', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});
