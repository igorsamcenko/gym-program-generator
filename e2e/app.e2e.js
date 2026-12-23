import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { answerScreening, completeForm, compose, createProgram, finishByList, next, openClient, openTab, overflow, pick, savedState, shareLink } from './helpers.js';

const BLOCK = 'Тренувальний блок · що вищий стовпчик, то більше підходів';
const NOTICE = 'Спершу дай відповіді на запитання про здоров’я';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('не показує медичне попередження до відповіді на скринінг', async ({ page }) => {
  await expect(page.getByText('Потрібна консультація лікаря')).toHaveCount(0);
  await page.locator('#tk-age').fill('39');
  await next(page);
  await pick(page, 'Тривалість тренування', '75 хв');
  await next(page);
  await next(page);
  await expect(page.getByText('Потрібна консультація лікаря')).toHaveCount(0);
  await expect(page.getByText(/Дай відповідь на всі чотири запитання/)).toBeVisible();
});

test('симптоми або невизначена відповідь не дають скласти програму', async ({ page }) => {
  await completeForm(page);
  await expect(page.getByRole('button', { name: 'Скласти програму' })).toBeEnabled();
  for (const [group, answer] of [['Симптоми', 'Так'], ['Відомі захворювання', 'Так'], ['Відомі захворювання', 'Не знаю']]) {
    await answerScreening(page);
    await pick(page, group, answer);
    await expect(page.getByText('Потрібна консультація лікаря')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Спершу порадься з лікарем' })).toBeDisabled();
  }
});

test('вимагає обрати тривалість перед генерацією', async ({ page }) => {
  await page.locator('#tk-age').fill('39');
  await next(page);
  await expect(page.getByRole('button', { name: 'Обери тривалість тренування' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Готовність', exact: true })).toBeDisabled();
  await pick(page, 'Тривалість тренування', '60 хв');
  await next(page);
  await next(page);
  await answerScreening(page);
  await expect(page.getByRole('button', { name: 'Скласти програму' })).toBeEnabled();
});

test('створює програму після завершення скринінгу', async ({ page }) => {
  await expect(page.getByText('Мої параметри · крок 1 з 4')).toBeVisible();
  await createProgram(page);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);
  await openTab(page, 'Програма');
  await expect(page.getByText(BLOCK)).toBeVisible();
  await expect(page.getByRole('heading', { name: /Прогрес з’явиться після першого тренування/ })).toHaveCount(0);
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: /Прогрес з’явиться після першого тренування/ })).toBeVisible();
});

test('режим здоров’я містить повний тижневий план і трекери', async ({ page }) => {
  await createProgram(page, { goal: 'Здоров’я' });
  await expect(page.getByLabel('Помірна активність, хв')).toBeHidden();
  await page.getByText('План здоров’я на тиждень').click();
  await expect(page.getByRole('heading', { name: 'Сила, аеробна активність, баланс і рухливість' })).toBeVisible();
  await expect(page.getByText('150–300 хв помірної або 75–150 хв високої інтенсивності')).toBeVisible();
  await expect(page.getByLabel('Помірна активність, хв')).toBeVisible();
});

test('зберігає завершену сесію, показує її в трендах і дає виправити без дубля', async ({ page }) => {
  await createProgram(page);
  await finishByList(page, '0');
  await expect(page.getByText(/Впиши повтори хоча б в одному підході/)).toBeVisible();
  await page.getByLabel('Повтори', { exact: true }).first().fill('8');
  await page.getByRole('button', { name: 'Завершити й зберегти тренування' }).click();
  await expect(page.getByText('Тренування додано до історії')).toBeVisible();
  await expect(page.getByText('Тренування записано. Його можна відкрити й виправити.')).toBeVisible();
  await page.getByRole('button', { name: 'Записати всі підходи' }).click();
  await page.getByLabel('Повтори', { exact: true }).first().fill('11');
  await page.getByRole('button', { name: 'Зберегти зміни' }).click();
  await expect.poll(async () => (await savedState(page)).history.map((session) => session.exercises[0].sets[0].reps)).toEqual([11]);
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
});

