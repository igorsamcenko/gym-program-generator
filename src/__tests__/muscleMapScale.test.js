import { describe, expect, it } from 'vitest';
import { mapLoad, weekVolumeGuide } from '../muscleMapScale.js';

describe('шкала анатомічної карти', () => {
  const weeks = [{ mult: 1 }, { mult: 1.15 }, { mult: 0.5, deload: true }];
  it('масштабує лише індикатор за фазою і повертає максимум у піку', () => {
    expect(weekVolumeGuide([12, 20], weeks[0], weeks)).toEqual([10.4, 17.4]);
    expect(weekVolumeGuide([12, 20], weeks[1], weeks)).toEqual([12, 20]);
    expect(weekVolumeGuide([12, 20], weeks[2], weeks)).toEqual([5.2, 8.7]);
  });
  it('відрізняє низькі значення замість одного тону', () => {
    const near = mapLoad(10.1, weekVolumeGuide([12, 20], weeks[0], weeks));
    const low = mapLoad(2, weekVolumeGuide([7, 12], weeks[0], weeks));
    expect(near.band).toBe(1);
    expect(low.band).toBe(1);
    expect(near.percent).toBe(97);
    expect(low.percent).toBe(33);
    expect(near.color).not.toBe(low.color);
  });
  it('позначає точні межі, порожній план та перевищення', () => {
    const limits = [8, 16];
    expect(mapLoad(0, limits)).toEqual({ band: 0, color: '#89949e', percent: 0 });
    expect(mapLoad(8, limits).band).toBe(2);
    expect(mapLoad(16, limits).band).toBe(2);
    expect(mapLoad(20, limits).band).toBe(3);
    expect(mapLoad(20.1, limits).band).toBe(4);
  });
});
