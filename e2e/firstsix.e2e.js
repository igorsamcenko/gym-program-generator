import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createProgram, finishByList, openTab, overflow, savedState } from './helpers.js';

const logSet = async (page, reps, weight) => {
  if (weight && await page.getByRole('textbox', { name: /^Вага, / }).count()) await page.getByRole('textbox', { name: /^Вага, / }).fill(weight);
  await page.getByRole('textbox', { name: 'Повтори', exact: true }).fill(reps);
  await page.getByRole('button', { name: /^Запас 3, записати підхід/ }).click();
};

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('заміна посеред тренування зберігає записаний підхід і діє лише сьогодні', async ({ page }, info) => {
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  const heading = page.locator('.tw-guided h2'), usual = await heading.innerText();
  await logSet(page, '8', '20');
  const bar = page.locator('.tw-bar-title');
  await expect(bar).toContainText('записано 1 з');
  const before = await bar.innerText();
  await page.getByRole('button', { name: 'Замінити на сьогодні' }).click();
  expect(await overflow(page)).toBe(0);
  await page.screenshot({ path: info.outputPath('swap.png') });
  await page.locator('.tw-swap .tk-opt').first().click();
  await expect(heading).not.toHaveText(usual);
  expect(await bar.innerText()).toBe(before);
  await expect(page.getByText(`Сьогодні замість вправи «${usual}».`)).toBeVisible();
  expect((await new AxeBuilder({ page }).include('.tw-guided').analyze()).violations).toEqual([]);
  await page.reload();
  await page.getByRole('button', { name: /^Продовжити, 1 з/ }).click();
  await expect(heading).not.toHaveText(usual);
  await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  await openTab(page, 'Програма');
  await expect(page.locator('.tk-exname').filter({ hasText: usual }).first()).toBeVisible();
  await openTab(page, 'Сьогодні');
  await finishByList(page);
  await expect.poll(async () => (await savedState(page)).history.length).toBe(1);
  const session = (await savedState(page)).history[0];
  expect(session.exercises.find((item) => item.name === usual).sets).toMatchObject([{ reps: 8, rir: 3 }]);
});

test('пауза триває на наступній вправі, закінчується сигналом і не дає екрану згаснути', async ({ page }) => {
  await page.addInitScript(() => {
    window.signals = 0; window.locks = 0;
    window.AudioContext = class {
      constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
      createOscillator() { return { frequency: {}, connect: (x) => x, start() { window.signals += 1; }, stop() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x) => x }; }
    };
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.locks += 1; return { release: async () => {} }; } } });
  });
  await page.clock.install();
  await page.goto('./');
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  await expect.poll(() => page.evaluate(() => window.locks)).toBeGreaterThan(0);
  await logSet(page, '8', '20');
  const running = page.getByRole('button', { name: /Пауза .*зупинити/ });
  await expect(running).toBeVisible();
  await page.getByRole('button', { name: 'Наступна вправа' }).click();
  await expect(running).toBeVisible();
  await page.clock.runFor(300000);
  await expect(running).toHaveCount(0);
  await expect(page.getByText('Пауза скінчилася')).toBeVisible();
  expect(await page.evaluate(() => window.signals)).toBe(3);
});

test('«Інший варіант» питає дозволу й дає повернути попередню програму', async ({ page }) => {
  await createProgram(page);
  await openTab(page, 'Програма');
  const names = () => page.locator('.tk-exname').allInnerTexts();
  const before = await names();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Інший варіант', exact: true }).click();
  expect(await names()).toEqual(before);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Інший варіант', exact: true }).click();
  await page.getByRole('button', { name: 'Повернути попередню програму' }).click();
  await expect(page.getByText('Попередню програму повернуто')).toBeVisible();
  expect(await names()).toEqual(before);
  await expect(page.getByRole('button', { name: 'Повернути попередню програму' })).toHaveCount(0);
});

test('підсумок і повторне відкриття називають те саме наступне тренування, а пропущене видно', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await page.locator('.tk-day').nth(2).click();
  await finishByList(page);
  await expect(page.getByRole('region', { name: 'Підсумок тренування' })).toContainText('Наступне заняття — тиждень 2');
  await expect(page.getByText('Є пропущені тренування')).toBeVisible();
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  await page.locator('.tw-client').first().click();
  await expect(page.locator('.tw-week')).toContainText('Тиждень 2');
  await expect(page.locator('.tk-day').first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Відкрити: тиждень 1/ }).first().click();
  await expect(page.locator('.tw-week')).toContainText('Тиждень 1');
});
