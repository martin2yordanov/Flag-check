import { describe, expect, it } from 'vitest'
import {
  backupOf, restoreBackup, computeStats, defaultState, normalizeItem, normalizeState, trendFor, verdictFor, RED_ALERT_PCT,
} from '../lib/model.js'

const flag = (over = {}) => ({ id: 'f' + Math.random(), text: 'x', rating: 0, weight: 2, category: 'personal', note: '', ratedAt: null, ...over })
const profile = (over = {}) => ({ id: 'p1', name: 'A', green: [], red: [], musthaves: [], dealbreakers: [], history: [], journal: [], ...over })

describe('normalizeState: stored and imported data is repaired, never trusted', () => {
  it('refuses what is not a state at all', () => {
    for (const bad of [null, undefined, 'x', 7, [], {}, { profiles: [] }, { profiles: 'abc' }, { profiles: [null, 3] }]) {
      expect(normalizeState(bad)).toBeNull()
    }
  })

  it('survives every wrong type an import file can carry and still renders', () => {
    const s = normalizeState({
      profiles: [
        null,
        'junk',
        {
          name: 42,
          green: [null, 'a', { text: 5, rating: 'x', weight: 99, note: { a: 1 }, category: 'nope' }, { text: 'ok', rating: 12 }],
          red: 'not-a-list',
          musthaves: { 0: 'x' },
          history: [{ t: 'yesterday', compat: 50 }, { t: 1700000000000, compat: 61 }, null],
          journal: [{ text: null }, 'x', { id: 'j1', t: 5, text: 'hello', mood: 3 }],
        },
      ],
      streak: 'lots',
      apiKey: { secret: true },
      compareIds: [undefined, 'p2', {}],
      gender: 'other',
    })
    expect(s.profiles).toHaveLength(1)
    const p = s.profiles[0]
    expect(p.name).toBe('Профил 1')
    expect(typeof p.id).toBe('string')
    expect(p.green).toHaveLength(2)
    expect(p.green[0]).toMatchObject({ text: '5', rating: 0, weight: 3, note: '', category: 'personal' })
    expect(p.green[1].rating).toBe(5) // clamped to the 0-5 scale
    expect(p.green.every(i => i.id)).toBe(true)
    expect(p.red).toEqual([])
    expect(p.musthaves).toEqual([])
    expect(p.dealbreakers).toEqual([])
    expect(p.history).toEqual([{ t: 1700000000000, compat: 61 }])
    expect(p.journal).toHaveLength(2)
    expect(p.journal[0].text).toBe('')
    expect(p.journal[1]).toMatchObject({ id: 'j1', t: 5, text: 'hello', mood: '3' })
    expect(s.streak).toEqual({ count: 0, lastDay: null })
    expect(s.apiKey).toBe('')
    expect(s.compareIds).toEqual([null, 'p2', null]) // positions kept: slot 0 and slot 1
    expect(s.gender).toBe('female')
    // and the repaired state can be scored without throwing
    expect(() => computeStats(p)).not.toThrow()
  })

  it('leaves a healthy state as it was', () => {
    const before = defaultState()
    before.profiles[0].green.push(flag({ id: 'g1', text: 'Слуша', rating: 4, weight: 3, category: 'eq', note: 'n' }))
    const copy = JSON.parse(JSON.stringify(before))
    expect(normalizeState(copy)).toEqual(before)
  })

  it('moves a legacy dealbreaker out of the red list', () => {
    const s = normalizeState({ profiles: [profile({ red: [flag({ id: 'r1', dealbreaker: true }), flag({ id: 'r2' })] })] })
    expect(s.profiles[0].red.map(i => i.id)).toEqual(['r2'])
    expect(s.profiles[0].dealbreakers.map(i => i.id)).toEqual(['r1'])
    expect(s.profiles[0].dealbreakers[0]).not.toHaveProperty('dealbreaker')
  })

  it('maps the old checkbox onto a rating and the old 1-5 weight onto 1-3', () => {
    expect(normalizeItem({ id: 1, text: 'a', checked: true, weight: 5 })).toMatchObject({ rating: 3, weight: 3 })
    expect(normalizeItem({ id: 1, text: 'a' })).toMatchObject({ rating: 0, weight: 2 })
  })

  it('skips onboarding for someone who already has flags, not for a new account', () => {
    expect(normalizeState({ profiles: [profile({ green: [flag()] })] }).onboarded).toBe(true)
    expect(normalizeState({ profiles: [profile()] }).onboarded).toBe(false)
  })
})

