// Display-only guide. The engine still normalizes the peak week's volume;
// these values only explain the selected phase, not prescribe extra sets.
const round1 = n => Math.round(n * 10) / 10;
const clamp = n => Math.max(0, Math.min(1, n));

export function weekVolumeGuide(peakLimits, week, weeks) {
  const peak = Math.max(1e-6, ...weeks.map(w => Number(w.mult) || 1));
  const ratio = Math.max(0, Math.min(1, (Number(week.mult) || 1) / peak));
  return peakLimits.map(n => Math.max(0.1, round1(n * ratio)));
}

const blend = (a, b, t) => {
  const part = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  const components = [1, 3, 5].map(i => {
    const n = Math.round(part(a, i) + (part(b, i) - part(a, i)) * clamp(t));
    return n.toString(16).padStart(2, '0');
  });
  return '#' + components.join('');
};

// Sequential gradient within each zone; the legend still identifies the
// categories, and a precise ratio is shown as a number, not color alone.
export function mapLoad(sets, [lo, hi]) {
  const n = Math.max(0, round1(Number(sets) || 0));
  const relative = lo > 0 ? n / lo : 0;
  const percent = Math.round(relative * 100);
  if (!n) return { band: 0, color: '#89949e', percent };
  if (n < lo) return { band: 1, color: blend('#3b6fd1', '#37b4f1', relative), percent };
  if (n <= hi) return { band: 2, color: blend('#25bb62', '#75d33b', (n - lo) / Math.max(hi - lo, 0.1)), percent };
  if (n <= hi * 1.25) return { band: 3, color: blend('#ffd34b', '#f99a18', (n - hi) / Math.max(hi * 0.25, 0.1)), percent };
  return { band: 4, color: blend('#ef4654', '#c91c43', (n - hi * 1.25) / Math.max(hi * 0.35, 0.1)), percent };
}
