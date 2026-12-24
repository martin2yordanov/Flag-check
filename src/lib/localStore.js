// The copy of the state kept in this browser. The storage is passed in so this is
// tested without a browser (src/__tests__/localStore.test.js), and as a function
// because reading `localStorage` itself throws when site data is blocked.
import { defaultState, normalizeState } from './model.js'

const STORAGE_KEY_PREFIX = 'flag-check-v3'
export const LEGACY_STORAGE_KEY = 'flag-check-v3'
export const storageKey = (userId) => userId ? `${STORAGE_KEY_PREFIX}:${userId}` : STORAGE_KEY_PREFIX

export function loadLocal(userId, getStorage = () => localStorage) {
  // Prefer user-namespaced key; fall back to legacy unscoped key once for migration.
  try {
    const storage = getStorage()
    const ns = storage.getItem(storageKey(userId))
    if (ns) {
      const p = normalizeState(JSON.parse(ns))
      if (p) return p
    }
    if (userId) {
      const legacy = storage.getItem(LEGACY_STORAGE_KEY)
      if (legacy) {
        const p = normalizeState(JSON.parse(legacy))
        if (p) return p
      }
    }
  } catch {}
  return defaultState()
}

// After the account is deleted: this browser forgets it too.
export function clearLocal(userId, getStorage = () => localStorage) {
  try {
    const storage = getStorage()
    storage.removeItem(storageKey(userId))
    storage.removeItem(LEGACY_STORAGE_KEY)
    storage.removeItem(aiConsentKey(userId))
  } catch {}
}

// The „yes“ to sending a profile to the outside AI. Kept in this browser and per
// account, not in the synced state: another device asks again.
export const aiConsentKey = (userId) => `flag-check-ai-consent:${userId}`

export function saveLocal(userId, state, getStorage = () => localStorage) {
  try {
    const storage = getStorage()
    storage.setItem(storageKey(userId), JSON.stringify(state))
    // The old unscoped copy now lives under this account. Left behind, it would be
    // loaded for the next account that signs in on this browser.
    if (userId) storage.removeItem(LEGACY_STORAGE_KEY)
  } catch {}
}
