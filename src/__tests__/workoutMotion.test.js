import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_PROFILE } from '../appState.js';
import { programView } from '../clientStore.js';
import { GuidedLog } from '../components/WorkoutLog.jsx';
import { EX } from '../data/exercises.js';
import { sessionPrescription } from '../sessionFlow.js';

const STATIC = ['plank', 'side_plank', 'wall_sit'];
const view = programView({ profile: { ...START_PROFILE, age: 30, timeCap: 60 }, built: true });

// Малює справжній екран тренування для кожної вправи каталогу.
function screens(reduced) {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) });
  const template = view.days[0].items[0];
  const plan = { ...view, days: [{ ...view.days[0], items: EX.map((ex) => ({ ...template, ex })) }] };
  const rows = sessionPrescription({ view: plan, weekIndex: 0, day: 0, anchors: {} });
  return EX.map((ex, start) => ({ ex, html: renderToStaticMarkup(createElement(GuidedLog,
    { rows, start, logs: {}, previous: new Map(), plan, week: view.weeks[0], onLog() {}, onFinishStep() {} })) }));
}
afterEach(() => vi.unstubAllGlobals());

describe('рух на екрані тренування', () => {
  it('ролик одразу на екрані для кожної вправи, крім статичних', () => {
    for (const { ex, html } of screens(false)) {
      expect(html, ex.id).toContain(`${ex.media.src}"`);
      if (STATIC.includes(ex.id)) expect(html, ex.id).not.toContain('<video');
      else expect(html, ex.id).toContain(`${ex.media.src.replace('media', 'motion').replace('.webp', '.mp4')}"`);
    }
  });
  it('з вимкненими анімаціями лишається малюнок', () => {
    for (const { ex, html } of screens(true)) {
      expect(html, ex.id).toContain(`${ex.media.src}"`);
      expect(html, ex.id).not.toContain('<video');
    }
  });
});
