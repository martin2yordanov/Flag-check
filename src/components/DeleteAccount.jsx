import { useState } from 'react'

// `onDelete` does the work and resolves to true, or to false when the server refused.
export default function DeleteAccount({ onExport, onDelete, onClose }) {
  const [sure, setSure] = useState(false)
  const [state, setState] = useState('idle') // idle | busy | failed

  async function submit() {
    if (!sure || state === 'busy') return
    setState('busy')
    if (!(await onDelete())) setState('failed')
  }

  const busy = state === 'busy'
  return (
    <div className="modal-bg">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="del-title">
        <h3 id="del-title">Изтриване на акаунта</h3>
        <p className="modal-text">
          Ще се изтрият акаунтът ти и всичко в него: профилите, флаговете, бележките, дневникът и Groq ключът.
          Това не може да се върне.
        </p>
        <p className="modal-text">
          Ако си влизал и от друго устройство, там остава копие в браузъра. Изчисти данните на сайта и там.
        </p>
        <button type="button" className="data-btn" onClick={onExport} disabled={busy}>Първо запази архив</button>
        <label className="check-row">
          <input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} disabled={busy} />
          <span>Разбирам, че данните ми ще бъдат изтрити завинаги.</span>
        </label>
        {state === 'failed' && (
          <p className="modal-error" role="alert">Изтриването не завърши. Провери връзката и опитай отново.</p>
        )}
        <div className="modal-btns">
          <button type="button" className="modal-btn modal-btn-cancel" onClick={onClose} disabled={busy}>Отказ</button>
          <button type="button" className="modal-btn modal-btn-danger" onClick={submit} disabled={!sure || busy}>
            {busy ? 'Изтриване…' : 'Изтрий акаунта завинаги'}
          </button>
        </div>
      </div>
    </div>
  )
}
