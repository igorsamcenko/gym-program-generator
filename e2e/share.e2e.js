import { expect, test } from '@playwright/test';

test('перед поширенням показує вміст посилання й дозволяє скасувати', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#tk-age').fill('39');
  await page.locator('#tk-age').press('Enter');
  await page.getByRole('group', { name: 'Регулярна активність' }).getByRole('button', { name: 'Так' }).click();
  await page.getByRole('group', { name: 'Симптоми' }).getByRole('button', { name: 'Ні' }).click();
  await page.getByRole('group', { name: 'Відомі захворювання' }).getByRole('button', { name: 'Ні' }).click();
  await page.getByRole('group', { name: 'Запланована інтенсивність' }).getByRole('button', { name: 'Помірна' }).click();
  await page.getByRole('group', { name: 'Тривалість сесії' }).getByRole('button', { name: '75 хв', exact: true }).click();
  await page.getByRole('button', { name: 'Скласти програму' }).click();

  await page.getByRole('button', { name: 'Поділитися' }).click();
  const panel = page.getByRole('region', { name: 'Що потрапить у посилання' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/Завжди в посиланні/)).toBeVisible();
  await expect(panel.getByText(/скринінгу та ім’я клієнта не передаються/)).toBeVisible();
  await panel.getByRole('button', { name: 'Скасувати' }).click();
  await expect(panel).toHaveCount(0);
});
