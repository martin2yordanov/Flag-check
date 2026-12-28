import { describe, it, expect } from 'vitest'
import { frames, scrub, toEnvelope } from '../lib/reportError.js'

describe('what an error report carries', () => {
  it('never the words, mail or numbers of the person', () => {
    const text = scrub('Unexpected token \'И\', "Иван каза ivan@mail.bg" is not valid JSON at user_2abcdefghijklmnopqrstuvwxyz 0888123456 https://x.app/?a=1#share=abc')
    for (const part of ['Иван', 'каза', 'ivan', 'mail.bg', '0888', 'user_2', 'share=', 'a=1']) expect(text).not.toContain(part)
    expect(text).toContain('is not valid JSON')
  })

  it('keeps what is needed to find the fault', () => {
    expect(scrub(`Cannot read properties of undefined (reading 'items')`)).toContain("reading 'items'")
    expect(frames('Error: x\n    at save (https://a.app/assets/index-1.js:3:14)\n    at https://a.app/assets/index-1.js:9:2')).toEqual([
      { function: '?', filename: 'https://a.app/assets/index-1.js', lineno: 9, colno: 2, in_app: true },
      { function: 'save', filename: 'https://a.app/assets/index-1.js', lineno: 3, colno: 14, in_app: true },
    ])
    expect(frames('go@https://a.app/assets/i.js:1:2')[0].function).toBe('go')
  })

  it('tells Sentry not to write down the address', () => {
    const event = JSON.parse(toEnvelope(new Error('x'), '/').split('\n')[2])
    expect(event.sdk.settings.infer_ip).toBe('never')
    expect(event).not.toHaveProperty('user')
    expect(event).not.toHaveProperty('request')
  })
})
