import { lazy, Suspense } from 'react'
import { ClerkLoading, Show, SignIn, SignUp } from '@clerk/react'
import Intro from './components/Intro.jsx'
import SignInWait from './components/SignInWait.jsx'
import SiteFooter from './components/SiteFooter.jsx'
import './App.css'

// The app itself is half of all the code and someone who has not signed in needs
// none of it. Whoever has used it on this device gets it at once, beside Clerk.
const load = () => import('./App.jsx')
const FlagCheckApp = lazy(load)
try {
  if (Object.keys(localStorage).some(k => k.startsWith('flag-check'))) load().catch(() => {})
} catch { /* storage is off */ }

const wait = <SignInWait />

/** The same page index.html shows, with the form's room kept, so nothing blinks or jumps. */
function Front({ children }) {
  return (
    <main className="auth-screen">
      {new URLSearchParams(window.location.search).has('deleted') && <p className="auth-notice" role="status">Акаунтът и данните ти са изтрити.</p>}
      <Intro />
      <div className="auth-form">{children}</div>
      <SiteFooter />
    </main>
  )
}

export default function Root() {
  const register = new URLSearchParams(window.location.search).has('register')
  return (
    <>
      <ClerkLoading><Front>{wait}</Front></ClerkLoading>
      <Show when="signed-out">
        <Front>{register ? <SignUp routing="hash" fallback={wait} /> : <SignIn routing="hash" fallback={wait} />}</Front>
      </Show>
      <Show when="signed-in">
        <Suspense fallback={<Front>{wait}</Front>}><FlagCheckApp /></Suspense>
      </Show>
    </>
  )
}
