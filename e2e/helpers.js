import { expect } from '@playwright/test';

export const pick = (page, group, answer) =>
  page.getByRole('group', { name: group, exact: true }).getByRole('button', { name: answer, exact: true }).click();
export const next = (page) => page.getByRole('button', { name: /^Далі:/ }).click();
export const openTab = (page, name) => page.getByRole('navigation', { name: 'Розділи', exact: true }).getByRole('button', { name, exact: true }).click();
export const openClient = (page, name) => page.locator('.tw-client').filter({ hasText: name }).click();

export async function answerScreening(page) {
  await pick(page, 'Регулярна активність', 'Так');
  await pick(page, 'Симптоми', 'Ні');
  await pick(page, 'Відомі захворювання', 'Ні');
  await pick(page, 'Запланована інтенсивність', 'Помірна');
}

// Проходить чотири кроки анкети. Вік, що прийшов із посилання чи збереження, лишає як є.
export async function completeForm(page, { age = '39', duration = '75 хв', goal, name } = {}) {
  const field = page.locator('#tk-age');
  if (name && !await page.getByLabel('Ім’я або код клієнта').count()) await page.getByText('Для клієнта', { exact: true }).click();
  if (name) await page.getByLabel('Ім’я або код клієнта').fill(name);
  if (await field.inputValue() === '') await field.fill(age);
  await next(page);
  if (duration) await pick(page, 'Тривалість тренування', duration);
  await next(page);
  if (goal) await page.getByRole('button', { name: goal, exact: true }).click();
  await next(page);
  await answerScreening(page);
}

export const compose = (page) => page.getByRole('button', { name: /^Скласти програму( з обмеженнями)?$/ }).click();

export async function createProgram(page, options) {
  await completeForm(page, options);
  await compose(page);
  await expect(page.getByRole('heading', { name: 'Стартові ваги' })).toBeVisible();
  await page.getByRole('button', { name: 'Пропустити', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Сьогодні', exact: true })).toBeVisible();
}

export async function finishByList(page, reps = '8') {
  await page.getByRole('button', { name: 'Записати всі підходи' }).click();
  await page.getByLabel('Повтори', { exact: true }).first().fill(reps);
  await page.getByRole('button', { name: 'Завершити й зберегти тренування' }).click();
}

export const savedState = (page) => page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open('training-constructor');
  request.onerror = () => resolve(null);
  request.onsuccess = () => {
    const db = request.result;
    const read = db.transaction('key-value').objectStore('key-value').get('tk-state');
    read.onsuccess = () => { db.close(); resolve(typeof read.result === 'string' ? JSON.parse(read.result) : null); };
    read.onerror = () => resolve(null);
  };
}));

export const shareLink = (payload, prefix = '#p=') => './' + prefix + Buffer.from(JSON.stringify(payload)).toString('base64url');
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