test('записує підходи по одній вправі натисканням запасу', async ({ page }) => {
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  await expect(page.locator('.tw-set.is-planned').first()).toBeVisible();
  const planned = await page.locator('.tw-sets > li').count();
  await page.getByRole('textbox', { name: /^Вага, / }).fill('32,5');
  await page.getByRole('textbox', { name: 'Повтори', exact: true }).fill('9');
  await page.getByRole('button', { name: 'Запас 2, записати підхід' }).click();
  await expect(page.getByRole('button', { name: 'Виправити підхід 1' })).toContainText('32,5');
  await expect(page.getByRole('textbox', { name: /^Вага, / })).toHaveValue('32,5');
  for (let index = 1; index < planned; index += 1) await page.getByRole('button', { name: 'Запас 1, записати підхід' }).click();
  await expect(page.locator('.tw-set.is-planned')).toHaveCount(0);
  await page.getByRole('button', { name: 'Виправити підхід 1' }).click();
  await page.getByRole('textbox', { name: 'Повтори', exact: true }).fill('7');
  await page.getByRole('button', { name: 'Запас 0, записати підхід' }).click();
  await expect.poll(async () => Object.values((await savedState(page)).journal)[0]).toMatchObject({ done: true, sets: expect.arrayContaining([{ weight: 32.5, reps: 7, rir: 0 }]) });
  // Під час тренування перезавантаження повертає одразу до людини, а не до списку.
  await page.reload();
  await expect(page.getByRole('button', { name: new RegExp(`Продовжити, ${planned} з `) })).toBeVisible();
});

test('пояснює запас повторів одним дотиком і не заважає записати підхід', async ({ page }) => {
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  const term = page.getByRole('button', { name: 'Запас: що це' });
  await term.click();
  await expect(page.locator('.tw-reserve-panel')).toContainText('Reps In Reserve, повтори в запасі');
  await term.click();
  await expect(page.locator('.tw-reserve-panel')).toHaveCount(0);
  await page.locator('.tw-reserve-help summary').click();
  await expect(page.locator('.tw-reserve-help')).toContainText('Запас 0:');
  await page.getByRole('textbox', { name: /^Вага, / }).fill('20');
  await page.getByRole('button', { name: 'Запас 2, записати підхід' }).click();
  await expect(page.getByRole('button', { name: 'Виправити підхід 1' })).toContainText('запас 2');
  await page.getByRole('button', { name: 'Скасувати запис' }).click();
  await expect(page.getByRole('button', { name: 'Виправити підхід 1' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  await expect(page.getByRole('progressbar', { name: 'Записано підходів' })).toHaveAttribute('value', '0');
});

test('показує ціль запасу перед питанням і дає записати інше число', async ({ page }) => {
  await createProgram(page);
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  const target = Number(await page.locator('.tw-stage dd.is-rir').innerText());
  await expect(page.locator('.tw-goal')).toContainText(`запас ${target}`);
  await expect(page.locator('.tw-reserve button.is-goal')).toHaveCount(1);
  await expect(page.locator('.tw-reserve button.is-goal')).toHaveAccessibleName(`Запас ${target}, записати підхід, ${target} ціль`);
  const goal = await page.locator('.tw-goal').boundingBox(), question = await page.locator('.tw-reserve').boundingBox();
  expect(goal.y).toBeLessThan(question.y);
  await page.getByRole('textbox', { name: /^Вага, / }).fill('20');
  await page.getByRole('button', { name: 'Запас 0, записати підхід' }).click();
  await expect(page.getByRole('button', { name: 'Виправити підхід 1' })).toContainText('запас 0');
});

test('прив’язує корекцію до фактично розпочатої сесії та скасовує з джерелом', async ({ page }) => {
  await createProgram(page);
  await pick(page, 'Готовність до тренування', '2');
  await finishByList(page);
  await openTab(page, 'Профіль');
  await expect(page.getByText(/Чекає на наступне тренування/)).toBeVisible();

  await openTab(page, 'Сьогодні');
  await page.locator('.tk-day').nth(1).click();
  await expect(page.getByText('Це тренування полегшено')).toHaveCount(0);
  await page.getByRole('button', { name: 'Записати всі підходи' }).click();
  await page.getByLabel('Повтори', { exact: true }).first().fill('8');
  await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  await expect(page.getByText('Це тренування полегшено')).toBeVisible();

  await openTab(page, 'Прогрес');
  await page.locator('.tk-history-list summary').click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Видалити помилковий запис' }).click();
  await openTab(page, 'Сьогодні');
  await expect(page.getByText('Це тренування полегшено')).toHaveCount(0);
});

test('спільне посилання не обходить особистий скринінг', async ({ page }) => {
  await page.goto(shareLink({ version: 5, profile: { age: 31 }, anchors: {}, swaps: {}, built: true }));
  await page.reload();
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByText(BLOCK)).toHaveCount(0);
  await completeForm(page);
  await compose(page);
  await openTab(page, 'Програма');
  await expect(page.getByText(BLOCK)).toBeVisible();
});

test('пошкоджене або відхилене посилання зберігає локальний журнал', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await finishByList(page, '9');
  await expect(page.getByText('Тренування записано. Його можна відкрити й виправити.')).toBeVisible();
  for (const link of ['./#p=invalid!', shareLink({ profile: { age: 30 } })]) {
    if (!link.endsWith('invalid!')) page.once('dialog', (dialog) => dialog.dismiss());
    await page.goto(link);
    await page.reload();
    await openClient(page, 'Клієнт А');
    await openTab(page, 'Прогрес');
    await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
    await openTab(page, 'Сьогодні');
    await page.locator('.tk-day').first().click();
    await page.getByRole('button', { name: 'Записати всі підходи' }).click();
    await expect(page.getByLabel('Повтори', { exact: true }).first()).toHaveValue('9');
  }
});

test('прийняте посилання додає програму й не чіпає наявних людей', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await finishByList(page);
  await expect(page.getByText('Тренування записано. Його можна відкрити й виправити.')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.goto(shareLink({ profile: { age: 30 } }));
  await page.reload();
  await expect(page.getByText(NOTICE)).toBeVisible();
  await page.getByRole('button', { name: '← Усі клієнти' }).click();
  await openClient(page, 'Клієнт А');
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
});

test('записи клієнта лишаються після перемикання без окремого збереження', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await finishByList(page, '9');
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  await page.getByRole('button', { name: 'Новий клієнт' }).click();
  await expect(page.locator('#tk-age')).toHaveValue('');
  await createProgram(page, { name: 'Клієнт Б', age: '45' });
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: /Прогрес з’явиться/ })).toBeVisible();
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  await page.reload();
  await expect(page.locator('.tw-client')).toHaveCount(2);
  await openClient(page, 'Клієнт А');
  await openTab(page, 'Прогрес');
  await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
});

