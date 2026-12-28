import { Component } from 'react'
import { reportError } from './lib/reportError.js'

// Without this, anything thrown while drawing a screen — or a code chunk that
// would not load after a new deploy or on a lost connection — unmounts the whole
// tree and leaves a blank dark page with nothing to press. The state itself is
// written to localStorage on every change, so a reload loses nothing.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    reportError(error)
    console.error('Flag Check crashed while rendering:', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center',
        }}
      >
        <h1 style={{ fontSize: 20, margin: 0 }}>Нещо се обърка</h1>
        <p style={{ margin: 0, maxWidth: 360, opacity: 0.8, lineHeight: 1.5 }}>
          Екранът не можа да се зареди. Данните ти са запазени на това устройство.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            minHeight: 44, padding: '10px 22px', borderRadius: 10, border: 0, cursor: 'pointer',
            background: '#00c875', color: '#07070d', fontWeight: 700, fontSize: 15,
          }}
        >
          Опитай пак
        </button>
      </div>
    )
  }
}
