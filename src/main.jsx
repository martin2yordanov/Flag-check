import { ClerkProvider } from '@clerk/react'
import { bgBG } from '@clerk/localizations'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* Without these two Clerk's own „Регистрация“ link leaves for a page on Clerk's domain. */}
      <ClerkProvider localization={bgBG} afterSignOutUrl="/" signInUrl="/" signUpUrl="/?register">
        <App />
      </ClerkProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