test('перший запуск порожній: без чужих людей, програм і записів', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Для кого складаємо програму?' })).toBeVisible();
  await expect(page.locator('#tk-age')).toHaveValue('');
  await expect(page.getByLabel('Ім’я або код клієнта')).toHaveCount(0);
  await page.getByText('Для клієнта', { exact: true }).click();
  await expect(page.getByLabel('Ім’я або код клієнта')).toHaveValue('');
  await expect(page.locator('.tw-client')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Розділи', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await savedState(page))?.clients).toEqual([]);
  expect(await savedState(page)).toMatchObject({ built: false, clientName: '', history: [], journal: {}, anchors: {} });
  // Перша створена людина - єдина у списку.
  await createProgram(page, { name: 'Мій перший клієнт' });
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  await expect(page.locator('.tw-client b')).toHaveText(['Мій перший клієнт']);
});

test('дані старого формату відкриваються без втрат', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    const session = (id, reps) => ({ id, completedAt: '2026-12-01T10:00:00.000Z', week: 1, day: 1, dayName: 'Фулбоді A', goal: 'hyper',
      exercises: [{ exerciseId: 'goblet', name: 'Гоблет', sets: [{ weight: 20, reps, rir: 2 }] }] });
    const person = (age, reps) => ({ version: 8, profile: { age, level: 'beg', days: 3, timeCap: 60 }, anchors: { goblet: { weight: 20, reps, rir: 2 } }, swaps: {},
      journal: { 'session:0:0': { done: true } }, history: [session('s' + age, reps)], built: true });
    const legacy = JSON.stringify({ ...person(30, 8), personal: false, clientName: 'Клієнт А',
      clients: [{ id: 'a', name: 'Клієнт А', savedAt: '2026-12-01T11:00:00.000Z', state: person(30, 8) }, { id: 'b', name: 'Клієнт Б', savedAt: '2026-12-01T11:00:00.000Z', state: person(45, 10) }] });
    await page.addInitScript((value) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tk-state', value); sessionStorage.setItem('seeded', '1'); } }, legacy);
    await page.goto('./');
    await expect(page.locator('.tw-client b')).toHaveText(['Клієнт А', 'Клієнт Б']);
    for (const name of ['Клієнт А', 'Клієнт Б']) {
      await openClient(page, name);
      await openTab(page, 'Прогрес');
      await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
      await page.getByRole('button', { name: 'Усі клієнти' }).click();
    }
    const state = await savedState(page);
    expect(state.clients.map((client) => client.state.anchors.goblet.reps)).toEqual([8, 10]);
  } finally {
    await context.close();
  }
});

