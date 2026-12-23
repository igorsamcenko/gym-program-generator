import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReserveHelp from '../components/ReserveHelp.jsx';
import { GuidedLog } from '../components/WorkoutLog.jsx';
import { GOAL_GUIDANCE, PROGRESSION, buildPlan, rirFor } from '../engine.js';
import { reserveGoal, sessionPrescription } from '../sessionFlow.js';
import { programTextLines } from '../exportProgram.js';

const profile = (level, goal) => ({ age: 30, sex: 'm', level, goal, days: 3, place: 'gym', timeCap: 90, focus: 'balanced', priority: [], avoid: [], balance: 'steady' });

afterEach(() => vi.unstubAllGlobals());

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

  it('ціль на екрані запису збігається з планом у кожному тижні', () => {
    vi.stubGlobal('window', {});
    for (const level of ['beg', 'int', 'adv']) for (const goal of ['hyper', 'strength', 'fatloss', 'health']) {
      const plan = buildPlan(profile(level, goal));
      plan.weeks.forEach((week, weekIndex) => {
        const rows = sessionPrescription({ view: plan, weekIndex, day: 0, anchors: {} });
        rows.forEach((row, start) => {
          const html = renderToStaticMarkup(createElement(GuidedLog, { rows, logs: {}, previous: new Map(), plan, week, start, onLog() {}, onFinishStep() {} }));
          if (row.timed) { expect(html).not.toContain('tw-goal'); return; }
          const target = rirFor(row.item, week, plan);
          expect(html).toContain(`Ціль: повтори ${row.range}, <span>запас ${target}</span>`);
          expect(html.match(/is-goal/g)).toHaveLength(1);
          // Видимий текст кнопки має входити в її назву для читача екрана (WCAG 2.5.3).
          const [, label, text] = html.match(/class="is-goal" aria-label="([^"]+)">(.*?)<\/button>/);
          expect(label).toContain(`Запас ${target}, записати підхід`);
          expect(label).toContain(text.replace(/<[^>]+>/g, ''));
          expect(text.replace(/<[^>]+>/g, '')).toBe(`${target} ціль`);
        });
      });
    }
  });

  it('ціль словами правильна для нуля, одного й кількох повторів', () => {
    expect(reserveGoal(0)).toBe('Працюй до останнього чистого повтору.');
    expect(reserveGoal(1)).toBe('Зупинись за 1 повтор до відмови.');
    expect(reserveGoal(3)).toBe('Зупинись за 3 повтори до відмови.');
    expect(reserveGoal(5)).toBe('Зупинись за 5 повторів до відмови.');
  });

  it('текст для копіювання пояснює запас один раз на початку', () => {
    const plan = buildPlan(profile('int', 'hyper'));
    const lines = programTextLines({ view: plan, profile: plan.profile });
    expect(lines.filter((line) => line.includes('RIR'))).toEqual([lines[1]]);
    expect(lines[1]).toContain('Reps In Reserve, повтори в запасі');
    expect(lines.some((line) => / · запас \d/.test(line))).toBe(true);
  });
});
