import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Wizard from '../components/Questionnaire.jsx';
import { DEFAULT_PROFILE } from '../engine.js';

const render = (overrides = {}) => renderToStaticMarkup(createElement(Wizard, {
  p: { ...DEFAULT_PROFILE, ...overrides }, set: () => {}, onBuild: () => {}, personal: true, ageConfirmed: true, confirmAge: () => {},
}));
const formatField = (html) => html.slice(html.indexOf('aria-label="Формат тренувань"'), html.indexOf('Дні тижня'));

describe('вибір формату тренувань на кроці «Розклад»', () => {
  it('стоїть між кількістю днів і днями тижня, поза згорнутим блоком', () => {
    const html = render();
    const order = ['Днів на тиждень', 'aria-label="Формат тренувань"', 'Дні тижня', 'Розкладка днів<small>', 'Налаштувати дні вручну'].map((text) => html.indexOf(text));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html.split('aria-label="Формат тренувань"')).toHaveLength(2);
  });

  it('пропонує фулбоді до 4 днів, а спліт від 3', () => {
    [[2, true, false], [3, true, true], [4, true, true], [5, false, true], [6, false, true]].forEach(([days, fullbody, split]) => {
      const field = formatField(render({ days }));
      expect(field.includes('>Фулбоді</button>'), `фулбоді, ${days}`).toBe(fullbody);
      expect(field.includes('>Спліт</button>'), `спліт, ${days}`).toBe(split);
    });
  });

  it('збережений профіль показує свій формат', () => {
    expect(formatField(render({ days: 4, programStyle: 'split' }))).toContain('aria-pressed="true">Спліт</button>');
  });

  it('у ручній розкладці жоден формат не позначено, а підказка пояснює, що діє', () => {
    const html = render({ mode: 'custom', programStyle: 'split', customDays: [{ groups: ['chest'] }, { groups: [] }, { groups: [] }] });
    const field = formatField(html);
    expect(field).not.toContain('aria-pressed="true"');
    expect(field).toContain('Зараз групи по днях налаштовано вручну');
    expect(html).toContain('<details class="tw-fold" open=""><summary>Розкладка днів<small>дні вручну</small>');
  });
});
