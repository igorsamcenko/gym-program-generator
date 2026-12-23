// Одне пояснення запасу повторів (RIR) для всіх екранів, щоб слова не розходилися.
import { RESERVE_FULL } from '../data/labels.js';

export function ReserveText() {
  return <div className="tw-reserve-text">
    <p><b>{RESERVE_FULL}</b> показує, скільки ще чистих повторів вийшло б, якби підхід тривав далі.</p>
    <ul>
      <li><b>Приклад:</b> зроблено 10 повторів, а вийшло б 12. Запас 2.</li>
      <li><b>Запас 0:</b> ще одного повтору з правильною технікою вже не вийде. Це і є відмова.</li>
      <li><b>Число в плані:</b> з яким запасом закінчити підхід. План 8–12 і запас 2 означає: зупинись за 2 повтори до відмови.</li>
      <li><b>Як прикинути:</b> під кінець підходу спитай себе: «Скільки ще вийде без ривків і допомоги?» Повтори мимоволі сповільнюються? Це знак, що запас зменшується.</li>
    </ul>
    <p>Це приблизна оцінка. Різкий біль означає, що підхід треба зупинити, хоч би який був запас.</p>
  </div>;
}

export default function ReserveHelp({ label = 'Що таке запас повторів (RIR)?' }) {
  return <details className="tk-help tw-reserve-help">
    <summary><span className="tk-help-label">{label}</span><span className="tk-help-icon" aria-hidden="true" /></summary>
    <div className="tk-help-body"><ReserveText /></div>
  </details>;
}
