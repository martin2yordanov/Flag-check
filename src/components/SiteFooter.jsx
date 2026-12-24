import { useState } from 'react'
import FeedbackModal from './FeedbackModal.jsx'

// On every screen, signed in or not. `/?feedback` opens the form straight away:
// the legal pages are plain HTML and link to it.
export default function SiteFooter({ onDeleteAccount }) {
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).has('feedback'))
  return (
    <>
      <nav className="site-links" aria-label="За приложението">
        <button type="button" onClick={() => setOpen(true)}>Обратна връзка</button>
        <a href="/privacy">Поверителност</a>
        <a href="/terms">Условия</a>
        {onDeleteAccount
          ? <button type="button" onClick={onDeleteAccount}>Изтриване на акаунта</button>
          : <a href="/delete-account">Изтриване на акаунт</a>}
      </nav>
      {open && <FeedbackModal onClose={() => setOpen(false)} />}
    </>
  )
}
