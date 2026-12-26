import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createProgram, finishByList, openTab, overflow, savedState } from './helpers.js';

test('старе тренування відкривається з підходами й нотатками, його можна виправити', async ({ page }, info) => {
  await page.goto('./');
  await createProgram(page);
  await page.getByRole('button', { name: 'Записати всі підходи' }).click();
  const row = page.locator('.tk-set-row').first().locator('input');
  await row.nth(0).fill('40'); await row.nth(1).fill('8'); await row.nth(2).fill('2');
  await page.getByLabel('Нотатка', { exact: true }).first().fill('Лікоть ближче');
  await page.getByRole('button', { name: 'Завершити й зберегти тренування' }).click();
  await openTab(page, 'Прогрес');
  const card = page.locator('.tw-session').first();
  await card.locator('summary').click();
  await expect(card).toContainText('40 кг × 8, запас 2');
  await expect(card).toContainText('Нотатка: Лікоть ближче');
  await card.getByRole('button', { name: 'Виправити дату або підходи' }).click();
  await card.getByLabel('Повтори, підхід 1').first().fill('9');
  await card.getByLabel('Дата тренування').fill('2026-01-05');
  expect(await overflow(page)).toBe(0);
  await page.screenshot({ path: info.outputPath('edit.png'), fullPage: true });
  await card.getByRole('button', { name: 'Зберегти зміни' }).click();
  await expect(card).toContainText('40 кг × 9, запас 2');
  await expect.poll(async () => { const [saved] = (await savedState(page)).history; return [saved.exercises[0].sets[0].reps, saved.completedAt.slice(0, 7)]; }).toEqual([9, '2026-01']);
  await expect.poll(async () => Object.values((await savedState(page)).journal).find((entry) => entry.sets)?.sets[0].reps).toBe(9);
});

test('графік вправи та обміри читаються й з клавіатури', async ({ page }, info) => {
  await page.goto('./');
  await createProgram(page);
  await finishByList(page);
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: 'Прогрес у вправі' })).toBeVisible();
  await page.getByLabel('Дата вимірювання').fill('2026-01-10');
  await page.getByLabel('Вага тіла, кг').fill('82,5');
  await page.getByRole('button', { name: 'Записати', exact: true }).click();
  await page.getByLabel('Дата вимірювання').fill('2026-01-20');
  await page.getByLabel('Вага тіла, кг').fill('81');
  await page.getByRole('button', { name: 'Записати', exact: true }).click();
  const chart = page.getByRole('slider', { name: 'Вага тіла' });
  await expect(chart).toHaveAttribute('aria-valuetext', /20 січня 2026.*81 кг/);
  await chart.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /82,5 кг/);
  await expect(page.getByText('Від першого запису: -1,5 кг')).toBeVisible();
  await expect.poll(async () => (await savedState(page)).body).toEqual([{ date: '2026-01-10', weight: 82.5 }, { date: '2026-01-20', weight: 81 }]);
  expect(await overflow(page)).toBe(0);
  expect((await new AxeBuilder({ page }).include('.tw-tabbed').analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('progress.png'), fullPage: true });
});

test('тренер бачить, хто тренується сьогодні, а застосунок нагадує про копію', async ({ page }, info) => {
  const day = 86400000, now = Date.now(), weekday = (new Date(now).getDay() + 6) % 7;
  const session = (id, ago, pain) => ({ id, completedAt: new Date(now - ago * day).toISOString(), week: 1, day: 1, dayName: 'А', goal: 'hyper',
    exercises: [{ exerciseId: 'bench', name: 'Жим', sets: [{ weight: 50, reps: 8, rir: 2 }], ...(pain ? { pain } : {}) }] });
  const person = (weekdays, history) => ({ version: 8, profile: { age: 30, level: 'int', days: 3, timeCap: 75, weekdays, rules: 3 }, anchors: {}, swaps: {}, journal: {}, history, built: true });
  const around = [weekday, (weekday + 2) % 7, (weekday + 4) % 7], other = [1, 3, 5].map((step) => (weekday + step) % 7);
  const people = [['a', 'Андрій', person(other, [session('1', 20, 6)])], ['b', 'Богдана', person(around, [session('2', 3), session('3', 2)])]]
    .map(([id, name, state]) => ({ id, name, savedAt: new Date(now).toISOString(), state: { ...state, clientName: name } }));
  await page.addInitScript((value) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tk-state', value); sessionStorage.setItem('seeded', '1'); } },
    JSON.stringify({ ...people[0].state, clientId: 'a', clients: people }));
  await page.goto('./');
  await expect(page.locator('.tw-client b')).toHaveText(['Богдана', 'Андрій']);
  await expect(page.locator('.tw-client').first()).toContainText('Сьогодні');
  await expect(page.locator('.tw-client').last()).toContainText('без тренувань 20 днів');
  expect(await overflow(page)).toBe(0);
  expect((await new AxeBuilder({ page }).include('.tk-main').analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('clients.png'), fullPage: true });
  await page.getByRole('button', { name: 'Є біль 1' }).click();
  await expect(page.locator('.tw-client b')).toHaveText(['Андрій']);
  const reminder = page.getByRole('region', { name: 'Нагадування про резервну копію' });
  await expect(reminder).toContainText('у розділі «Резервна копія»');
  const download = page.waitForEvent('download');
  await reminder.getByRole('button', { name: 'Зберегти копію зараз' }).click();
  await download;
  await expect(reminder).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.tw-client').first()).toBeVisible();
  await expect(reminder).toHaveCount(0);
});
