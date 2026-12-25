import { expect, test } from '@playwright/test';
import { createProgram, finishByList, openTab, overflow } from './helpers.js';
import { MUSCLE } from '../src/data/labels.js';

test.beforeEach(async ({page}) => {
  await page.goto('./');
  await createProgram(page);
});

test('карта, пояснення, таймер і підсумок', async ({page}, info) => {
  await openTab(page, 'Програма');
  await page.getByText('Чому саме така програма?').click();
  await page.getByRole('button', { name: 'Карта навантаження' }).click();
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

test('мінікарта й вкладка м’язів на смартфонах', async ({ page }, info) => {
  const nav = page.getByRole('navigation', { name: 'Розділи' });
  const preview = page.getByRole('button', { name: /Основні м’язи дня/ });
  await expect(preview.locator('.gm-active').first()).toBeAttached();
  await preview.click();
  await expect(nav.locator('[aria-current]')).toHaveText('М’язи');
  await expect(page.locator('.gm-modes button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.gm-legend')).toHaveCount(0);
  await page.getByRole('button', { name: 'Навантаження', exact: true }).click();
  await expect(page.locator('.gm-legend span')).toHaveCount(5);
  await page.getByRole('button', { name: 'Наступний тиждень' }).click();
  for (const width of [320, 360, 375, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 780 });
    expect(await overflow(page)).toBe(0);
    expect(await nav.locator('button').evaluateAll(nodes => nodes.every(node =>
      node.scrollWidth <= node.clientWidth && node.offsetHeight >= 44 && node.offsetWidth >= 44
    ))).toBe(true);
    if (width === 320 || width === 390) await page.screenshot({ scale: 'css', path: info.outputPath('map-' + width + '.png') });
  }
  await openTab(page, 'Сьогодні');
  await expect(page.locator('.tw-week')).toContainText('Тиждень 2');
  await preview.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  expect((await preview.boundingBox()).height).toBeLessThan(200);
  await preview.screenshot({ scale: 'css', path: info.outputPath('mini.png') });
  await openTab(page, 'М’язи');
  await expect(page.locator('#muscle-map')).toBeVisible();
});

test('анатомічна карта відкриває окремі ділянки і не плутає прямі підходи з групою', async ({ page }) => {
  await openTab(page, 'М’язи');
  const map = page.getByRole('region', { name: 'Карта навантаження' });
  await expect(map.locator('.gm-anatomy image')).toHaveCount(1);
  await expect(map.locator('[data-region="delt_side"]')).toHaveCount(4);
  await map.getByRole('button', { name: /^Дельти/ }).click();
  await expect(map.locator('.gm-detail')).toContainText('Дельти');
  await map.getByRole('button', { name: /^Дельта середня/ }).click();
  await expect(map.locator('.gm-detail')).toContainText('Планові прямі підходи для ділянки');
  await expect(map.locator('.gm-detail')).toContainText('Дельта середня');
  await expect(map.locator('.gm-zone-selected[data-region="delt_side"]')).toHaveCount(4);
  await map.getByRole('button', { name: 'Уся група' }).click();
  await expect(map.locator('.gm-detail')).not.toContainText('Планові прямі підходи для ділянки');
  // Tap an actual region on the anatomical image, not just the list.
  const frontChest = map.locator('[data-region="chest_mid"]').first();
  await frontChest.click();
  await expect(map.locator('.gm-detail')).toContainText('Груди · середина');
  await expect(map.locator('.gm-zone-selected[data-region="chest_mid"]')).toHaveCount(2);
  expect(await overflow(page)).toBe(0);
});

test('градієнт карти прив’язаний до поточного тижня та значень кожної групи', async ({ page }) => {
  await openTab(page, 'М’язи');
  const map = page.getByRole('region', { name: 'Карта навантаження' });
  await map.getByRole('button', { name: 'Навантаження', exact: true }).click();
  const button = map.getByRole('button', { name: /^Груди ·/ });
  const color = await button.locator('i').evaluate(el => el.style.getPropertyValue('--band'));
  expect(color).toMatch(/^#[0-9a-f]{6}$/);
  expect(await map.locator('[data-muscle="chest"]').first().evaluate(el => el.style.getPropertyValue('--band'))).toBe(color);
  await button.click();
  await expect(map.locator('.gm-detail')).toContainText('Орієнтир тижня');
  await expect(map.locator('.gm-detail')).toContainText('Орієнтир найважчого тижня');
  await expect(button.locator('small')).toHaveText(/^\d+%$/);
  const colors = await map.locator('.gm-keys i').evaluateAll(nodes => nodes.map(node => node.style.getPropertyValue('--band')));
  expect(new Set(colors).size).toBeGreaterThan(2);
  expect(await map.locator('.gm-figure-labels').evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(100);
  expect(await overflow(page)).toBe(0);
});

test('анатомія виділяє лише вибрані м’язи, перемикання режиму не змінює обсяг', async ({ page }, info) => {
  await openTab(page, 'М’язи');
  const map = page.getByRole('region', { name: 'Карта навантаження' });
  await expect(map.locator('.gm-view-anatomy')).toBeVisible();
  await expect(map.locator('.gm-zone.gm-active:not([data-muscle="back"])')).toHaveCount(0);
  const groups = Object.keys(MUSCLE);
  const cards = map.locator('.gm-keys button');
  expect(await cards.count()).toBe(groups.length);
  for (const group of groups) {
    // The actual drawing tap is covered by the separate region test above.
    // Every card must highlight only its own paired anatomical regions.
    await map.getByRole('button', { name: new RegExp('^' + MUSCLE[group] + ' ·') }).click();
    await expect(map.locator('.gm-zone.gm-active:not([data-muscle="' + group + '"])')).toHaveCount(0);
    expect(await map.locator('.gm-zone.gm-active[data-muscle="' + group + '"]').count()).toBeGreaterThan(0);
    await expect(map.locator('.gm-keys button[aria-pressed="true"]')).toHaveCount(1);
  }
  const back = map.locator('.gm-keys').getByRole('button', { name: /^Спина ·/ });
  await back.click();
  await expect(map.locator('.gm-selection strong')).toHaveText('Спина');
  const orange = map.locator('.gm-zone.gm-active');
  expect(await orange.count()).toBeGreaterThan(2);
  expect(await orange.first().evaluate(el => getComputedStyle(el).stroke)).toBe('none');
  expect(await map.locator('.gm-orange-art').count()).toBe(1);
  await expect(map.locator('.gm-zone[data-muscle="chest"]').first()).toHaveClass(/gm-neutral/);
  const volume = await back.locator('b').textContent();
  await map.getByRole('button', { name: 'Навантаження', exact: true }).click();
  await expect(map.locator('.gm-view-load')).toBeVisible();
  await expect(map.locator('.gm-orange-art')).toHaveCount(0);
  await expect(back.locator('b')).toHaveText(volume);
  await expect(back).toHaveAttribute('aria-pressed', 'true');
  await map.getByRole('button', { name: 'Анатомія', exact: true }).click();
  await expect(map.locator('.gm-zone.gm-active:not([data-muscle="back"])')).toHaveCount(0);
  await expect(back.locator('b')).toHaveText(volume);
  await page.getByRole('button', { name: 'Темна тема' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await map.locator('.gm-map-panel').screenshot({path: info.outputPath('anatomy-orange.png')});
  await cards.filter({ hasText: 'Трицепс' }).click();
  await map.getByRole('button', { name: /^Трицепс · довга головка/ }).click();
  await expect(map.locator('.gm-selection-note')).toHaveText('На малюнку показано всю групу.');
  await expect(map.locator('.gm-zone.gm-active:not([data-muscle="triceps"])')).toHaveCount(0);
  expect(await overflow(page)).toBe(0);
});

test('видимі м’язи підсвічуються на обох ракурсах без дублювання обсягу', async ({ page }, info) => {
  await openTab(page, 'М’язи');
  const map = page.getByRole('region', { name: 'Карта навантаження' });
  const cards = map.locator('.gm-keys');
  await page.getByRole('button', { name: 'Темна тема' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const shared = ['back', 'delts', 'triceps', 'quads', 'calves', 'core'];
  for (const group of shared) {
    const card = cards.getByRole('button', { name: new RegExp('^' + MUSCLE[group] + ' ·') });
    const amount = await card.locator('b').textContent();
    await card.click();
    for (const view of ['front', 'rear']) {
      const active = map.locator('.gm-zone.gm-active[data-muscle="' + group + '"][data-view="' + view + '"]');
      expect(await active.count()).toBeGreaterThan(0);
    }
    await expect(map.locator('.gm-zone.gm-active:not([data-muscle="' + group + '"])')).toHaveCount(0);
    await expect(card.locator('b')).toHaveText(amount);
    await map.locator('.gm-map-panel').screenshot({ path: info.outputPath(group + '.png') });
  }
  // The illustration must not invent a surface for muscles that are hidden
  // on the opposite view.
  for (const [group, view] of [['chest','rear'], ['biceps','rear'], ['hams','front'], ['glutes','front']]) {
    await cards.getByRole('button', { name: new RegExp('^' + MUSCLE[group] + ' ·') }).click();
    await expect(map.locator('.gm-zone.gm-active[data-view="' + view + '"]')).toHaveCount(0);
  }
  await cards.getByRole('button', { name: /^Литки ·/ }).click();
  await map.getByRole('button', { name: /^Литка · камбалоподібний/ }).click();
  await expect(map.locator('.gm-selection-note')).toHaveCount(0);
  for (const view of ['front', 'rear']) {
    await expect(map.locator('.gm-zone.gm-active[data-view="' + view + '"][data-region="calf_soleus"]')).toHaveCount(2);
  }
  await expect(map.locator('.gm-zone.gm-active[data-region="calf_gastro"]')).toHaveCount(0);
  await map.getByRole('button', { name: 'Навантаження', exact: true }).click();
  const frontCalf = map.locator('[data-view="front"][data-region="calf_gastro"]').first();
  const rearCalf = map.locator('[data-view="rear"][data-region="calf_gastro"]').first();
  expect(await frontCalf.evaluate(el => el.style.getPropertyValue('--band'))).toBe(await rearCalf.evaluate(el => el.style.getPropertyValue('--band')));
  expect(await overflow(page)).toBe(0);
});
