import { describe, expect, it } from 'vitest'
import { LEGACY_STORAGE_KEY, loadLocal, saveLocal, storageKey } from '../lib/localStore.js'

function fakeStorage(init = {}, { full = false } = {}) {
  const m = new Map(Object.entries(init))
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (full) throw new Error('quota'); m.set(k, v) },
    removeItem: k => { m.delete(k) },
  }
}
const legacy = JSON.stringify({ profiles: [{ id: 'p', name: 'old', green: [{ id: 'g', text: 'x' }] }] })

describe('local copy', () => {
  it('the unscoped copy goes to the first account only', () => {
    const s = fakeStorage({ [LEGACY_STORAGE_KEY]: legacy })
    const first = loadLocal('user_a', () => s)
    expect(first.profiles[0].name).toBe('old')
    saveLocal('user_a', first, () => s)
    expect(loadLocal('user_a', () => s).profiles[0].name).toBe('old')
    expect(loadLocal('user_b', () => s).profiles[0].name).not.toBe('old')
  })

  it('keeps the unscoped copy when the new one could not be written', () => {
    const s = fakeStorage({ [LEGACY_STORAGE_KEY]: legacy }, { full: true })
    saveLocal('user_a', loadLocal('user_a', () => s), () => s)
    expect(s.getItem(storageKey('user_a'))).toBeNull()
    expect(s.getItem(LEGACY_STORAGE_KEY)).toBe(legacy)
  })

  it('starts empty instead of throwing when the browser blocks storage', () => {
    const blocked = () => { throw new Error('SecurityError') }
    expect(loadLocal('user_a', blocked).profiles).toHaveLength(1)
    expect(() => saveLocal('user_a', {}, blocked)).not.toThrow()
  })
})
