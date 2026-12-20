// Small helpers for talking to /api/data. Kept free of React so they are tested
// directly (src/__tests__/sync.test.js).

// Clerk's getToken() and a fetch on a dead connection can both stay pending for
// ever, and a sync that never settles never reports an error either. Everything
// that waits on the network or on Clerk goes through this.
export function withDeadline(promise, ms, label = 'timeout') {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} after ${ms} ms`)), ms)
  })
  return Promise.race([Promise.resolve(promise), deadline]).finally(() => clearTimeout(timer))
}

export const TOKEN_DEADLINE_MS = 8000
export const REQUEST_DEADLINE_MS = 20000

// fetch() has no timeout of its own; this one aborts the request at the deadline.
export async function fetchWithDeadline(url, options = {}, ms = REQUEST_DEADLINE_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

// JSON with object keys in a fixed order. Postgres JSONB does not keep key order,
// so the copy that comes back from the server never matches JSON.stringify of the
// local one even when nothing differs.
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).filter(k => value[k] !== undefined).sort()
  return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

export const sameData = (a, b) => stableStringify(a) === stableStringify(b)
