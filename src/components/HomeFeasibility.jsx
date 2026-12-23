// Попередження перед генерацією: домашні умови не дають повного тижня.
// Кожна кнопка застосовує зміну, яку движок уже перевірив із тими самими обмеженнями.
export default function HomeFeasibility({ result, apply }) {
  if (!result) return null;
  const { empty, noBack, schedule, equipment } = result;
  return <div className="tw-warning tk-feasibility" role="status" aria-label="Перевірка домашніх умов">
    <b>З такими умовами програма буде неповною</b>
    {empty.length > 0 && <p>Дні без жодної вправи: {empty.join(', ')}. Порожній день не можна виконати, а програму з ним не можна скопіювати чи зберегти у файл.</p>}
    {!noBack && !result.pull && <p>Немає базових тяг для спини. Інші рухи не замінюють горизонтальну чи вертикальну тягу.</p>}
    {noBack && <p>Немає жодної вправи на спину: для обраних обмежень і обладнання не знайшлося жодної тяги.</p>}
    <p>Твої обмеження залишаться. Зміни розклад або познач обладнання, яке справді є вдома.</p>
    <div className="tk-feasibility-actions">
      {schedule.map(option => <button key={'d' + option.days} type="button" className="tk-mini" onClick={() => apply(option.patch)}>
        {option.days} заняття на все тіло{option.fixesBack ? '' : ' (усі дні заповнені, але без вправ на спину)'}
      </button>)}
      {equipment.map(option => <button key={option.add.join('+')} type="button" className="tk-mini" onClick={() => apply(option.patch)}>
        Є {option.label}{option.pull ? ', тоді з’явиться тяга' : ', але спина працюватиме лише допоміжно'}
      </button>)}
    </div>
    {equipment.length > 0 && <p className="tk-hint">Познач обладнання, лише якщо воно справді є вдома.</p>}
  </div>;
}
