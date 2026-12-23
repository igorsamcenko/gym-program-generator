import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReserveHelp from '../components/ReserveHelp.jsx';
import { GOAL_GUIDANCE, PROGRESSION, buildPlan } from '../engine.js';
import { programTextLines } from '../exportProgram.js';

const profile = (level, goal) => ({ age: 30, sex: 'm', level, goal, days: 3, place: 'gym', timeCap: 90, focus: 'balanced', priority: [], avoid: [], balance: 'steady' });

describe('пояснення запасу повторів', () => {
  it('дає повну назву, приклад, нуль і спосіб прикинути', () => {
    const html = renderToStaticMarkup(createElement(ReserveHelp));
    ['RIR (Reps In Reserve, повтори в запасі)', 'Приклад:', 'Запас 0:', 'Число в плані:', 'Як прикинути:'].forEach((text) => expect(html).toContain(text));
  });

  it('тижні й поради не показують голої абревіатури RIR', () => {
    for (const level of ['beg', 'int', 'adv']) for (const goal of ['hyper', 'strength', 'fatloss', 'health']) {
      const plan = buildPlan(profile(level, goal));
      plan.weeks.forEach((week) => expect(week.tag + ' ' + week.note).not.toContain('RIR'));
    }
    expect(Object.values({ ...GOAL_GUIDANCE, ...PROGRESSION }).join(' ')).not.toContain('RIR');
  });

  it('текст для копіювання пояснює запас один раз на початку', () => {
    const plan = buildPlan(profile('int', 'hyper'));
    const lines = programTextLines({ view: plan, profile: plan.profile });
    expect(lines.filter((line) => line.includes('RIR'))).toEqual([lines[1]]);
    expect(lines[1]).toContain('Reps In Reserve, повтори в запасі');
    expect(lines.some((line) => / · запас \d/.test(line))).toBe(true);
  });
});
