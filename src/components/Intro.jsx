// What the app is, for someone who has just arrived. index.html carries the same
// text, so it is there before the script runs and for readers without scripts.
export default function Intro() {
  return (
    <div className="auth-header">
      <h1>Flag Check</h1>
      <p>Подреди мислите си за човека срещу теб: оценяваш зелените и червените флагове и виждаш колко си пасвате.</p>
      <ul>
        <li>Готови и твои флагове, с оценка и тежест</li>
        <li>Дневник след всяка среща и история на резултата</li>
        <li>Сравнение на двама души един до друг</li>
        <li>Безплатно и без реклами</li>
      </ul>
    </div>
  )
}
