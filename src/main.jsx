import { ClerkProvider } from '@clerk/react'
import { bgBG } from '@clerk/localizations/bg-BG'
import React from 'react'
import ReactDOM from 'react-dom/client'
import Root from './Root.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import { watchErrors } from './lib/reportError.js'
import './index.css'

watchErrors()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* Without these two Clerk's own „Регистрация“ link leaves for a page on Clerk's domain. */}
      <ClerkProvider localization={bgBG} afterSignOutUrl="/" signInUrl="/" signUpUrl="/?register">
        <Root />
      </ClerkProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
