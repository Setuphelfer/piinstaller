import { describe, expect, it } from 'vitest'
// @ts-expect-error CommonJS-Konfigurationsmodul ohne Typen
import tokens from '../../../theme-tokens.cjs'

type Vars = Record<string, string>

function collect(): Record<string, Vars> {
  const out: Record<string, Vars> = {}
  tokens.plugin({ addBase: (rules: Record<string, Vars>) => Object.assign(out, rules) })
  return out
}

const lum = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map((v) => {
    const c = Number(v) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const fallback = (value: string) => /, (\d+ \d+ \d+)\)/.exec(value)![1]

describe('theme-tokens', () => {
  const rules = collect()

  it.each(['html.light', 'html.dark'])('%s: Schrift ist auf allen App-Flächen lesbar (WCAG AA)', (theme) => {
    const vars = rules[theme]
    const get = (kind: 'bg' | 'text', shade: number) => {
      const scale = kind === 'bg' ? tokens.colors.backgroundColor : tokens.colors.textColor
      return vars[`--sh-${kind}-slate-${shade}`] ?? fallback(scale.slate[shade])
    }
    for (const bg of [800, 900, 950]) {
      for (const text of [100, 200, 300, 400, 500]) {
        expect(contrast(get('text', text), get('bg', bg)), `text-${text} auf bg-${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('ohne Themenklasse gelten die ursprünglichen Tailwind-Farben (Dev-Cockpit)', () => {
    expect(rules[':root']).toBeUndefined()
    expect(fallback(tokens.colors.backgroundColor.slate[800])).toBe('30 41 59')
    expect(fallback(tokens.colors.textColor.sky[400])).toBe('56 189 248')
  })
})
