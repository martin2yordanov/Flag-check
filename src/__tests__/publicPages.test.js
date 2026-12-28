import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const read = f => readFileSync(f, 'utf8')
const index = read('index.html')
const { routes } = JSON.parse(read('vercel.json'))
const csp = Object.entries(routes[0].headers).find(([k]) => k.startsWith('Content-Security-Policy'))[1]
const hosts = html => [...html.matchAll(/(?:src|href)="(https:\/\/[^/"]+)[^"]*"[^>]*>/g)]
  .filter(m => /<(script|link)[^>]*$/.test(html.slice(0, m.index + 1)) && !/rel="canonical"/.test(html.slice(html.lastIndexOf('<', m.index), m.index)))
  .map(m => m[1])

describe('public pages', () => {
  it('links from the first screen lead to pages that exist', () => {
    for (const slug of ['privacy', 'terms', 'delete-account']) {
      expect(index).toContain(`href="/${slug}"`)
      expect(existsSync(`public/${slug}.html`)).toBe(true)
      expect(read('public/sitemap.xml')).toContain(`/${slug}</loc>`)
    }
  })

  it('has an offline page that needs nothing from the network, and the app opens it', () => {
    const app = JSON.parse(read('capacitor.config.json'))
    expect(app.server.errorPath).toBe('offline.html')
    const page = read('public/offline.html')
    expect(page).toContain(`var SITE = "${app.server.url}/"`)
    expect(page).not.toMatch(/(?:src|href)="(?!data:)/)
  })

  it('loads nothing from an address the policy does not list', () => {
    const pages = [index, ...readdirSync('public').filter(f => f.endsWith('.html')).map(f => read(`public/${f}`))]
    for (const host of pages.flatMap(hosts)) expect(csp).toContain(host)
    expect(read('src/index.css') + read('src/App.css')).not.toMatch(/@import|https:\/\//)
  })

  it('may send its error reports, and keeps files with a hash but never a missing one', () => {
    expect(csp).toContain(new URL(read('src/lib/reportError.js').match(/url: '([^']+)'/)[1]).origin)
    const files = routes.findIndex(r => r.handle === 'filesystem')
    const assets = routes.filter(r => r.src?.startsWith('^/assets/'))
    expect(assets.map(r => [routes.indexOf(r) < files, r.status, r.headers['Cache-Control']])).toEqual([
      [true, undefined, 'public, max-age=31536000, immutable'], [false, 404, 'no-store'],
    ])
    // offline.html is opened by the app from the phone, never by address.
    for (const f of readdirSync('public').filter(f => f.endsWith('.html') && f !== 'offline.html')) expect(new RegExp(routes[files + 1].src).test(`/${f.slice(0, -5)}`)).toBe(true)
  })

  it('says in the policy what the code sends out', () => {
    const policy = read('public/privacy.html')
    for (const word of ['Groq', 'последните 5 записа', 'грешки', 'Google', 'Франкфурт']) expect(policy.toLowerCase()).toContain(word.toLowerCase())
  })

  it('names the AI service that is really called', () => {
    const app = read('src/App.jsx')
    expect(app).toContain('api.groq.com')
    expect(app).not.toMatch(/Claude|ChatGPT|OpenAI|Gemini/)
  })

  it('shows the same text before and after the script runs', () => {
    const strip = html => html.replace(/<[^>]+>/g, '\n').split('\n').map(l => l.trim()).filter(Boolean)
    const intro = read('src/components/Intro.jsx')
    const lines = strip(index.slice(index.indexOf('<div class="auth-header">'), index.indexOf('<nav')))
    expect(lines.length).toBeGreaterThan(4)
    for (const line of lines) expect(intro).toContain(line)
  })
})
