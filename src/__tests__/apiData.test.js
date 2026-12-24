// The handler itself, with Clerk and the database replaced: who is allowed in,
// whose row is touched, and what an error tells the caller.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const verifyToken = vi.fn()
const deleteUser = vi.fn()
const queries = []
let nextRows = []
let failWith = null

vi.mock('@clerk/backend', () => ({
  verifyToken: (...a) => verifyToken(...a),
  createClerkClient: () => ({ users: { deleteUser: (...a) => deleteUser(...a) } }),
}))
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (strings, ...values) => {
    if (failWith) throw failWith
    queries.push({ text: strings.join('?'), values })
    return nextRows.length ? nextRows.shift() : []
  },
}))

process.env.CLERK_SECRET_KEY = 'test-only-not-a-real-key'
process.env.DATABASE_URL = 'postgres://test-only.invalid/db'

const { default: handler } = await import('../../api/data.js')

function call({ method = 'GET', headers = {}, body } = {}) {
  const res = {
    statusCode: 200, headers: {}, payload: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.statusCode = c; return this },
    json(p) { this.payload = p; return this },
  }
  return handler({ method, headers: { host: 'flag.example.app', ...headers }, body }, res).then(() => res)
}

const asUser = (sub) => verifyToken.mockImplementation(async () => ({ sub }))
const state = (name = 'A') => ({ profiles: [{ id: 'p1', name }] })

beforeEach(() => {
  verifyToken.mockReset()
  deleteUser.mockReset()
  queries.length = 0
  nextRows = []
  failWith = null
})

describe('/api/data: who gets in', () => {
  it('answers 401 with no token, and never reaches the database', async () => {
    const res = await call()
    expect(res.statusCode).toBe(401)
    expect(verifyToken).not.toHaveBeenCalled()
    expect(queries).toHaveLength(0)
  })

  it('answers 401 for a token Clerk rejects', async () => {
    verifyToken.mockRejectedValue(new Error('bad signature'))
    const res = await call({ headers: { authorization: 'Bearer forged' } })
    expect(res.statusCode).toBe(401)
    expect(queries).toHaveLength(0)
  })

  it('tells Clerk which origin the token must have been issued to', async () => {
    asUser('user_a')
    await call({ headers: { authorization: 'Bearer t' } })
    expect(verifyToken.mock.calls[0][1].authorizedParties).toEqual(['https://flag.example.app'])
  })

  it('refuses other methods and is never cached', async () => {
    const res = await call({ method: 'PATCH', headers: { authorization: 'Bearer t' } })
    expect(res.statusCode).toBe(405)
    expect(res.headers.allow).toBe('GET, PUT, DELETE')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(queries).toHaveLength(0)
  })

  it('sends no CORS header, so another site cannot read the answer', async () => {
    asUser('user_a')
    const res = await call({ headers: { authorization: 'Bearer t', origin: 'https://evil.example' } })
    expect(Object.keys(res.headers).some(h => h.startsWith('access-control-'))).toBe(false)
  })
})

describe('/api/data: whose row', () => {
  it('reads only the row of the user in the token', async () => {
    asUser('user_a')
    nextRows = [[{ data: state(), updated_at: '2026-12-01T00:00:00.000Z' }]]
    const res = await call({ headers: { authorization: 'Bearer t' } })
    expect(res.statusCode).toBe(200)
    expect(res.payload.data).toEqual(state())
    expect(queries).toHaveLength(1)
    expect(queries[0].values).toEqual(['user_a'])
  })

  it('ignores a user id smuggled in the body, the query string or a header', async () => {
    asUser('user_a')
    nextRows = [[{ updated_at: '2026-12-02T00:00:00.000Z' }]]
    const res = await call({
      method: 'PUT',
      headers: { authorization: 'Bearer t', 'x-user-id': 'user_b' },
      body: { data: state(), user_id: 'user_b', userId: 'user_b' },
    })
    expect(res.statusCode).toBe(200)
    for (const q of queries) {
      expect(q.values).toContain('user_a')
      expect(q.values).not.toContain('user_b')
    }
  })

  it('answers 409 with the server copy when another device saved first', async () => {
    asUser('user_a')
    nextRows = [
      [{ updated_at: '2026-12-05T00:00:00.000Z' }],
      [{ data: state('newer'), updated_at: '2026-12-05T00:00:00.000Z' }],
    ]
    const res = await call({
      method: 'PUT', headers: { authorization: 'Bearer t' },
      body: { data: state('mine'), baseUpdatedAt: '2026-12-01T00:00:00.000Z' },
    })
    expect(res.statusCode).toBe(409)
    expect(res.payload.data).toEqual(state('newer'))
    expect(queries.some(q => /INSERT/i.test(q.text))).toBe(false)
  })

  it('refuses a bad body before touching the database', async () => {
    asUser('user_a')
    const res = await call({ method: 'PUT', headers: { authorization: 'Bearer t' }, body: { data: [] } })
    expect(res.statusCode).toBe(400)
    expect(queries).toHaveLength(0)
    const broken = await call({ method: 'PUT', headers: { authorization: 'Bearer t' }, body: '{not json' })
    expect(broken.statusCode).toBe(400)
  })
})

describe('/api/data: deleting the account', () => {
  const del = (extra = {}) => call({ method: 'DELETE', headers: { authorization: 'Bearer t' }, ...extra })

  it('needs a session', async () => {
    const res = await call({ method: 'DELETE' })
    expect(res.statusCode).toBe(401)
    expect(queries).toHaveLength(0)
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('deletes the row and the user of the token, whoever the body names', async () => {
    asUser('user_a')
    const res = await del({ body: { userId: 'user_b' } })
    expect(res.statusCode).toBe(200)
    expect(queries).toHaveLength(1)
    expect(queries[0].text).toMatch(/^DELETE FROM user_data WHERE user_id = \?$/)
    expect(queries[0].values).toEqual(['user_a'])
    expect(deleteUser.mock.calls).toEqual([['user_a']])
  })

  it('keeps the sign-in account when the data could not be deleted', async () => {
    asUser('user_a')
    failWith = new Error('down')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await del()
    spy.mockRestore()
    expect(res.statusCode).toBe(500)
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('says so when the sign-in account was not deleted, and forgives one already gone', async () => {
    asUser('user_a')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    deleteUser.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 429 }))
    expect((await del()).statusCode).toBe(500)
    spy.mockRestore()
    deleteUser.mockRejectedValueOnce(Object.assign(new Error('not found'), { status: 404 }))
    expect((await del()).statusCode).toBe(200)
  })
})

describe('/api/data: what an error says', () => {
  it('keeps the database error out of the response', async () => {
    asUser('user_a')
    failWith = new Error('connect ECONNREFUSED postgres://someone:not-a-password@db.invalid/neondb')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await call({ headers: { authorization: 'Bearer t' } })
    spy.mockRestore()
    expect(res.statusCode).toBe(500)
    expect(res.payload).toEqual({ error: 'internal_error' })
    expect(JSON.stringify(res.payload)).not.toMatch(/not-a-password|postgres|ECONNREFUSED/)
  })
})