test('звіт клієнта потрапляє в журнал саме цього клієнта й не дублюється', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await expect.poll(async () => (await savedState(page))?.clients?.length).toBe(1);
  const { clientId } = await savedState(page);
  const report = { v: 1, kind: 'training-report', ref: clientId, sessions: [{
    id: 'r1', completedAt: '2026-12-20T10:00:00.000Z', week: 1, day: 1, dayName: 'Фулбоді A', goal: 'hyper',
    exercises: [{ exerciseId: 'goblet', name: 'Гоблет', sets: [{ weight: 20, reps: 8, rir: 2 }] }],
  }] };
  for (const message of ['Звіт додано: Клієнт А', 'Цей звіт уже є в журналі']) {
    await page.goto(shareLink(report, '#r='));
    await expect(page.getByRole('heading', { name: 'Звіт про тренування' })).toBeVisible();
    await expect(page.getByLabel('До чийого журналу додати')).toHaveValue(clientId);
    await page.getByRole('button', { name: 'Додати до журналу' }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole('heading', { name: '1 завершене тренування' })).toBeVisible();
  }
});

test('відновлює ручну заміну після імпорту, перезавантаження й скринінгу', async ({ page }, testInfo) => {
  await createProgram(page);
  await openTab(page, 'Програма');
  await page.getByRole('button', { name: 'Замінити', exact: true }).first().click();
  const alternative = page.locator('.tk-swap button').first();
  const name = await alternative.innerText();
  await alternative.click();
  await openTab(page, 'Профіль');
  const download = page.waitForEvent('download');
  await page.getByText('Звичайний JSON без шифрування').click();
  await page.getByRole('button', { name: 'Зберегти резервну копію' }).click();
  const path = testInfo.outputPath('backup.json');
  await (await download).saveAs(path);
  await page.getByLabel('Імпорт резервної копії').setInputFiles(path);
  const notice = page.getByText(NOTICE);
  await expect(notice).toBeVisible();
  await page.reload();
  await expect(notice).toBeVisible();
  await completeForm(page, { duration: null });
  await compose(page);
  await openTab(page, 'Програма');
  await expect(page.locator('.tk-exname').filter({ hasText: name }).first()).toBeVisible();
});

test('тренер може додати власну вправу і редагувати призначення', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await expect(page.locator('.tw-bar-title')).toContainText('Клієнт А');
  await openTab(page, 'Програма');
  await page.getByText('Інструменти тренера', { exact: true }).click();
  await page.getByText('Додати власну вправу', { exact: true }).click();
  await page.getByLabel('Назва').fill('Контрольна тяга тренера');
  await page.getByRole('button', { name: 'Додати до програми' }).click();
  await expect(page.locator('.tk-exname').filter({ hasText: 'Контрольна тяга тренера' })).toBeVisible();
  await page.getByRole('button', { name: 'Змінити підходи й вагу' }).first().click();
  const editor = page.locator('.tk-coach-editor').first();
  const reps = editor.getByLabel('Повтори', { exact: true });
  await reps.pressSequentially('8-12');
  await reps.press('Tab');
  await expect(reps).toHaveValue('8–12');
  const tempo = editor.getByLabel('Темп', { exact: true });
  await tempo.pressSequentially('2-1-X');
  await tempo.press('Tab');
  await expect(tempo).toHaveValue('2-1-X');
  await expect(page.getByText('Скинути ручні правки')).toBeVisible();
  await expect(page.getByText('Фіксувати підходи в усі тижні')).toHaveCount(0);
  await page.getByLabel('Базові підходи').first().fill('4');
  await expect(page.getByText('Фіксувати підходи в усі тижні')).toBeVisible();
  await expect(page.getByLabel('Крок доступної ваги, кг').first()).toBeVisible();
  await page.getByText('Історія змін програми', { exact: true }).click();
  await expect(page.getByText(/Точна різниця/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Відновити цю версію' }).first()).toBeVisible();
});


test('зберігає стан у IndexedDB і відновлює після перезавантаження', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт А' });
  await expect.poll(async () => (await savedState(page))?.version).toBe(8);
  await page.reload();
  await openClient(page, 'Клієнт А');
  await openTab(page, 'Програма');
  await expect(page.getByText(BLOCK)).toBeVisible();
});

