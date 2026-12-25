// Експорт програми: книга Excel і текст для копіювання. Чиста логіка без стану React.
import { RESERVE_FULL, REGION, MUSCLE, UNI_SIDE, plural, uniLabel, WEEKDAYS, LEVEL_LABEL, GOAL_LABEL } from './data/labels.js';
import { isHeavy, loadFor, setsFor, repsFor, rirFor, weeklyVolume, frequency, targetFor } from './engine.js';

const RESERVE_NOTE = `${RESERVE_FULL} показує, скільки ще повторів із правильною технікою вийшло б до відмови. Запас 2: зупинись за 2 повтори до відмови. Запас 0: працюй до останнього чистого повтору.`;

const pairName = (day, index) => day.items.find((item, at) => at !== index && item.pair && item.pair === day.items[index].pair)?.ex.n;

export function programTextLines({ view, profile }) {
  const weeks = view.weeks;
  const out = [`Тренувальний блок ${weeks.length} тижнів · ${LEVEL_LABEL[profile.level]} · ${profile.age} р. · ${GOAL_LABEL[profile.goal]} · ${profile.days} ${plural(profile.days, 'день', 'дні', 'днів')} на тиждень`, RESERVE_NOTE];
  weeks.forEach((w, wi) => {
    out.push('', `ТИЖДЕНЬ ${wi + 1} — ${w.tag} · запас: базові вправи ${w.rb}, ізоляція ${w.ri} · темп ${w.tempo}`);
    view.days.forEach((d, di) => {
      out.push(`  ${d.name}`);
      d.items.forEach((it, i) => {
        const h = isHeavy(di, i, w, view);
        out.push(`   ${i + 1}. ${it.ex.n} — ${setsFor(it, w, view, h)} × ${repsFor(it, profile.goal, w, h, view)}${uniLabel(it.ex) ? ' ' + uniLabel(it.ex) : ''}${it.ex.u === 'time' ? '' : ' · запас ' + rirFor(it, w, view)}${h ? ' · ВАЖКИЙ БЛОК' : ''}${pairName(d, i) ? ` · у парі з вправою «${pairName(d, i)}»` : ''}`);
      });
    });
  });
  return out;
}

export async function downloadProgramXlsx({ view, profile, anchors }) {
  const weeks = view.weeks;
  // ExcelJS важить понад 900 КБ у стисненому вигляді — підвантажуємо лише
  // тим, хто реально натиснув «Експорт», а не всім при кожному відкритті сторінки.
  const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js');
  const wb = new ExcelJS.Workbook();
  const addSheet = (name, rows) => {
    const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, '-').slice(0, 31));
    rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((col) => {
      let max = 8;
      col.eachCell({ includeEmpty: true }, (cell) => { max = Math.max(max, String(cell.value ?? '').length); });
      col.width = Math.min(60, max + 2);
    });
    ws.getRow(1).font = { bold: true };
    return ws;
  };

  const per = [['Тиждень', 'Фаза', 'Обсяг', 'Запас у базових вправах', 'Запас в ізоляції', 'Темп', '% від робочої ваги', 'Що робити']];
  weeks.forEach((w, i) => per.push([i + 1, w.tag, Math.round(w.mult * 100) + ' %', w.rb, w.ri, w.tempo, Math.round(w.load * 100) + ' %', w.note]));
  addSheet('Періодизація', per);

  view.days.forEach((d, di) => {
    const rows = [['№', 'Вправа', 'Ділянка м’яза', 'Тип', 'На кожну', ...weeks.map((w, i) => 'Тиждень ' + (i + 1))]];
    d.items.forEach((it, i) => {
      rows.push([i + 1, it.ex.n + (pairName(d, i) ? ` (у парі: ${pairName(d, i)})` : ''), REGION[it.ex.rg], it.ex.t === 'comp' ? 'базова' : 'ізоляція', uniLabel(it.ex) ? (UNI_SIDE[it.ex.p] || 'сторону') : '—',
        ...weeks.map((w) => {
          const h = isHeavy(di, i, w, view);
          const kg = loadFor(it, w, h, anchors, view);
          return setsFor(it, w, view, h) + '×' + repsFor(it, profile.goal, w, h, view) + (it.ex.u === 'time' ? '' : ', запас ' + rirFor(it, w, view)) + (kg ? ' · ' + kg + (it.ex.eq === 'dumbbell' ? ' кг на гантель' : ' кг') : '');
        })]);
    });
    const nm = ((di + 1) + '. ' + (profile.weekdays.length === profile.days ? WEEKDAYS[profile.weekdays[di]] + ' ' : '') + d.name);
    addSheet(nm, rows);
  });

  const vol = [['Група', 'Підходів у найважчий тиждень', 'Верхня межа', 'Разів на тиждень']];
  const peak = weeks.reduce((a, b) => (a.mult > b.mult ? a : b));
  const vv = weeklyVolume(view, peak).byMuscle, fr = frequency(view);
  Object.keys(MUSCLE).forEach((k) => vol.push([MUSCLE[k], Math.round(vv[k] || 0), targetFor(profile.level, k, view.flags.teen, profile.sex, profile.goal)[1], fr[k] || 0]));
  addSheet('Обсяг', vol);
  addSheet('Пояснення', [['Що таке запас повторів'], [RESERVE_NOTE]]);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'programa-' + weeks.length + 'tyzhniv.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
