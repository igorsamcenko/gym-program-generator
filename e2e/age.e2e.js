import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function answerScreening(page) {
  for (const [group, answer] of [
    ['Регулярна активність', 'Так'], ['Симптоми', 'Ні'],
    ['Відомі захворювання', 'Ні'], ['Запланована інтенсивність', 'Помірна'],
    ['Тривалість сесії', '75 хв'],
  ]) {
    await page.getByRole('group', { name: group, exact: true }).getByRole('button', { name: answer, exact: true }).click();
  }
}

test('нова анкета не підставляє вік і не складає програму без нього', async ({ page }) => {
  await expect(page.locator('#tk-age')).toHaveValue('');
  await answerScreening(page);
  await expect(page.getByRole('button', { name: 'Вкажи вік' })).toBeDisabled();
  await page.locator('#tk-age').fill('39');
  await page.locator('#tk-age').press('Enter');
  await expect(page.getByRole('button', { name: 'Скласти програму' })).toBeEnabled();
});

test('вік до 18 років вимагає підтвердити нагляд, а введений вік зберігається після перезавантаження', async ({ page }) => {
  await page.locator('#tk-age').fill('16');
  await page.locator('#tk-age').press('Enter');
  await answerScreening(page);
  await expect(page.getByRole('button', { name: 'Підтвердь нагляд' })).toBeDisabled();
  await page.reload();
  await expect(page.locator('#tk-age')).toHaveValue('16');
});
