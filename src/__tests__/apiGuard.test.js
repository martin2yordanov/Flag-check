import { describe, expect, it } from 'vitest'
import {
  MAX_DATA_BYTES, MAX_PROFILES, authorizedParties, createRateLimiter, readJsonBody, validatePut,
} from '../../api/_lib/guard.js'

const good = () => ({ data: { profiles: [{ id: 'p1', name: 'A' }] } })

describe('validatePut: what /api/data will store', () => {
  it('accepts a normal save', () => {
    expect(validatePut({ ...good(), baseUpdatedAt: '2026-12-01T10:00:00.000Z' })).toMatchObject({
      ok: true, baseUpdatedAt: '2026-12-01T10:00:00.000Z', force: false,
    })
    expect(validatePut(good())).toMatchObject({ ok: true, baseUpdatedAt: null })
    expect(validatePut({ ...good(), force: true }).force).toBe(true)
  })

  it('refuses a body that is not the state document', () => {
    for (const body of [null, 'x', [], {}, { data: null }, { data: [] }, { data: 'x' }, { data: {} },
      { data: { profiles: [] } }, { data: { profiles: 'x' } }, { data: { profiles: [null] } }, { data: { profiles: ['a'] } }]) {
      const r = validatePut(body)
      expect(r.ok).toBe(false)
      expect(r.status).toBe(400)
    }
  })

  it('caps the size and the number of profiles', () => {
    const big = { data: { profiles: [{ id: 'p', note: 'я'.repeat(MAX_DATA_BYTES / 2 + 10) }] } } // 2 bytes per letter
    expect(validatePut(big)).toMatchObject({ ok: false, status: 413 })
    const many = { data: { profiles: Array.from({ length: MAX_PROFILES + 1 }, (_, i) => ({ id: i })) } }
    expect(validatePut(many)).toMatchObject({ ok: false, status: 413 })
    const atLimit = { data: { profiles: Array.from({ length: MAX_PROFILES }, (_, i) => ({ id: i })) } }
    expect(validatePut(atLimit).ok).toBe(true)
  })

  it('only "force: true" forces — a truthy string does not overwrite another device', () => {
    expect(validatePut({ ...good(), force: 'true' }).force).toBe(false)
    expect(validatePut({ ...good(), force: 1 }).force).toBe(false)
  })

  it('refuses a baseUpdatedAt that is not a date', () => {
    for (const baseUpdatedAt of [5, {}, 'yesterday-ish', 'x'.repeat(100), true]) {
      expect(validatePut({ ...good(), baseUpdatedAt })).toMatchObject({ ok: false, status: 400 })
    }
  })
})

describe('readJsonBody', () => {
  it('parses a string body and reports broken JSON as a client error, not a 500', () => {
    expect(readJsonBody('{"a":1}')).toEqual({ ok: true, body: { a: 1 } })
    expect(readJsonBody('{oops')).toMatchObject({ ok: false })
    expect(readJsonBody(Buffer.from('{"a":2}'))).toEqual({ ok: true, body: { a: 2 } })
  })
  it('passes through what Vercel already parsed and treats no body as empty', () => {
    expect(readJsonBody({ a: 1 })).toEqual({ ok: true, body: { a: 1 } })
    expect(readJsonBody(undefined)).toEqual({ ok: true, body: {} })
  })
})

describe('authorizedParties: which origins a session token may come from', () => {
  it('is the host the request arrived on, over https', () => {
    expect(authorizedParties({ host: 'flag-check.example.app' }, {})).toEqual(['https://flag-check.example.app'])
  })
  it('allows http only for a local dev server', () => {
    expect(authorizedParties({ host: 'localhost:3000' }, {})).toEqual(['https://localhost:3000', 'http://localhost:3000'])
    expect(authorizedParties({ host: 'evil.test' }, {})).not.toContain('http://evil.test')
  })
  it('ignores a host header that is not a hostname', () => {
    expect(authorizedParties({ host: 'a b' }, {})).toEqual([])
    expect(authorizedParties({ host: 'x/../y' }, {})).toEqual([])
    expect(authorizedParties({}, {})).toEqual([])
  })
  it('adds the origins named in CLERK_AUTHORIZED_PARTIES and nothing malformed', () => {
    const env = { CLERK_AUTHORIZED_PARTIES: ' https://app.example.com/ , capacitor://localhost, javascript:alert(1), https://a.b/path ' }
    expect(authorizedParties({ host: 'h.example' }, env)).toEqual([
      'https://h.example', 'https://app.example.com', 'capacitor://localhost',
    ])
  })
})

describe('createRateLimiter', () => {
  it('lets the limit through, refuses the next one, and recovers after the window', () => {
    let t = 0
    const allow = createRateLimiter({ limit: 3, windowMs: 1000, now: () => t })
    expect([allow('u'), allow('u'), allow('u')]).toEqual([true, true, true])
    expect(allow('u')).toBe(false)
    expect(allow('other')).toBe(true) // one user does not use up another's allowance
    t = 1001
    expect(allow('u')).toBe(true)
  })
  it('does not grow without bound', () => {
    const allow = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0, maxKeys: 10 })
    for (let i = 0; i < 100; i++) allow('k' + i)
    expect(allow('k0')).toBe(true) // forgotten, so allowed again — the map stayed at 10 keys
  })
})
