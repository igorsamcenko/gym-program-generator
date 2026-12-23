import { expect, test } from '@playwright/test';
import { createProgram } from './helpers.js';

const clips = '**/exercise-motion/*.mp4';
const time = (page) => page.locator('.tw-stage video').evaluate((el) => el.currentTime);

// Chromium у перевірках не має кодека H.264, тому замість ролика віддаємо той самий рух у WebM.
test('motion plays by itself on the workout screen and can be paused', async ({ page }) => {
  await page.route(clips, (route) => route.fulfill({ path: 'e2e/fixtures/motion.webm', contentType: 'video/webm' }));
  await page.goto('./');
  await createProgram(page);
  await expect(page.locator('.tw-hero .tw-stage.is-moving video')).toHaveClass('is-ready');
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  const clip = page.locator('.tw-guided .tw-stage.is-moving video');
  await expect(clip).toHaveClass('is-ready');
  await expect.poll(() => time(page)).toBeGreaterThan(0.2);
  expect(await clip.evaluate((el) => [el.loop, el.muted, el.paused])).toEqual([true, true, false]);
  await page.getByRole('button', { name: 'Зупинити рух' }).click();
  expect(await clip.evaluate((el) => el.paused)).toBe(true);
  await page.getByRole('button', { name: 'Запустити рух' }).click();
  await expect.poll(() => clip.evaluate((el) => el.paused)).toBe(false);
});

const expectPicture = async (page) => {
  await page.goto('./');
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  const picture = page.locator('.tw-guided .tw-stage img');
  await expect(page.locator('.tw-stage video')).toHaveCount(0);
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((el) => el.naturalWidth)).toBeGreaterThan(0);
};

test('the picture stays when the clip does not load', async ({ page }) => {
  await page.route(clips, (route) => route.abort());
  await expectPicture(page);
});

test('the picture stays when the device asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectPicture(page);
});
