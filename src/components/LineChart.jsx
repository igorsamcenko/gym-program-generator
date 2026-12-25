import { useState } from 'react';

const W = 340, H = 170, LEFT = 40, RIGHT = 14, TOP = 14, BOTTOM = 26;
const comma = (value) => String(value).replace('.', ',');
const short = (at) => new Date(at).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
const full = (at) => new Date(at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });

// Круглі поділки: 1, 2 або 5 на степінь десяти.
function ticks(min, max) {
  const raw = Math.max(max - min, 1) / 3, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= raw);
  const from = Math.max(0, Math.floor(min / step) * step), list = [from];
  while (list.at(-1) < max) list.push(Math.round((list.at(-1) + step) * 100) / 100);
  if (list.length < 2) list.push(from + step);
  return list;
}

// Один показник у часі. Торкнися графіка або рухайся стрілками, щоб прочитати точку.
export default function LineChart({ points, label, unit, describe = () => '' }) {
  const [picked, setPicked] = useState(null);
  const values = points.map((point) => point.value), scale = ticks(Math.min(...values), Math.max(...values));
  const times = points.map((point) => Date.parse(point.at)), start = times[0], span = times.at(-1) - start;
  const x = (index) => (span ? LEFT + (times[index] - start) / span * (W - LEFT - RIGHT) : (LEFT + W - RIGHT) / 2);
  const y = (value) => TOP + (scale.at(-1) - value) / (scale.at(-1) - scale[0]) * (H - TOP - BOTTOM);
  const at = Math.min(picked ?? points.length - 1, points.length - 1), point = points[at];
  const nearest = (event) => {
    const box = event.currentTarget.getBoundingClientRect(), place = (event.clientX - box.left) / box.width * W;
    setPicked(points.reduce((best, _, index) => (Math.abs(x(index) - place) < Math.abs(x(best) - place) ? index : best), 0));
  };
  const key = (event) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setPicked(Math.max(0, Math.min(points.length - 1, at + move)));
  };
  return <div className="tw-chart">
    <p className="tw-chart-now" aria-live="polite"><b>{comma(point.value)} {unit}</b> <span>{full(point.at)}{describe(point) ? ' · ' + describe(point) : ''}</span></p>
    {points.length < 2 ? <p className="tk-hint">Графік з’явиться після другого запису.</p> : <svg viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={at}
      aria-valuetext={`${full(point.at)}: ${comma(point.value)} ${unit}`} onPointerDown={nearest} onPointerMove={nearest} onKeyDown={key}>
      {scale.map((value) => <g key={value}><line className="is-grid" x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} />
        <text x={LEFT - 6} y={y(value) + 4} textAnchor="end">{comma(value)}</text></g>)}
      <text x={points.length > 1 ? LEFT : x(0)} y={H - 6} textAnchor={points.length > 1 ? 'start' : 'middle'}>{short(points[0].at)}</text>
      {points.length > 1 && <text x={W - RIGHT} y={H - 6} textAnchor="end">{short(points.at(-1).at)}</text>}
      <line className="is-cursor" x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} />
      <polyline points={points.map((item, index) => `${x(index)},${y(item.value)}`).join(' ')} />
      {(points.length <= 20 ? points : [points.at(-1)]).map((item) => <circle key={item.id || item.at} cx={x(points.indexOf(item))} cy={y(item.value)} r="4" />)}
      <circle className="is-picked" cx={x(at)} cy={y(point.value)} r="6" />
    </svg>}
  </div>;
}
