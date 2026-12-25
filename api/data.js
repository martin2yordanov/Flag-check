// Vercel serverless function: GET/PUT user state and DELETE the account, scoped by Clerk user.
// Auth: Bearer <Clerk session token>. Storage: Neon Postgres (one row per user).
//
// The only id this file ever uses in a query is the `sub` of a verified session
// token. Nothing in the request body or the URL can name another user's row.

import { createClerkClient, verifyToken } from '@clerk/backend'
import { neon } from '@neondatabase/serverless'
import { authorizedParties, createRateLimiter, readJsonBody, validatePut } from './_lib/guard.js'

let sqlClient = null
function db() {
  // Created on first use so a missing DATABASE_URL is a logged 503, not a crash
  // while the module loads (which answers every request with an opaque 500).
  if (!sqlClient) sqlClient = neon(process.env.DATABASE_URL)
  return sqlClient
}

const allowRequest = createRateLimiter({ limit: 180, windowMs: 60_000 })

async function authUserId(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || ''
  const m = /^Bearer\s+(.+)$/i.exec(header)
  if (!m) return null
  try {
    const payload = await verifyToken(m[1], {
      secretKey: process.env.CLERK_SECRET_KEY,
      authorizedParties: authorizedParties(req.headers),
    })
    return payload?.sub || null
  } catch {
    return null
  }
}

// The stored row goes first. If the sign-in service then refuses, the person still has
// an account and can press the button again; the other way round, the row would be
// left with nobody able to ask for it.
async function deleteAccount(sql, userId) {
  await sql`DELETE FROM user_data WHERE user_id = ${userId}`
  try {
    await createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY }).users.deleteUser(userId)
  } catch (e) {
    if (e?.status !== 404) throw e // 404: an earlier attempt already deleted the user
  }
}

export default async function handler(req, res) {
  // No CORS headers on purpose: this is only called by the SPA on the same origin,
  // and without them a browser will not let another site read the answer.
  res.setHeader('Cache-Control', 'no-store')

  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PUT, DELETE')
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  if (!process.env.CLERK_SECRET_KEY || !process.env.DATABASE_URL) {
    console.error('api/data: CLERK_SECRET_KEY or DATABASE_URL is not set')
    res.status(503).json({ error: 'not_configured' })
    return
  }

  const userId = await authUserId(req)
  if (!userId) {
    res.status(401).json({ error: 'unauthorized' })
    return
  }

  if (!allowRequest(userId)) {
    res.setHeader('Retry-After', '60')
    res.status(429).json({ error: 'too_many_requests' })
    return
  }

  try {
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`SELECT data, updated_at FROM user_data WHERE user_id = ${userId}`
      if (rows.length === 0) {
        res.status(200).json({ data: null, updated_at: null })
        return
      }
      res.status(200).json({ data: rows[0].data, updated_at: rows[0].updated_at })
      return
    }

    if (req.method === 'DELETE') {
      await deleteAccount(sql, userId)
      res.status(200).json({ ok: true })
      return
    }

    // PUT
    const parsed = readJsonBody(req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }
    const put = validatePut(parsed.body)
    if (!put.ok) {
      res.status(put.status).json({ error: put.error })
      return
    }
    const { data, baseUpdatedAt, force } = put

    // Optimistic concurrency: the client sends the updated_at it last saw.
    // `force` skips the check (explicit user "overwrite anyway"). When neither
    // is provided we keep the legacy last-write-wins behaviour.
    if (!force && baseUpdatedAt !== null) {
      const existing = await sql`SELECT updated_at FROM user_data WHERE user_id = ${userId}`
      const serverUpdatedAt = existing[0]?.updated_at ?? null
      const same = serverUpdatedAt === null
        ? false // row appeared since the client thought it had a base — treat as conflict
        : new Date(serverUpdatedAt).getTime() === new Date(baseUpdatedAt).getTime()
      if (serverUpdatedAt !== null && !same) {
        const rows = await sql`SELECT data, updated_at FROM user_data WHERE user_id = ${userId}`
        res.status(409).json({
          error: 'conflict',
          data: rows[0]?.data ?? null,
          updated_at: rows[0]?.updated_at ?? null,
        })
        return
      }
    }

    const rows = await sql`
      INSERT INTO user_data (user_id, data, updated_at)
      VALUES (${userId}, ${data}, NOW())
      ON CONFLICT (user_id) DO UPDATE
        SET data = EXCLUDED.data, updated_at = NOW()
      RETURNING updated_at
    `
    res.status(200).json({ ok: true, updated_at: rows[0].updated_at })
  } catch (e) {
    // The detail stays in the function log. A database error names tables, hosts
    // and sometimes the connection string, and none of that is the caller's business.
    console.error('api/data error:', e)
    res.status(500).json({ error: 'internal_error' })
  }
}