test('зберігає старий запис, якщо міграцію перервано після успішного put', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    const legacy = JSON.stringify({ profile: { age: 41 }, built: false });
    await page.addInitScript((saved) => {
      localStorage.setItem('tk-state', saved);
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args);
        request.addEventListener('success', () => this.transaction.abort());
        return request;
      };
    }, legacy);
    await page.goto('./');
    await expect(page.getByText('Не вдалося прочитати збережену програму')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('tk-state'))).toBe(legacy);
  } finally {
    await context.close();
  }
});
async function expectNoSeriousA11yIssues(page) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact));
  expect(serious, serious.map((item) => item.id + ': ' + item.help).join('\n')).toEqual([]);
}

test('немає критичних або серйозних порушень доступності', async ({ page }) => {
  await completeForm(page, { name: 'Клієнт А' });
  await expectNoSeriousA11yIssues(page);
  await compose(page);
  await expectNoSeriousA11yIssues(page);
  await page.getByRole('button', { name: 'Пропустити', exact: true }).click();
  for (const name of ['Сьогодні', 'Програма', 'Прогрес', 'Профіль']) {
    await openTab(page, name);
    await expectNoSeriousA11yIssues(page);
  }
  await openTab(page, 'Сьогодні');
  await page.getByRole('button', { name: 'Почати тренування' }).click();
  await page.getByRole('button', { name: 'Запас 2, записати підхід' }).click();
  await expectNoSeriousA11yIssues(page);
  await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  await expectNoSeriousA11yIssues(page);
});

test('мобільний екран не має горизонтального переповнення', async ({ page }) => {
  await createProgram(page, { name: 'Клієнт з дуже довгим кодом для перевірки ширини' });
  for (const name of ['Сьогодні', 'Програма', 'Прогрес', 'Профіль']) {
    await openTab(page, name);
    expect(await overflow(page), name).toBeLessThanOrEqual(1);
  }
  await openTab(page, 'Сьогодні');
  for (const name of ['Почати тренування', 'Записати всі підходи']) {
    await page.getByRole('button', { name }).click();
    expect(await overflow(page), name).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  }
  await page.getByRole('button', { name: 'Усі клієнти' }).click();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test('інструктор експортує програму без відкриття або заповнення журналу', async ({ page }, testInfo) => {
  await createProgram(page);
  await openTab(page, 'Програма');
  await expect(page.locator('.tk-exercise-log')).toHaveCount(0);
  const exerciseName = (await page.locator('.tk-exname').first().innerText()).trim();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Експорт у Excel', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  await download.saveAs(testInfo.outputPath('instructor-program.xlsx'));
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(testInfo.outputPath('instructor-program.xlsx'));
  const rows = [];
  workbook.worksheets.forEach((sheet) => sheet.eachRow((row) => rows.push(row.values)));
  expect(JSON.stringify(rows)).toContain(exerciseName);
  await expect(page.locator('.tk-exercise-log')).toHaveCount(0);
});

test('полегшення на сьогодні можна скасувати до запису, воно зберігається лише для вибраного дня', async ({ page }) => {
  await page.getByText('Для себе', { exact: true }).click();
  await createProgram(page);
  const bar = page.getByRole('progressbar', { name: 'Записано підходів' });
  const planned = await bar.getAttribute('max');
  const apply = page.getByRole('button', { name: 'Полегшити сьогоднішнє тренування' });
  const undo = page.getByRole('button', { name: 'Повернути початковий план' });
  await pick(page, 'Готовність до тренування', '2');
  await expect(apply).toBeVisible();
  await expect(bar).toHaveAttribute('max', planned);
  const preview = await page.locator('.tw-light-option > div').first().innerText();
  await apply.click();
  await expect(page.locator('.tk-adaptation')).toContainText(preview);
  const reduced = await bar.getAttribute('max');
  expect(Number(reduced)).toBeLessThan(Number(planned));
  await undo.click();
  await expect(bar).toHaveAttribute('max', planned);
  await apply.click();
  await page.locator('.tk-day').nth(1).click();
  await expect(undo).toHaveCount(0);
  await page.locator('.tk-day').first().click();
  await expect(bar).toHaveAttribute('max', reduced);
  await page.getByRole('button', { name: 'Записати всі підходи' }).click();
  await page.getByLabel('Повтори', { exact: true }).first().fill('8');
  await page.getByRole('button', { name: 'Вийти з журналу' }).click();
  await expect(undo).toHaveCount(0);
  await page.reload();
  await expect(bar).toHaveAttribute('max', reduced);
  await expect(bar).toHaveAttribute('value', '1');
  await expect(undo).toHaveCount(0);
  expect(await overflow(page)).toBe(0);
  await finishByList(page);
  await expect.poll(async () => (await savedState(page)).journal['session:0:0'].light).toBe(true);
});
