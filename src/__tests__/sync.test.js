import { describe, expect, it, vi } from 'vitest'
import { sameData, stableStringify, withDeadline } from '../lib/sync.js'

describe('withDeadline: nothing waits on Clerk or the network for ever', () => {
  it('passes a value that arrives in time', async () => {
    await expect(withDeadline(Promise.resolve('tok'), 50)).resolves.toBe('tok')
  })
  it('passes a rejection through unchanged', async () => {
    await expect(withDeadline(Promise.reject(new Error('boom')), 50)).rejects.toThrow('boom')
  })
  it('rejects a promise that never settles', async () => {
    vi.useFakeTimers()
    try {
      const p = withDeadline(new Promise(() => {}), 8000, 'getToken')
      const seen = expect(p).rejects.toThrow('getToken after 8000 ms')
      await vi.advanceTimersByTimeAsync(8000)
      await seen
    } finally {
      vi.useRealTimers()
    }
  })
  it('accepts a plain value as well as a promise', async () => {
    await expect(withDeadline('now', 50)).resolves.toBe('now')
  })
})

describe('stableStringify: comparing the local copy with what Postgres returns', () => {
  it('does not care about key order, at any depth', () => {
    const a = { profiles: [{ id: 'p', name: 'A', green: [{ id: 1, text: 'x' }] }], gender: 'male' }
    const b = { gender: 'male', profiles: [{ green: [{ text: 'x', id: 1 }], name: 'A', id: 'p' }] }
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b))
    expect(sameData(a, b)).toBe(true)
  })
  it('does care about array order and about values', () => {
    expect(sameData({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
    expect(sameData({ a: 1 }, { a: '1' })).toBe(false)
    expect(sameData({ a: null }, { a: 0 })).toBe(false)
  })
  it('treats an undefined field like a missing one, as JSON does', () => {
    expect(sameData({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(stableStringify([undefined, 1])).toBe('[null,1]')
  })
})
