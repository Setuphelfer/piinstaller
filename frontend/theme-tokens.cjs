/**
 * Farb-Tokens der Setuphelfer-App, abgestimmt auf setuphelfer.de.
 *
 * Problem davor: Die meisten Seiten sind nur für das dunkle Thema geschrieben
 * (bg-slate-800, text-slate-300 …). Im hellen Thema blieben ihre Flächen dunkel.
 *
 * Lösung: Die Tailwind-Klassen bleiben, ihre Farbwerte kommen aus CSS-Variablen.
 *  - html.light: „dunkle" Flächen (600–950) werden hell, „helle" Schrift (50–400) wird dunkel.
 *  - html.dark:  Marken-Blau/-Grün und ein leicht blauer Grundton.
 *  - ohne Klasse (Dev-Cockpit): Rückfall auf die ursprünglichen Tailwind-Farben.
 *
 * Neue Oberflächen brauchen deshalb keine dark:-Doppelung; einfach wie bisher schreiben.
 * Doku: docs/design/APP_DESIGN_TOKENS_DE.md
 */
const tw = require('tailwindcss/colors')

const HUES = [
  'slate', 'sky', 'blue', 'cyan', 'indigo', 'violet', 'purple', 'pink', 'rose',
  'red', 'orange', 'amber', 'yellow', 'green', 'emerald', 'teal',
]
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

/** Marken-Skalen: Blau/Petrol und Grün wie auf der Website. */
const BRAND = {
  50: '#f1f7fd', 100: '#e3f0fb', 200: '#c5e1f6', 300: '#9accf0', 400: '#6aaee3', 500: '#3d8bd0',
  600: '#2f79bf', 700: '#295a84', 800: '#224a6d', 900: '#1c3b57', 950: '#12273b',
}
const GREEN = {
  50: '#eff8f3', 100: '#dcf0e5', 200: '#bce1cd', 300: '#8fcbad', 400: '#6cb591', 500: '#4b9b77',
  600: '#3b8263', 700: '#2f6b51', 800: '#275541', 900: '#1f4435', 950: '#122a20',
}
/** Kräftige Lila-/Indigo-Knöpfe konkurrieren mit der Hauptaktion: ruhiges Petrol. */
const PETROL_SOLIDS = { 600: '#295a84', 700: '#224a6d', 800: '#1c3b57' }

const base = (hue) => {
  if (hue === 'sky' || hue === 'blue') return BRAND
  if (hue === 'green' || hue === 'emerald') return GREEN
  if (['indigo', 'violet', 'purple'].includes(hue)) return { ...tw[hue], ...PETROL_SOLIDS }
  return tw[hue]
}

const DARK_SLATE = {
  bg: { 600: '#35506a', 700: '#263a4d', 800: '#1a2938', 900: '#111d2a', 950: '#0b141e' },
  text: { 500: '#8596a9' },
  border: { 600: '#3a5168', 700: '#2a3d50', 800: '#22323f' },
}
const LIGHT_SLATE = {
  bg: { 600: '#d3e0ec', 700: '#e6eef6', 800: '#ffffff', 900: '#f3f7fb', 950: '#ebf1f8' },
  text: { 50: '#1f2c3a', 100: '#1f2c3a', 200: '#2b3a4a', 300: '#40505f', 400: '#55677a', 500: '#5c6d7f' },
  border: { 500: '#b3c5d6', 600: '#c5d4e3', 700: '#d7e2ee', 800: '#e3ebf4' },
}

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`
}
const name = (kind, hue, shade) => `--sh-${kind}-${hue}-${shade}`

function shadeValue(theme, kind, hue, shade) {
  const b = base(hue)
  if (hue === 'slate') {
    const t = theme === 'light' ? LIGHT_SLATE : DARK_SLATE
    return t[kind][shade] || tw.slate[shade]
  }
  if (theme === 'dark') return b[shade]
  // Hell: getönte Flächen blass, Schrift darauf dunkel, Rahmen mittel
  if (kind === 'bg' && shade >= 900) return b[200]
  if (kind === 'text' && shade <= 200) return b[900]
  if (kind === 'text' && shade === 300) return b[800]
  if (kind === 'text' && shade <= 600) return b[700]
  if (kind === 'border' && shade >= 700) return b[300]
  return b[shade]
}

function varsFor(theme) {
  const out = {}
  for (const kind of ['bg', 'text', 'border'])
    for (const hue of HUES)
      for (const shade of SHADES) {
        const v = shadeValue(theme, kind, hue, shade)
        if (v !== tw[hue][shade]) out[name(kind, hue, shade)] = rgb(v)
      }
  return out
}

function scale(kind) {
  const out = {}
  for (const hue of HUES) {
    out[hue] = {}
    for (const shade of SHADES)
      out[hue][shade] = `rgb(var(${name(kind, hue, shade)}, ${rgb(tw[hue][shade])}) / <alpha-value>)`
  }
  return out
}

/** Kräftig gefüllte Flächen (Knöpfe): Schrift darauf bleibt auch im hellen Thema hell. */
function solidSelectors() {
  const sel = []
  const hues = HUES.filter((h) => h !== 'slate')
  for (const hue of hues)
    for (const shade of [500, 600, 700, 800]) {
      for (const a of ['', '\\/60', '\\/70', '\\/80', '\\/90']) {
        sel.push(`html.light .bg-${hue}-${shade}${a}`)
        sel.push(`html.light .hover\\:bg-${hue}-${shade}${a}:hover:not(:disabled)`)
      }
      sel.push(`html.light .from-${hue}-${shade}`)
    }
  return sel.join(', ')
}

function plugin({ addBase }) {
  const light = varsFor('light')
  const reset = { '--sh-on-surface': '255 255 255' }
  for (const k of Object.keys(light)) if (k.startsWith('--sh-text-')) reset[k] = 'initial'
  addBase({
    'html.dark': varsFor('dark'),
    'html.light': { ...light, '--sh-on-surface': rgb('#1f2c3a') },
    [solidSelectors()]: reset,
    // Deaktivierte Knöpfe mit disabled:bg-slate-* liegen wieder auf heller Fläche
    [[600, 700, 800].map((n) => `html.light .disabled\\:bg-slate-${n}:disabled`).join(', ')]: {
      '--sh-on-surface': rgb(LIGHT_SLATE.text[500]),
    },
  })
}

const text = scale('text')
module.exports = {
  plugin,
  colors: {
    backgroundColor: scale('bg'),
    gradientColorStops: scale('bg'),
    textColor: { ...text, white: 'rgb(var(--sh-on-surface, 255 255 255) / <alpha-value>)' },
    placeholderColor: text,
    borderColor: scale('border'),
    divideColor: scale('border'),
  },
}
