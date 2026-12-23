import { MUSCLE } from '../data/labels.js';
const names = groups => groups.map(k => MUSCLE[k].toLocaleLowerCase('uk')).join(', ');

export default function PlanReview({ review, profile, edit }) {
  const { empty, over, missing, once, direct, involved, pull } = review;
  return <section className="tk-card coverage" aria-label="Перевірка програми">
    <div className="tk-eyebrow">Перевірка програми</div>
    {empty.length > 0 && <p className="tk-alert"><b>Немає вправ у такі дні: {empty.join(', ')}</b>
      Зменш кількість днів або зміни розкладку, але потрібні обмеження залиш. Порожні дні не рахуються як тренування.</p>}
    {over.length > 0 && <p className="tk-alert"><b>Після змін тренування довше за обрані {profile.timeCap || 120} хв</b>
      {over.map(({ day, peak }) => 'День ' + day + ': до ' + peak + ' хв').join(' · ')}. Прибери кілька підходів або обери довше тренування.</p>}
    {!!missing.length && <p><b>За тиждень зовсім не працюють:</b> {names(missing)}.</p>}
    {!pull && <p><b>У плані немає жодної базової тяги: ні горизонтальної, ні вертикальної.</b> {profile.place === 'home'
      ? 'Якщо вдома є гантель, резинка або надійно закріплена низька перекладина, познач це в анкеті. Познач лише те, що справді є.'
      : 'Спробуй додати день із вправами на спину або обери довше тренування.'}</p>}
    {!!once.length && <p><b>Працюють лише раз на тиждень:</b> {names(once)}. Для загальної фізичної підготовки спробуй розподілити цю роботу на два дні.</p>}
    <details>
      <summary>Як розподілене навантаження протягом тижня</summary>
      <p>«Основна робота» — це дні, коли хоча б одна вправа спрямована саме на цю групу. «Участь» враховує ще й дні, коли група лише допомагає. Кожен день пораховано один раз.</p>
      <table><thead><tr><th>Група</th><th>Основна робота, днів</th><th>Участь, днів</th></tr></thead>
        <tbody>{Object.keys(direct).map(k => <tr key={k}><th scope="row">{MUSCLE[k]}</th><td>{direct[k]}</td><td>{involved[k]}</td></tr>)}</tbody>
      </table>
    </details>
    {(empty.length > 0 || missing.length > 0 || over.length > 0 || !pull) &&
      <button type="button" className="tk-mini" onClick={edit}>Повернутися до налаштувань</button>}
  </section>;
}
