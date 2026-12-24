import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const read = f => readFileSync(f, 'utf8')
const index = read('index.html')
const csp = JSON.parse(read('vercel.json')).headers[0].headers.find(h => h.key.startsWith('Content-Security-Policy')).value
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

  it('loads nothing from an address the policy does not list', () => {
    const pages = [index, ...readdirSync('public').filter(f => f.endsWith('.html')).map(f => read(`public/${f}`))]
    for (const host of pages.flatMap(hosts)) expect(csp).toContain(host)
    expect(read('src/index.css') + read('src/App.css')).not.toMatch(/@import|https:\/\//)
  })

  it('says in the policy what the code sends out', () => {
    const policy = read('public/privacy.html')
    for (const word of ['Groq', 'последните 5 записа', 'статистика', 'Google', 'Франкфурт']) expect(policy.toLowerCase()).toContain(word.toLowerCase())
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
