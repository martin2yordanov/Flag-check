import { useState } from 'react'

const SEND_DEADLINE_MS = 15000

// `window.mc` comes from the statistics script in index.html. A content blocker can
// stop it, so its absence is an answer of its own and never a silent success.
function send(message, email) {
  if (typeof window.mc?.feedback !== 'function') return Promise.resolve(false)
  return Promise.race([
    Promise.resolve(window.mc.feedback(message, { email: email || undefined })).catch(() => false),
    new Promise(resolve => setTimeout(() => resolve(false), SEND_DEADLINE_MS)),
  ])
}

export default function FeedbackModal({ onClose }) {
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [state, setState] = useState('idle') // idle | sending | sent | failed

  async function submit(e) {
    e.preventDefault()
    if (!message.trim() || state === 'sending') return
    setState('sending')
    setState(await send(message.trim(), email.trim()) ? 'sent' : 'failed')
  }

  return (
    <div className="modal-bg" onClick={e => { if (e.target === e.currentTarget) onClose() }}
         onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="fb-title" onSubmit={submit}>
        <h3 id="fb-title">Обратна връзка</h3>
        {state === 'sent' ? (
          <>
            <p className="modal-text" role="status">Получихме съобщението. Благодарим!</p>
            <div className="modal-btns">
              <button type="button" className="modal-btn modal-btn-primary" onClick={onClose} autoFocus>Затвори</button>
            </div>
          </>
        ) : (
          <>
            <label className="modal-label" htmlFor="fb-msg">Въпрос, проблем или идея</label>
            <textarea id="fb-msg" rows={5} maxLength={2000} required autoFocus
                      value={message} onChange={e => setMessage(e.target.value)} />
            <label className="modal-label" htmlFor="fb-mail">Имейл, ако искаш отговор</label>
            <input id="fb-mail" type="email" maxLength={200} autoComplete="email"
                   value={email} onChange={e => setEmail(e.target.value)} />
            {state === 'failed' && (
              <p className="modal-error" role="alert">
                Съобщението не е изпратено. Провери връзката, спри блокирането на реклами за този сайт и опитай пак.
              </p>
            )}
            <div className="modal-btns">
              <button type="button" className="modal-btn modal-btn-cancel" onClick={onClose}>Отказ</button>
              <button type="submit" className="modal-btn modal-btn-primary" disabled={state === 'sending' || !message.trim()}>
                {state === 'sending' ? 'Изпращане…' : 'Изпрати'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
