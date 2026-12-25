import { MUSCLE } from '../data/labels.js';
const names = groups => groups.map(k => MUSCLE[k].toLocaleLowerCase('uk')).join(', ');

export function reviewSummary({ empty, over, missing, pull, thin = [] }) {
  if (empty.length) return { title: 'Неповна програма', reason: 'Дні без вправ — ' + empty.join(', ') + '.' };
  if (over.length) return { title: 'Перевір тривалість', reason: 'Довше за обраний час — ' + over.map(({ day, peak }) => `день ${day} (до ${peak} хв)`).join(', ') + '.' };
  if (!pull) return { title: 'Бракує базових тяг', reason: 'У плані немає горизонтальних або вертикальних тяг для спини.' };
  if (missing.length) return { title: 'Перевір навантаження', reason: 'За тиждень без навантаження залишаються такі групи м’язів — ' + names(missing) + '.' };
  if (thin.length) return { title: 'Готова, але є слабкі місця', reason: '', thin };
  return { title: 'Програма готова', reason: '' };
}

export default function PlanReview({ review, profile, edit }) {
  const { empty, over, missing, once, direct, involved, pull, thin = [] } = review;
  const primaryOnce = once.filter(group => direct[group] === 1);
  const indirectOnly = Object.keys(involved).filter(group => involved[group] && !direct[group]);
  return <section className={'tk-card coverage' + (reviewSummary(review).reason || thin.length ? ' has-warning' : '')} aria-label="Перевірка програми">
    <div className="tk-eyebrow">Перевірка програми</div>
    {empty.length > 0 && <p className="tk-alert"><b>Немає вправ у такі дні: {empty.join(', ')}</b>
      Зменш кількість днів або зміни розкладку, але потрібні обмеження залиш. Порожні дні не рахуються як тренування.</p>}
    {over.length > 0 && <p className="tk-alert"><b>Після змін тренування довше за обрані {profile.timeCap || 120} хв</b>
      {over.map(({ day, peak }) => 'День ' + day + ': до ' + peak + ' хв').join(' · ')}. Прибери кілька підходів або обери довше тренування.</p>}
    {!!missing.length && <p><b>За тиждень зовсім не працюють:</b> {names(missing)}.</p>}
    {!pull && <p><b>У плані немає жодної базової тяги: ні горизонтальної, ні вертикальної.</b> {profile.place === 'home'
      ? 'Якщо вдома є гантель, резинка або надійно закріплена низька перекладина, познач це в анкеті. Познач лише те, що справді є.'
      : 'Спробуй додати день із вправами на спину або обери довше тренування.'}</p>}
    {!!thin.length && <p><b>Менше чотирьох підходів на тиждень:</b> {names(thin)}. Для помітного росту цього зазвичай замало. Щоб додати їм роботи, обери довше тренування або ще один день.</p>}
    {!!indirectOnly.length && <p><b>Лише допоміжне навантаження:</b> {names(indirectOnly)}. Окремих вправ для цих груп немає.</p>}
    {!!primaryOnce.length && <p><b>Працюють лише раз на тиждень:</b> {names(primaryOnce)}. Для загальної фізичної підготовки спробуй розподілити цю роботу на два дні.</p>}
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
