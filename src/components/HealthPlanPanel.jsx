import { healthProgress } from '../healthPlan.ts';

export default function HealthPlanPanel({ profile, weekIndex = 0, log = {}, onChange, showJournal = false }) {
  const progress = healthProgress(profile, log, weekIndex);
  const { targets } = progress;
  const field = (name, label, max = 1000) => (
    <label className="tk-logfield">{label}
      <input
        type="number"
        min="0"
        max={max}
        step="1"
        value={log[name] ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      />
    </label>
  );

  return (
    <section className="tk-card tk-card-dense" aria-labelledby="health-plan-title">
      <div className="tk-eyebrow">Повний план здоров’я · тиждень {weekIndex + 1}</div>
      <h2 className="tk-h" id="health-plan-title">Сила, аеробна активність, баланс і рухливість</h2>
      <p className="tk-p">
        Силові тренування — лише частина плану. Для аеробних занять указано тривалість та інтенсивність,
        а скільки хвилин вийшло насправді, можна за бажанням записати в журнал.
      </p>
      <div className="tk-health-grid">
        <div className="tk-health-item">
          <b>Аеробна активність</b>
          <span>{targets.youth
            ? 'У середньому за тиждень щонайменше 60 хв помірної або високої активності на день, переважно аеробної. Рахуй також рухливі ігри, фізкультуру й спорт.'
            : '150–300 хв помірної або 75–150 хв високої інтенсивності на тиждень. План підводить до цієї цілі поступово.'}</span>
        </div>
        <div className="tk-health-item">
          <b>Силова робота</b>
          <span>Силових тренувань на тиждень: {profile.days}. Між тренуваннями на ті самі м’язи залишай щонайменше один день на відновлення.</span>
          {targets.youth && <span>Щонайменше три дні на тиждень додавай енергійну аеробну активність і рухи, що зміцнюють м’язи та кістки. Підійдуть і біг, стрибки, ігри.</span>}
        </div>
        <div className="tk-health-item">
          <b>Баланс</b>
          <span>{targets.balanceSessions} короткі заняття по 10–15 хв на тиждень{targets.needsBalancePriority ? '. Вони особливо важливі через вік або потребу в опорі' : ''}. Виконуй вправи біля стійкої опори.</span>
        </div>
        <div className="tk-health-item">
          <b>Рухливість</b>
          <span>2 короткі заняття по 10 хв на тиждень. Вони допомагають рухатися вільніше, але не замінюють силових і аеробних тренувань.</span>
        </div>
      </div>
      <h3 className="tk-subhead">Розклад аеробних занять</h3>
      <div className="tk-aerobic-grid">
        {progress.sessions.map((session, index) => (
          <div className="tk-health-item" key={session.id}>
            <b>Заняття {index + 1} · {session.activity}</b>
            <span>{session.minutes} хв · помірна інтенсивність. {session.cue}</span>
            {showJournal && field(session.id, 'Виконано, хв', 300)}
          </div>
        ))}
      </div>
      <p className="tk-hint">
        Якщо вдалося виконати щонайменше 80% плану й самопочуття не погіршилося, переходь до наступного тижня.
        Якщо ні, повтори цей тиждень із тією самою тривалістю. Високоінтенсивних інтервалів програма сама не додає.
      </p>
      {showJournal && (
        <>
          <div className="tk-log tk-health-log">
            {field('moderateMinutes', 'Помірна активність, хв')}
            {field('vigorousMinutes', 'Інша активність високої інтенсивності, хв')}
            {field('balanceSessions', 'Заняття на баланс', 14)}
            {field('mobilitySessions', 'Заняття на рухливість', 14)}
          </div>
          <div className="tk-progress-list">
            <div>
              <span>{targets.youth ? 'Активність помірної та високої інтенсивності' : 'Аеробна ціль'}: {progress.aerobic}/{targets.aerobicMinimum} {targets.youth ? 'хвилин за тиждень' : 'хвилин у перерахунку на помірну активність'}</span>
              <progress max="100" value={progress.aerobicPercent}>{progress.aerobicPercent}%</progress>
            </div>
            <div>
              <span>Баланс: {progress.balance}/{targets.balanceSessions} занять</span>
              <progress max="100" value={progress.balancePercent}>{progress.balancePercent}%</progress>
            </div>
            <div>
              <span>Рухливість: {progress.mobility}/{targets.mobilitySessions} занять</span>
              <progress max="100" value={progress.mobilityPercent}>{progress.mobilityPercent}%</progress>
            </div>
          </div>
        </>
      )}
      <p className="tk-hint">Кожну активність записуй один раз. {targets.youth ? 'Для підлітків враховується фактичний час руху.' : 'Хвилина високої інтенсивності зараховується як дві помірної.'} Зупинись, якщо з’явився біль у грудях, запаморочення, незвична задишка або сталася непритомність.</p>
    </section>
  );
}
