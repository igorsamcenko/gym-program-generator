// Одне пояснення запасу повторів (RIR) для всіх екранів, щоб слова не розходилися.
import { RESERVE_FULL } from '../data/labels.js';

export function ReserveText() {
  return <div className="tw-reserve-text">
    <p><b>{RESERVE_FULL}</b> показує, скільки ще повторів із правильною технікою вийшло б до відмови.</p>
    <ul>
      <li><b>Приклад:</b> 10 повторів зроблено, а сил вистачило б на 12. Отже, запас 2.</li>
      <li><b>Запас 0:</b> ще одного повтору з правильною технікою вже не вийде. Це і є відмова.</li>
      <li><b>Число в плані:</b> показує, з яким запасом закінчити підхід. Наприклад, «8–12, запас 2» означає: зроби від 8 до 12 повторів і зупинись за 2 повтори до відмови.</li>
      <li><b>Як прикинути:</b> наприкінці підходу спитай себе: «Скільки ще повторів вийде без ривків і чужої допомоги?» Якщо повтори мимоволі сповільнюються, запас зменшується.</li>
    </ul>
    <p>Це приблизна оцінка. Якщо з’явився різкий біль, одразу зупини підхід, хоч би який був запас.</p>
  </div>;
}

export default function ReserveHelp({ label = 'Що таке запас повторів (RIR)?' }) {
  return <details className="tk-help tw-reserve-help">
    <summary><span className="tk-help-label">{label}</span><span className="tk-help-icon" aria-hidden="true" /></summary>
    <div className="tk-help-body"><ReserveText /></div>
  </details>;
}
