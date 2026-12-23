// Pure data model for Flag Check: the shape of the stored state, how stored or
// imported data is repaired on the way in, and how the compatibility number is
// computed. No React and no browser APIs in here, so it is unit-tested directly
// (src/__tests__/model.test.js).

export const DEFAULT_GREEN = []
export const DEFAULT_RED = []

export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2,8)}`
export const today = () => new Date().toISOString().slice(0,10)

export const LISTS = ['green', 'red', 'musthaves', 'dealbreakers']
export const CATEGORIES = [
  { id: 'sex', label: 'Секс', color: '#ff5d8f', icon: '🔥' },
  { id: 'eq', label: 'Емоционална интелигентност', color: '#579bfc', icon: '🧠' },
  { id: 'qualities', label: 'Качества', color: '#00c875', icon: '⭐' },
  { id: 'personal', label: 'Личен живот', color: '#a25ddc', icon: '🏠' },
]
export const CATEGORY_IDS = CATEGORIES.map(c => c.id)
export const DEFAULT_CATEGORY = 'personal'

export const newItem = (text) => ({
  id: uid(), text, rating: 0, weight: 2, category: DEFAULT_CATEGORY, note: '', ratedAt: null,
})
export const makeItems = (texts) => texts.map(newItem)

export const makeProfile = (name) => ({
  id: uid(), name, createdAt: Date.now(),
  green: makeItems(DEFAULT_GREEN),
  red: makeItems(DEFAULT_RED),
  musthaves: [],
  dealbreakers: [],
  history: [],
  journal: [],
})

// Stored state comes from three places the app does not control: an old
// localStorage entry, the server copy, and a JSON file the user imports. A value
// of the wrong type in any of them used to throw during render — and because the
// state is saved and synced as soon as it is set, one bad import left the account
// on a blank screen on every device. So everything is repaired on the way in.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const objects = (v) => (Array.isArray(v) ? v.filter(isObj) : [])
const text = (v) => (typeof v === 'string' ? v : (v === null || v === undefined || typeof v === 'object') ? '' : String(v))
const validId = (v) => (typeof v === 'string' && v !== '') || (typeof v === 'number' && Number.isFinite(v))

export const normalizeItem = (i) => {
  const rawRating = typeof i.rating === 'number'
    ? i.rating
    : (i.checked ? 3 : 0)
  // Ratings are whole numbers 0-5 (0 = not rated yet).
  const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(0, Math.round(rawRating))) : 0
  const ratedAt = i.ratedAt ?? i.checkedAt ?? null
  // Per-item numeric weight 1-3 is the only importance signal now.
  // Clamp legacy values (old 1-5 scale) into the new 1-3 range so prior data keeps its high-importance intent.
  const weight = (typeof i.weight === 'number' && Number.isFinite(i.weight)) ? Math.min(3, Math.max(1, Math.round(i.weight))) : 2
  const category = CATEGORY_IDS.includes(i.category) ? i.category : DEFAULT_CATEGORY
  return {
    ...i,
    id: validId(i.id) ? i.id : uid(),
    text: text(i.text),
    note: text(i.note),
    rating,
    ratedAt,
    weight,
    category,
  }
}

export function normalizeState(p) {
  if (!isObj(p)) return null
  const profiles = objects(p.profiles)
  if (!profiles.length) return null
  p.profiles = profiles
  p.profiles.forEach((pr, idx) => {
    if (!validId(pr.id)) pr.id = uid()
    pr.name = (typeof pr.name === 'string' && pr.name.trim()) ? pr.name : `Профил ${idx + 1}`
    pr.green = objects(pr.green).map(normalizeItem)
    pr.red = objects(pr.red).map(normalizeItem)
    pr.musthaves = objects(pr.musthaves).map(normalizeItem)
    pr.dealbreakers = objects(pr.dealbreakers).map(normalizeItem)
    // Migrate legacy red items flagged dealbreaker:true into the dealbreakers list.
    const legacyDB = pr.red.filter(i => i.dealbreaker)
    if (legacyDB.length) {
      pr.red = pr.red.filter(i => !i.dealbreaker)
      pr.dealbreakers = [...pr.dealbreakers, ...legacyDB.map(({ dealbreaker, ...rest }) => rest)]
    }
    // A snapshot without a time or a score cannot be drawn on the history chart.
    pr.history = objects(pr.history).filter(h => Number.isFinite(h.t) && Number.isFinite(h.compat))
    pr.journal = objects(pr.journal).map(j => ({
      ...j,
      id: validId(j.id) ? j.id : uid(),
      t: Number.isFinite(j.t) ? j.t : Date.now(),
      text: text(j.text),
      mood: text(j.mood),
    }))
  })
  p.streak = (isObj(p.streak) && Number.isFinite(p.streak.count))
    ? { count: p.streak.count, lastDay: typeof p.streak.lastDay === 'string' ? p.streak.lastDay : null }
    : { count: 0, lastDay: null }
  p.apiKey = typeof p.apiKey === 'string' ? p.apiKey : ''
  // Positions matter (slot 0 and slot 1 of the compare view), so a bad entry is blanked, not removed.
  p.compareIds = Array.isArray(p.compareIds) ? p.compareIds.map(v => (validId(v) ? v : null)) : []
  p.gender = (p.gender === 'male' || p.gender === 'female') ? p.gender : 'female'
  // Existing users (already have any flags/history) skip onboarding.
  if (typeof p.onboarded !== 'boolean') {
    p.onboarded = p.profiles.some(pr =>
      (pr.green?.length || pr.red?.length || pr.musthaves?.length || pr.dealbreakers?.length || pr.history?.length))
  }
  if (typeof p.tourSeen !== 'boolean') p.tourSeen = false
  return p
}

// A backup file gets mailed and shared; the AI key stays out of it. On the way in
// the key on this account is kept whatever the file says: a file from someone else
// must not decide which AI account these notes are sent to.
export function backupOf(state) {
  const { apiKey: _apiKey, ...rest } = state
  return rest
}
export function restoreBackup(raw, current) {
  const norm = normalizeState(raw)
  return norm && { ...norm, apiKey: current?.apiKey || '' }
}

export function defaultState() {
  const def = makeProfile('Профил 1')
  return { profiles: [def], activeId: def.id, streak: { count: 0, lastDay: null }, apiKey: '', compareIds: [], gender: 'female', onboarded: false, tourSeen: false }
}

// Each flag contributes rating × per-item weight (1-3).
export const itemScore = (i) => i.rating * (i.weight || 2)
export const itemMax = (i) => 5 * (i.weight || 2)
// Must-haves and dealbreakers are higher-stakes criteria, so their weight counts
// for 1.5× in the green/red point ratio (decision-theory: critical criteria carry
// more weight in the compensatory part, on top of the dealbreaker gate).
export const SPECIAL_MULT = 1.5
export const itemPoints = (i, special) => itemScore(i) * (special ? SPECIAL_MULT : 1)
export const itemPointsMax = (i, special) => itemMax(i) * (special ? SPECIAL_MULT : 1)

// Stable sort by weight desc (3 on top → 1 at bottom); equal weights keep their
// manual (array) order, so manual reordering within a weight group is preserved.
export const byWeightDesc = (items) => [...items].sort((a, b) => (b.weight || 2) - (a.weight || 2))

export function computeStats(profile) {
  const g = [...(profile.green || []).map(i => ({ ...i, _sp: false })), ...(profile.musthaves || []).map(i => ({ ...i, _sp: true }))]
  const r = [...(profile.red || []).map(i => ({ ...i, _sp: false })), ...(profile.dealbreakers || []).map(i => ({ ...i, _sp: true }))]
  const gMax = g.reduce((s,i)=>s + itemPointsMax(i, i._sp), 0) || 1
  const gScore = g.reduce((s,i)=>s + itemPoints(i, i._sp), 0)
  const rMax = r.reduce((s,i)=>s + itemPointsMax(i, i._sp), 0) || 1
  const rScore = r.reduce((s,i)=>s + itemPoints(i, i._sp), 0)
  const greenPct = Math.round((gScore / gMax) * 100)
  const redPct = Math.round((rScore / rMax) * 100)

  // Compatibility - count ONLY rated flags (rating > 0); unrated/empty flags
  // are excluded from the equation. Blends:
  //   (a) intensityShare = green weighted points / (green + red points)  [70%]
  //   (b) countShare     = # rated green flags / (rated green + red)     [30%]
  // then applies a Bayesian shrinkage toward neutral 0.5 (IMDb/Evan-Miller style)
  // so a couple of rated flags don't produce an overconfident score.
  const ratedG = g.filter(i => i.rating > 0)
  const ratedR = r.filter(i => i.rating > 0)
  const nG = ratedG.length, nR = ratedR.length, n = nG + nR
  const countShare = (nG + nR) > 0 ? nG / (nG + nR) : 0.5
  // Core: log-odds (Bradley–Terry) curve on weighted points, anchored to
  // Gottman's 5:1 positivity ratio research — G:R of 5:1 ≈ 86%, 1:1 = 50%,
  // 2:1 ≈ 69%. The "nobody is perfect" prior adds 8% virtual red points, so
  // even an all-green profile tops out around ~94% (100% doesn't exist).
  const K = 1.15
  const Geff = gScore
  const Reff = rScore + 0.05 * gScore + 0.5
  const core = Geff > 0 ? Math.pow(Geff, K) / (Math.pow(Geff, K) + Math.pow(Reff, K)) : 0.5
  const blended = 0.85 * core + 0.15 * countShare
  const PRIOR_STRENGTH = 3 // "virtual" neutral flags; mild pull to 50% on thin data
  const shrunk = (n * blended + PRIOR_STRENGTH * 0.5) / (n + PRIOR_STRENGTH)
  // Optimism / benefit-of-the-doubt: a gentle concave lift so the mid-range
  // reads more favourably (people tend to under-rate). Lifts 0.50→0.55,
  // 0.40→0.45; leaves the extremes (0 and 1) untouched.
  const optimistic = Math.pow(shrunk, 0.86)
  const compatRaw = Math.max(0, Math.min(100, Math.round(optimistic * 100)))

  // Gates affect the number softly: penalties are mild, diminishing and bounded.
  const triggeredDealbreakers = (profile.dealbreakers || []).filter(i => i.rating > 0).map(i => i.text)
  const unmetMusthaves = (profile.musthaves || []).filter(i => i.rating === 0).map(i => i.text)
  // Only TRIGGERED dealbreakers reduce the score, gently and bounded: ×0.93 each,
  // never below ×0.78 total. Unmet must-haves are NOT penalised (rating 0 just
  // means "not evaluated yet") — they stay an informational warning only.
  const dbFactor = Math.max(0.78, Math.pow(0.93, triggeredDealbreakers.length))
  const gateFactor = dbFactor
  const compat = Math.max(0, Math.min(100, Math.round(optimistic * gateFactor * 100)))
  const confidence = Math.round((n / (n + PRIOR_STRENGTH)) * 100)
  const gCount = nG, rCount = nR
  const intensityShare = core

  // Per-category green share among rated flags - exposes where it's strong/weak.
  const categoryScores = CATEGORIES.map(cat => {
    const cg = ratedG.filter(i => i.category === cat.id).reduce((s,i)=>s + itemPoints(i, i._sp), 0)
    const cr = ratedR.filter(i => i.category === cat.id).reduce((s,i)=>s + itemPoints(i, i._sp), 0)
    const rated = ratedG.filter(i => i.category === cat.id).length + ratedR.filter(i => i.category === cat.id).length
    return { ...cat, share: (cg + cr) > 0 ? Math.round((cg / (cg + cr)) * 100) : null, rated }
  })

  return {
    greenChecked: g.filter(i=>i.rating > 0).length, greenTotal: g.length,
    redChecked: r.filter(i=>i.rating > 0).length, redTotal: r.length,
    greenPct, redPct, compat, compatRaw, gateFactor, confidence, ratedCount: n,
    triggeredDealbreakers, unmetMusthaves, categoryScores,
    intensityShare: Math.round(intensityShare * 100), countShare: Math.round(countShare * 100),
    gCount, rCount,
    // Weighted-point breakdown so the compatibility number is transparent (rounded for display).
    gScore: Math.round(gScore), gMax: Math.round(gMax), rScore: Math.round(rScore), rMax: Math.round(rMax),
  }
}

// Verdict thresholds, surfaced in the UI legend so the bands aren't magic numbers.
export const RED_ALERT_PCT = 40
export const VERDICT_BANDS = [
  { min: 70, key: 'v70', cls: 'verdict-green' },
  { min: 50, key: 'v50', cls: 'verdict-yellow' },
  { min: 30, key: 'v30', cls: 'verdict-yellow' },
  { min: 0,  key: 'v0', cls: 'verdict-red' },
]

export function trendFor(profile) {
  const h = profile.history || []
  if (h.length < 2) return null
  const last = h[h.length - 1].compat
  const prev = h[h.length - 2].compat
  const d = last - prev
  if (Math.abs(d) < 3) return null
  return d > 0 ? { dir: 'up', d } : { dir: 'down', d }
}

export function verdictFor(compat, redPct, t) {
  if (redPct >= RED_ALERT_PCT) return { text: t('vRun'), cls: 'verdict-red' }
  const b = VERDICT_BANDS.find(b => compat >= b.min) || VERDICT_BANDS[VERDICT_BANDS.length - 1]
  return { text: t(b.key), cls: b.cls }
}
