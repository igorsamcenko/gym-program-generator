import { expect, it } from 'vitest';
import { protect, unprotect } from '../protectedData.js';

it('відкриває захищену копію й відхиляє інший пароль або пошкоджений файл', async () => {
  const data = { clients: [{ name: 'Тестовий профіль', history: [1, 2] }] };
  const pass = 'тестова фраза для перевірки';
  const file = await protect(data, pass);
  expect(JSON.stringify(file)).not.toContain('Тестовий профіль');
  expect(await unprotect(JSON.parse(JSON.stringify(file)), pass)).toEqual(data);
  await expect(unprotect(file, pass + '!')).rejects.toThrow('Неправильний пароль');
  await expect(unprotect({ ...file, data: file.data.slice(4) }, pass)).rejects.toThrow('пошкоджені дані');
});