describe('computeStats: the compatibility number', () => {
  it('is neutral with nothing rated and never NaN on an empty profile', () => {
    const s = computeStats(profile())
    expect(s.compat).toBeGreaterThanOrEqual(50)
    expect(s.compat).toBeLessThanOrEqual(60)
    expect(s.confidence).toBe(0)
    for (const v of Object.values(s)) if (typeof v === 'number') expect(Number.isNaN(v)).toBe(false)
  })

  it('goes up with green and down with red', () => {
    const greens = [flag({ rating: 5 }), flag({ rating: 4 }), flag({ rating: 5 })]
    const allGreen = computeStats(profile({ green: greens })).compat
    const mixed = computeStats(profile({ green: greens, red: [flag({ rating: 5 }), flag({ rating: 5 })] })).compat
    const allRed = computeStats(profile({ red: [flag({ rating: 5 }), flag({ rating: 5 }), flag({ rating: 5 })] })).compat
    expect(allGreen).toBeGreaterThan(mixed)
    expect(mixed).toBeGreaterThan(allRed)
    expect(allGreen).toBeLessThan(100) // "nobody is perfect" prior
    expect(allRed).toBeGreaterThanOrEqual(0)
  })

  it('ignores unrated flags in the score but counts them in the totals', () => {
    const rated = profile({ green: [flag({ rating: 4 })], red: [flag({ rating: 2 })] })
    const withUnrated = profile({ green: [...rated.green, flag(), flag()], red: [...rated.red, flag()] })
    expect(computeStats(withUnrated).compat).toBe(computeStats(rated).compat)
    expect(computeStats(withUnrated)).toMatchObject({ greenTotal: 3, greenChecked: 1, redTotal: 2, redChecked: 1 })
  })

  it('weighs a heavier flag more', () => {
    const light = computeStats(profile({ green: [flag({ rating: 5, weight: 1 })], red: [flag({ rating: 5, weight: 3 })] })).compat
    const heavy = computeStats(profile({ green: [flag({ rating: 5, weight: 3 })], red: [flag({ rating: 5, weight: 1 })] })).compat
    expect(heavy).toBeGreaterThan(light)
  })

  it('a triggered dealbreaker lowers the score, mildly and with a floor', () => {
    const base = { green: [flag({ rating: 5 }), flag({ rating: 5 }), flag({ rating: 5 })] }
    const none = computeStats(profile(base))
    const one = computeStats(profile({ ...base, dealbreakers: [flag({ text: 'лъже', rating: 1 })] }))
    expect(one.triggeredDealbreakers).toEqual(['лъже'])
    expect(one.compat).toBeLessThan(none.compat)
    const many = computeStats(profile({ ...base, dealbreakers: Array.from({ length: 12 }, () => flag({ rating: 1 })) }))
    expect(many.gateFactor).toBe(0.78)
  })

  it('an unrated must-have is a warning, not a penalty', () => {
    const base = { green: [flag({ rating: 4 })], red: [flag({ rating: 2 })] }
    const s = computeStats(profile({ ...base, musthaves: [flag({ text: 'иска деца' })] }))
    expect(s.unmetMusthaves).toEqual(['иска деца'])
    expect(s.gateFactor).toBe(1)
    expect(s.compat).toBe(computeStats(profile(base)).compat)
  })

  it('stays inside 0-100 whatever is thrown at it', () => {
    const many = (n, rating) => Array.from({ length: n }, () => flag({ rating, weight: 3 }))
    for (const p of [profile({ green: many(200, 5) }), profile({ red: many(200, 5) }), profile({ green: many(1, 1), red: many(300, 5) })]) {
      const { compat, greenPct, redPct } = computeStats(p)
      for (const v of [compat, greenPct, redPct]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(100)
      }
    }
  })
})

describe('verdict and trend', () => {
  const t = (k) => k
  it('too much red wins over a high score', () => {
    expect(verdictFor(90, RED_ALERT_PCT, t)).toEqual({ text: 'vRun', cls: 'verdict-red' })
  })
  it('picks the band by the score', () => {
    expect(verdictFor(70, 0, t).text).toBe('v70')
    expect(verdictFor(69, 0, t).text).toBe('v50')
    expect(verdictFor(30, 0, t).text).toBe('v30')
    expect(verdictFor(0, 0, t).text).toBe('v0')
  })
  it('reports a trend only for a real change between the last two snapshots', () => {
    expect(trendFor(profile())).toBeNull()
    expect(trendFor(profile({ history: [{ t: 1, compat: 50 }, { t: 2, compat: 52 }] }))).toBeNull()
    expect(trendFor(profile({ history: [{ t: 1, compat: 50 }, { t: 2, compat: 60 }] }))).toEqual({ dir: 'up', d: 10 })
    expect(trendFor(profile({ history: [{ t: 1, compat: 60 }, { t: 2, compat: 50 }] }))).toEqual({ dir: 'down', d: -10 })
  })
})

describe('backup file', () => {
  it('does not carry the AI key', () => {
    const state = normalizeState({ profiles: [profile()], apiKey: 'test-key' })
    const file = JSON.stringify(backupOf(state))
    expect(file).not.toContain('test-key')
    expect(file).not.toContain('apiKey')
    expect(state.apiKey).toBe('test-key')
  })

  it('restores the profiles and keeps the key already on this account', () => {
    const file = { profiles: [profile({ name: 'B' })], apiKey: 'from-the-file' }
    expect(restoreBackup(file, { apiKey: 'mine' })).toMatchObject({ apiKey: 'mine', profiles: [{ name: 'B' }] })
    expect(restoreBackup(file, { apiKey: '' }).apiKey).toBe('')
    expect(restoreBackup({ profiles: [] }, { apiKey: 'mine' })).toBeNull()
  })
})
