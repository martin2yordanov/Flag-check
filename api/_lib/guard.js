// Request checks for /api/data, kept apart from the handler so they can be tested
// without Clerk or a database (src/__tests__/apiGuard.test.js).
//
// A file or folder under api/ whose name starts with "_" is not turned into a
// route by Vercel, so this is a helper and not an endpoint.

// One user's whole state is a single JSON document. Real ones are tens of
// kilobytes; the cap only stops a signed-in account from filling the database.
export const MAX_DATA_BYTES = 2 * 1024 * 1024
export const MAX_PROFILES = 500

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// Vercel parses a JSON body for us when the content type says JSON; anything else
// arrives as a string (or not at all).
export function readJsonBody(raw) {
  if (raw === undefined || raw === null || raw === '') return { ok: true, body: {} }
  if (typeof raw === 'string') {
    try {
      return { ok: true, body: JSON.parse(raw) }
    } catch {
      return { ok: false, error: 'body must be valid JSON' }
    }
  }
  if (Buffer.isBuffer(raw)) return readJsonBody(raw.toString('utf8'))
  return { ok: true, body: raw }
}

// Returns { ok: true, data, baseUpdatedAt, force } or { ok: false, status, error }.
export function validatePut(body) {
  if (!isPlainObject(body)) return { ok: false, status: 400, error: 'body must be a JSON object' }
  const { data } = body
  if (!isPlainObject(data)) return { ok: false, status: 400, error: 'body.data must be an object' }
  if (!Array.isArray(data.profiles) || data.profiles.length === 0) {
    return { ok: false, status: 400, error: 'body.data.profiles must be a non-empty array' }
  }
  if (data.profiles.length > MAX_PROFILES) {
    return { ok: false, status: 413, error: 'too many profiles' }
  }
  if (!data.profiles.every(isPlainObject)) {
    return { ok: false, status: 400, error: 'every profile must be an object' }
  }

  let serialized
  try {
    serialized = JSON.stringify(data)
  } catch {
    return { ok: false, status: 400, error: 'body.data is not serialisable' }
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_DATA_BYTES) {
    return { ok: false, status: 413, error: 'data is too large' }
  }

  // Optimistic concurrency: the updated_at the client last saw, or null/absent.
  let baseUpdatedAt = body.baseUpdatedAt ?? null
  if (baseUpdatedAt !== null) {
    if (typeof baseUpdatedAt !== 'string' || baseUpdatedAt.length > 64 || Number.isNaN(Date.parse(baseUpdatedAt))) {
      return { ok: false, status: 400, error: 'baseUpdatedAt must be an ISO date string or null' }
    }
  }

  return { ok: true, data, baseUpdatedAt, force: body.force === true }
}

// The origins a session token may have been issued to (its `azp` claim). The SPA
// and this function are served from the same host, so the only legitimate origin
// is the host the request arrived on — which Vercel sets, not the caller. A token
// minted for some other site that shares the Clerk instance is refused.
// CLERK_AUTHORIZED_PARTIES (comma-separated origins) adds more, e.g. a native
// shell that does not load the site from this host.
export function authorizedParties(headers = {}, env = process.env) {
  const out = new Set()
  const hosts = [headers['x-forwarded-host'], headers.host]
  for (const value of hosts) {
    const host = String(Array.isArray(value) ? value[0] : value || '').split(',')[0].trim().toLowerCase()
    if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) continue
    out.add(`https://${host}`)
    if (/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)) out.add(`http://${host}`)
  }
  for (const part of String(env.CLERK_AUTHORIZED_PARTIES || '').split(',')) {
    const origin = part.trim().replace(/\/+$/, '')
    if (/^(https?|capacitor):\/\/[^\s/]+$/i.test(origin)) out.add(origin)
  }
  return [...out]
}

// A best-effort brake, per warm function instance: a serverless function keeps no
// memory between cold starts and several instances can run at once, so this stops
// a runaway loop or a casual script, not a determined attacker. The app itself
// saves at most about 75 times a minute (800 ms debounce).
export function createRateLimiter({ limit, windowMs, now = () => Date.now(), maxKeys = 5000 }) {
  const hits = new Map()
  return function allow(key) {
    const t = now()
    const fresh = (hits.get(key) || []).filter((at) => t - at < windowMs)
    if (fresh.length >= limit) {
      hits.set(key, fresh)
      return false
    }
    fresh.push(t)
    hits.delete(key)
    hits.set(key, fresh)
    // Forget the longest-idle keys rather than grow without bound.
    while (hits.size > maxKeys) hits.delete(hits.keys().next().value)
    return true
  }
}
