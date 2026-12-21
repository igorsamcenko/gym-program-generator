import { MUSCLE } from '../data/labels.js';
const names = groups => groups.map(k => MUSCLE[k].toLocaleLowerCase('uk')).join(', ');

export default function PlanReview({ review, profile, edit }) {
  const { empty, over, missing, once, direct, involved, pull } = review;
  return <section className="tk-card coverage" aria-label="Перевірка програми">
    <div className="tk-eyebrow">Перевірка програми</div>
    {empty.length > 0 && <p className="tk-alert"><b>Без вправ у такі дні - {empty.join(', ')}</b>
      Зменш кількість днів або зміни розкладку. Збережи потрібні обмеження. Порожні дні не вважаються тренуваннями.</p>}
    {over.length > 0 && <p className="tk-alert"><b>Після правок план перевищує ліміт {profile.timeCap || 120} хв</b>
      {over.map(({ day, peak }) => 'День ' + day + ' до ' + peak + ' хв').join(' · ')}. Переглянь підходи або вибери довшу сесію.</p>}
    {!!missing.length && <p><b>Немає навантаження за тиждень</b> - {names(missing)}.</p>}
    {!pull && <p><b>У плані немає горизонтальної або вертикальної багатосуглобової тяги.</b> {profile.place === 'home'
      ? 'Перевір, чи доступні гантель, резинка або надійно закріплена низька перекладина. Познач лише те, що справді є.'
      : 'Спробуй додати день із вправами на спину або переглянь обмеження за часом.'}</p>}
    {!!once.length && <p><b>Лише один день за тиждень</b> - {names(once)}. Для загальної фізичної підготовки розглянь розподіл роботи на два дні.</p>}
    <details>
      <summary>Як розподілено навантаження на тиждень</summary>
      <p>Основна робота означає, що група є цільовою хоча б в одній вправі цього дня. Участь враховує також допоміжну роботу. Один день рахуємо один раз.</p>
      <table><thead><tr><th>Група</th><th>Основна робота, днів</th><th>Участь, днів</th></tr></thead>
        <tbody>{Object.keys(direct).map(k => <tr key={k}><th scope="row">{MUSCLE[k]}</th><td>{direct[k]}</td><td>{involved[k]}</td></tr>)}</tbody>
      </table>
    </details>
    {(empty.length > 0 || missing.length > 0 || over.length > 0 || !pull) &&
      <button type="button" className="tk-mini" onClick={edit}>Повернутися до налаштувань</button>}
  </section>;
}
