import path from 'node:path'
import process from 'node:process'
import * as sass from 'sass'
import { describe, expect, it } from 'vitest'

/**
 * adminlte-colors.scss adds theme colours and `data-lte-primary`; _radius.scss
 * adds `data-lte-radius` to the core sheet. These tests compile the Sass (the
 * `--bs-` prefix is added later, by PostCSS, so names here have none) and hold
 * the output to the shape Bootstrap 6 expects.
 */

const compile = (entry: string): string =>
  sass.compile(path.resolve(process.cwd(), entry), {
    loadPaths: ['node_modules'],
    quietDeps: true
  }).css

// The nine values Bootstrap 6 gives each of its own theme colours.
const THEME_KEYS = ['base', 'fg', 'fg-emphasis', 'bg', 'bg-subtle', 'bg-muted', 'border', 'focus-ring', 'contrast']

const THEMES = ['blue', 'indigo', 'violet', 'purple', 'pink', 'orange', 'amber', 'lime', 'teal', 'brown']
const PRIMARIES: Record<string, string> = {
  blue: 'blue',
  indigo: 'indigo',
  violet: 'violet',
  purple: 'purple',
  pink: 'pink',
  orange: 'orange',
  teal: 'teal',
  neutral: 'inverse'
}

const rule = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector} {`)
  expect(start, `no rule for ${selector}`).toBeGreaterThan(-1)
  return css.slice(start, css.indexOf('}', start))
}

// Bootstrap 6 declares its :root tokens outside any cascade layer, and a
// layered rule can never override those. Find the layer a position is in.
const layerAt = (css: string, index: number): string | undefined => {
  let depth = 0
  const open: { layer?: string; depth: number }[] = []
  for (let i = 0; i < index; i++) {
    if (css[i] === '{') {
      const head = css.slice(css.lastIndexOf('\n', i) + 1, i).trim()
      const match = /^@layer\s+([\w-]+)/.exec(head)
      open.push({ layer: match?.[1], depth })
      depth++
    } else if (css[i] === '}') {
      depth--
      open.pop()
    }
  }

  return open.find(entry => entry.layer)?.layer
}

describe('adminlte-colors.css', () => {
  const css = compile('src/scss/adminlte-colors.scss')

  it('gives every theme colour the nine tokens Bootstrap uses', () => {
    const root = rule(css, ':root,\n:host')
    for (const theme of THEMES) {
      for (const key of THEME_KEYS) {
        expect(root, `--${theme}-${key}`).toContain(`--${theme}-${key}:`)
      }
    }
  })

  it('adds a theme class per colour that maps every --theme-* token', () => {
    for (const theme of THEMES) {
      const body = rule(css, `.theme-${theme}`)
      for (const key of THEME_KEYS) {
        expect(body).toContain(`--theme-${key}: var(--${theme}-${key});`)
      }
    }
  })

  it('points all nine primary tokens and the link colour at the chosen theme', () => {
    for (const [name, theme] of Object.entries(PRIMARIES)) {
      const body = rule(css, `:root[data-lte-primary=${name}],\n[data-lte-primary=${name}]`)
      for (const key of THEME_KEYS) {
        expect(body).toContain(`--primary-${key}: var(--${theme}-${key});`)
      }

      expect(body).toContain('--link-color: light-dark(var(--primary-bg), var(--primary-fg));')
    }
  })

  it('keeps the tokens and the primary rules outside cascade layers', () => {
    expect(layerAt(css, css.indexOf(':root,\n:host {'))).toBeUndefined()
    expect(layerAt(css, css.indexOf(':root[data-lte-primary=teal]'))).toBeUndefined()
    expect(layerAt(css, css.indexOf('.theme-teal {'))).toBe('helpers')
  })
})

describe('data-lte-radius', () => {
  const css = compile('src/scss/adminlte.scss')

  it('scales every radius step and leaves the pill alone', () => {
    const square = rule(css, '[data-lte-radius="0"]')
    const large = rule(css, '[data-lte-radius=lg]')
    for (let step = 1; step <= 9; step++) {
      expect(square).toContain(`--radius-${step}: 0rem;`)
      expect(large).toContain(`--radius-${step}:`)
    }

    expect(large).toContain('--radius-5: 0.75rem;')
    expect(square).not.toContain('--radius-pill')
  })

  it('sits outside cascade layers, after Bootstrap’s own radius tokens', () => {
    const index = css.indexOf('[data-lte-radius=sm]')
    expect(layerAt(css, index)).toBeUndefined()
    expect(index).toBeGreaterThan(css.indexOf('--radius-5: 0.5rem'))
  })
})
