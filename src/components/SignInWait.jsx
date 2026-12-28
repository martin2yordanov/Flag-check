import { useEffect, useState } from 'react'

export const SIGN_IN_DEADLINE_MS = 12000

/** While the sign-in loads. It comes from outside: on a lost connection it never does, and a spinner alone would say nothing. */
export default function SignInWait() {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLate(true), SIGN_IN_DEADLINE_MS)
    return () => clearTimeout(t)
  }, [])
  if (!late) return <div className="auth-wait" />
  return (
    <div className="auth-late" role="alert">
      <p>Входът не се зареди. Провери връзката си.</p>
      <button type="button" className="auth-retry" onClick={() => window.location.reload()}>Опитай пак</button>
    </div>
  )
}
