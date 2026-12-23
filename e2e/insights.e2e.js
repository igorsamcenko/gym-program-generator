import { expect, test } from '@playwright/test';
import { createProgram, finishByList, openTab, overflow } from './helpers.js';

test.beforeEach(async ({page}) => {
  await page.goto('./');
  await createProgram(page);
});

test('карта, пояснення, таймер і підсумок', async ({page}, info) => {
  await openTab(page, 'Програма');
  await page.getByText('Чому саме така програма?').click();
  const map = page.getByRole('region', { name: 'Карта навантаження' });
  await map.getByRole('button', { name: /^Груди/ }).click();
  await expect(map.locator('.gm-detail')).toContainText('Груди');
  await expect(map.locator('.gm-detail li').first()).toBeVisible();
  expect(await overflow(page)).toBe(0);
  await map.screenshot({ path: info.outputPath('map.png') });
  await openTab(page, 'Сьогодні');
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  await page.getByRole('textbox', {name: /^Вага, /}).fill('20');
  await page.getByRole('button', {name: 'Запас 2, записати підхід'}).click();
  await expect(page.getByRole('button', {name:/Пауза .*зупинити/})).toBeVisible();
  await page.getByLabel(/Автоматично запускати/).uncheck();
  await expect(page.getByRole('button', {name:'Таймер паузи'})).toBeVisible();
  await page.getByRole('button', {name: 'Вийти з журналу'}).click();
  await finishByList(page);
  const recap = page.getByRole('region',{ name: 'Підсумок тренування' });
  await expect(recap).toContainText('Наступне заняття');
  await expect(recap).toContainText('160 кг');
});

test('захищена копія, блокування й повторне відкриття', async ({page}, info) => {
  await openTab(page, 'Профіль');
  const pass = 'локальний тест захисту';
  const enter = async (scope, repeat) => {
    await scope.locator('input[name="secret"]').fill(pass);
    if (repeat) await scope.locator('input[name="repeat"]').fill(pass);
    await scope.locator('button[type="submit"]').click();
  };
  await page.getByRole('button', {name:'Створити копію з паролем'}).click();
  const download = page.waitForEvent('download');
  await enter(page.locator('.gm-secret:visible'), true);
  const path = info.outputPath('protected.json');
  await (await download).saveAs(path);
  await page.getByText(/Блокування екрана · вимкнено/).click();
  await enter(page.locator('.gm-secret:visible'), true);
  await page.getByRole('button', { name:'Заблокувати зараз' }).click();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.reload();
  await enter(page.locator('.gm-lock'), false);
  await openTab(page, 'Профіль');
  await page.getByLabel('Імпорт резервної копії').setInputFiles(path);
  await enter(page.getByRole('dialog'), false);
  await expect(page.getByText('Спершу дай відповіді на запитання про здоров’я')).toBeVisible();
});
