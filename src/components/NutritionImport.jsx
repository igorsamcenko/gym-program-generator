import { useState } from 'react';
import { GOAL_LABEL } from '../data/labels.js';
import { nutritionPreview } from '../nutrition.js';

export function NutritionImport({ onApply }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const read = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');
    setPreview(null);
    try {
      if (file.size > 2000000) throw new Error('Розмір файлу перевищує 2 МБ.');
      setPreview(nutritionPreview(JSON.parse(await file.text())));
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Файл пошкоджено. Збережи його в конструкторі харчування ще раз.' : err.message);
    }
  };
  return <details className="tk-transfer">
    <summary>Взяти дані з раціону</summary>
    <p className="tk-p">Обери файл programa_…json із конструктора харчування. До анкети потраплять лише вік, стать і вибрана ціль. Меню, вага, ім’я та медичні дані залишаться у файлі.</p>
    <input type="file" aria-label="Файл раціону" accept=".json,application/json" onChange={read} />
    {error && <p role="alert">{error}</p>}
    {preview && <div className="tk-transfer-preview">
      <b>{preview.age} р. · {preview.sex === 'm' ? 'Чоловік' : 'Жінка'}</b>
      <p>У раціоні вказано: {preview.frequency}. Кількість силових тренувань обери в анкеті окремо.</p>
      <label>Ціль тренувань <select value={preview.goal} onChange={(e) => setPreview({ ...preview, goal: e.target.value })}>
        {Object.entries(GOAL_LABEL).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
      <button className="tk-opt" onClick={() => {
        const { age, sex, goal } = preview;
        onApply({ age, sex, goal });
        setPreview(null);
      }}>Застосувати до анкети</button>
      <button className="tk-mini" onClick={() => setPreview(null)}>Скасувати</button>
    </div>}
  </details>;
}
