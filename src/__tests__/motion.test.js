import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EX } from '../data/exercises.js';
import { motionFor } from '../data/motion.js';

const STATIC = ['plank', 'side_plank', 'wall_sit'];
// Поки є лише схематичний малюнок: ролик зʼявиться разом із фото.
const NO_PHOTO = ['ab_wheel', 'band_leg_ext', 'band_row_chair', 'bottle_lat_raise', 'chinup', 'crunch', 'dips'];
// Дві пози на малюнку не збігаються, тому рух неприродний: потрібне нове фото.
const MISMATCHED = ['band_straight_arm', 'bw_rear_raise', 'db_pullover', 'db_seated_calf', 'db_skull', 'slider_curl', 'straight_arm', 'vgrip_pulldown'];

describe('рух вправ', () => {
  it('має ролик для кожної вправи, крім статичних і вправ без фото', () => {
    expect(EX.filter((ex) => !motionFor(ex.media.src)).map((ex) => ex.id).sort()).toEqual([...STATIC, ...NO_PHOTO, ...MISMATCHED].sort());
  });
  it('кожен ролик є у форматі MP4 і важить не більше 200 КБ', () => {
    const files = new Set(EX.map((ex) => motionFor(ex.media.src)).filter(Boolean));
    for (const file of files) {
      expect(existsSync(`public/${file}`), file).toBe(true);
      expect(readFileSync(`public/${file}`).toString('latin1', 4, 8), file).toBe('ftyp');
      expect(statSync(`public/${file}`).size, file).toBeLessThan(200 * 1024);
    }
    expect(readdirSync('public/exercise-motion')).toHaveLength(files.size);
  });
  it('не потрапляє в попередній кеш PWA', () => {
    expect(/globPatterns: \[(.+)\]/.exec(readFileSync('vite.config.js', 'utf8'))[1]).not.toMatch(/mp4/);
  });
});
