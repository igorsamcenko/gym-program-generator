// Попередження перед генерацією: домашні умови не дають повного тижня.
// Кожна кнопка застосовує зміну, яку движок уже перевірив із тими самими обмеженнями.
export default function HomeFeasibility({ result, apply }) {
  if (!result) return null;
  const { empty, noBack, schedule, equipment } = result;
  return <div className="tk-alert tk-feasibility" role="status" aria-label="Перевірка домашніх умов">
    <b>З такими умовами програма буде неповною</b>
    {empty.length > 0 && <p>Дні без жодної вправи: {empty.join(', ')}. Порожні дні не можна відмітити, скопіювати чи експортувати.</p>}
    {noBack && <p>Немає жодної вправи на спину: з обраними обмеженнями та інвентарем доступної тяги немає.</p>}
    <p>Обмеження лишаються без змін. Можна змінити розклад або позначити обладнання, яке справді є вдома.</p>
    <div className="tk-feasibility-actions">
      {schedule.map(option => <button key={'d' + option.days} type="button" className="tk-mini" onClick={() => apply(option.patch)}>
        {option.days} заняття на все тіло{option.fixesBack ? '' : ' (без порожніх днів, але без спини)'}
      </button>)}
      {equipment.map(option => <button key={option.add.join('+')} type="button" className="tk-mini" onClick={() => apply(option.patch)}>
        Є {option.label}{option.pull ? ' - з’явиться тяга' : ' - лише допоміжна робота на спину'}
      </button>)}
    </div>
    {equipment.length > 0 && <p className="tk-hint">Познач обладнання, лише якщо воно справді є. Гантелі й низька перекладина дають повноцінну тягу.</p>}
  </div>;
}
