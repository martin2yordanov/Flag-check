// What broke in this browser goes to Sentry, by hand: their library is bigger
// than the first screen. The address below is public by design (it can only
// receive). Nothing personal may leave: see scrub().
const PROJECT = { key: '2a4ad7aee01f39990aa576ae7c9ca96b', url: 'https://o4512562535333888.ingest.de.sentry.io/api/4512678816841808/envelope/' }

// Not ours to fix: a lost connection, or an old tab after a new version.
const NOISE = /ResizeObserver loop|dynamically imported module|Importing a module script failed|Load failed|Failed to fetch|NetworkError|AbortError|^Script error/i
const seen = new Set()

/** No notes, names, mails, numbers or addresses with a query. Short names of code stay readable. */
export function scrub(text) {
  return String(text)
    .replace(/"[^"]*"|“[^”]*”|„[^“]*“|`[^`]*`/g, q => (/^.[\w$.-]{1,30}.$/.test(q) ? q : '"…"'))
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[mail]')
    .replace(/[?#][^\s'")]*/g, '')
    .replace(/[\u0400-\u04ff]+/g, '…')
    .replace(/[A-Za-z0-9_-]{24,}/g, '[id]')
    .replace(/\d{6,}/g, '[number]')
    .slice(0, 300)
}

/** Chrome („at fn (file:1:2)“) and Safari/Firefox („fn@file:1:2“) lines, oldest call first as Sentry wants them. */
export function frames(stack) {
  return String(stack || '').split('\n').flatMap(line => {
    const m = line.match(/^\s*at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?$/) || line.match(/^(.*?)@(.*?):(\d+):(\d+)$/)
    if (!m) return []
    return [{ function: (m[1] || '?').slice(0, 80), filename: m[2].split(/[?#]/)[0], lineno: +m[3], colno: +m[4], in_app: m[2].includes('/assets/') }]
  }).slice(0, 30).reverse()
}

/** @param {string} [release] */
export function toEnvelope(error, path, release) {
  const event_id = crypto.randomUUID().replace(/-/g, '')
  const event = {
    event_id, timestamp: Date.now() / 1000, level: 'error', platform: 'javascript', environment: 'production', release,
    transaction: path,
    // Without this Sentry writes down the address the message came from.
    sdk: { name: 'by-hand', version: '1.0.0', settings: { infer_ip: 'never' } },
    exception: { values: [{ type: scrub(error.name || 'Error'), value: scrub(error.message), stacktrace: { frames: frames(error.stack) } }] },
  }
  return [{ event_id, sent_at: new Date().toISOString() }, { type: 'event' }, event].map(x => JSON.stringify(x)).join('\n')
}

/** At most five different errors a page, and only from the published site. */
export function reportError(error) {
  if (!import.meta.env.PROD || !location.hostname.endsWith('.vercel.app') || !crypto.randomUUID) return
  const e = error instanceof Error ? error : new Error(String(error))
  if (NOISE.test(`${e.name} ${e.message}`) || NOISE.test(e.message) || seen.has(e.message) || seen.size >= 5) return
  seen.add(e.message)
  // text/plain, so the browser sends it without asking first.
  fetch(`${PROJECT.url}?sentry_key=${PROJECT.key}&sentry_version=7`, {
    method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: toEnvelope(e, location.pathname),
  }).catch(() => {})
}

export function watchErrors() {
  addEventListener('error', e => { if (e.error) reportError(e.error) })
  addEventListener('unhandledrejection', e => reportError(e.reason))
}
