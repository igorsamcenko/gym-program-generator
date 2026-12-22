import { test, expect } from '@playwright/test';
import { completeForm } from './helpers.js';

test('Особиста анкета імпортує вибрані поля тільки після підтвердження', async ({ page }) => {
  await page.goto('./');
  await page.getByText('Для себе', { exact: true }).click();
  await page.locator('.tk-transfer summary').click();
  const file = { v: 2, settings: {}, days: [], profile: { age: 34, sex: 'f', training: 0.1, goal: 'gain' } };
  await page.getByLabel('Файл раціону').setInputFiles({ name: 'programa.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('#tk-age')).not.toHaveValue('34');
  await page.getByRole('button', { name: 'Застосувати до анкети' }).click();
  await expect(page.locator('#tk-age')).toHaveValue('34');
});

test('Бічна планка має нерухому позу й збільшення', async ({ page }) => {
  await page.goto('./');
  await page.getByText('Для себе', { exact: true }).click();
  await completeForm(page);
  await page.getByRole('button', { name: 'Ціль', exact: true }).click();
  await page.locator('.tk-library summary').click();
  await page.getByLabel('Пошук вправи').fill('бічна планка');
  await page.locator('.tk-catalog button').click();
  await expect(page.locator('.tk-frame-window[data-hold=true]')).toHaveAttribute('data-frame', '2');
  await expect(page.locator('.hold-note')).toBeVisible();
  await page.getByRole('button', { name: 'Збільшити ілюстрацію' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => page.locator('dialog[open] img').evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});
