/**
 * Draws the pictures the README is made of, from mohanadtarek.com itself:
 *
 * - land-{light,dark}.svg: the home page's first screen. The land from the
 *   site's own scene (homeScene in src/design/illustration/scenes.ts, the
 *   same marks the page draws), and the name where the page sets it.
 * - chapter-{title}-{wide,narrow}-{light,dark}.svg: a part's heading as the home page sets
 *   one (components/chapter.tsx): the title, and a line ruled with the reed
 *   pen running on from it to the edge of the column.
 *
 * GitHub shows a README in its own fonts and colours, so nothing here is CSS:
 * the type is traced by scripts/type.py (type/outlines.json) and the colours
 * are the site's tokens, written out for each scheme. The sky is left clear,
 * as on the site, where the page itself is the sky.
 *
 * Run by hand from a mohanadtarek.com checkout, so its `@/` imports resolve,
 * after scripts/type.py:
 *
 *     cd ../mohanadtarek.com && npx tsx ../mohanvd/scripts/land.mts
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SITE = process.cwd()
const OUT = resolve(ROOT, 'art')

const { homeScene } = await import(resolve(SITE, 'src/design/illustration/scenes.ts'))
const { sketch } = await import(resolve(SITE, 'src/design/illustration/pen.ts'))
const { illustration, palette } = await import(resolve(SITE, 'src/design/tokens.ts'))

type Scheme = 'light' | 'dark'
type Outline = { g: string; width: number; baseline: number; height?: number }
const outlines: { name: Outline[]; chapters: Record<string, Outline> } = JSON.parse(
  readFileSync(resolve(ROOT, 'type/outlines.json'), 'utf8'),
)

/** Two hex colours mixed, `amount` of the first (as svg.ts in the site). */
function mix(a: string, b: string, amount: number) {
  const ch = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const [x, y] = [ch(a), ch(b)]
  return `#${x.map((c, i) => Math.round(c * amount + y[i] * (1 - amount)).toString(16).padStart(2, '0')).join('')}`
}

/** A mark's ink in one scheme: what the page's CSS variables resolve to. */
function colour(ink: string, scheme: Scheme): string {
  if (ink.startsWith('tone-')) return illustration.tone[ink.slice(5)]
  switch (ink) {
    case 'ink':
      return illustration.ink
    case 'red':
      return illustration.red
    case 'page':
      return palette[scheme].fg
    case 'paper':
    case 'sheet':
    case 'depth':
    case 'sun':
      return illustration[ink][scheme]
    default:
      return mix(illustration.ink, illustration.sheet[scheme], Number.parseFloat(illustration.faint) / 100)
  }
}

const head = (w: number, h: number, title: string, note: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t">\n` +
  `<!-- ${note} -->\n<title id="t">${title}</title>\n`

mkdirSync(OUT, { recursive: true })

// ---------------------------------------------------------------- the land
{
  const scene = homeScene('wide')
  const at = scene.at.name
  for (const scheme of ['light', 'dark'] as const) {
    const marks = scene.marks
      .map((m: { d: string; ink: string; evenOdd?: boolean }) =>
        `<path d="${m.d}" fill="${colour(m.ink, scheme)}"${m.evenOdd ? ' fill-rule="evenodd"' : ''}/>`)
      .join('')
    const name = outlines.name
      .map((line) => `<g transform="translate(${at.x},${(at.y + line.baseline).toFixed(2)})">${line.g}</g>`)
      .join('')
    writeFileSync(
      resolve(OUT, `land-${scheme}.svg`),
      head(scene.width, scene.height, 'Mohanad Tarek', "Drawn by scripts/land.mts from mohanadtarek.com's home scene, type and tokens.") +
        `<g fill="${palette[scheme].fg}">${name}</g>${marks}\n</svg>\n`,
    )
  }
}

// ------------------------------------------------------------ the chapters
// The README's column on a wide screen and on a phone (a heading set at a
// fixed width would shrink with the column, so a phone gets its own), and
// the gap between a title and its line (gap-md) and the line's lift off the
// baseline (mb-2xs), in px.
const COLUMNS = { wide: 830, narrow: 358 }
const GAP = 24
const LIFT = 8
const RULE = 3 // illustration.rule, 0.1875rem

for (const [title, o] of Object.entries(outlines.chapters)) {
  for (const [shape, COLUMN] of Object.entries(COLUMNS)) {
    const h = Math.ceil(o.height!)
    const pen = sketch(23, { angle: 35, weight: 1.7, contrast: 0.45, wobble: 0.4 })
    const from = Math.ceil(o.width) + GAP
    const y = h - LIFT - RULE / 2
    // The site stretches a 600-wide line to the width it rules; this draws
    // one at its true length, with the same pen, so its taper keeps its shape.
    const line = pen.stroke([[from + 3, y], [(from + COLUMN) / 2, y], [COLUMN - 3, y]], { taper: true })
    for (const scheme of ['light', 'dark'] as const) {
      writeFileSync(
        resolve(OUT, `chapter-${title.toLowerCase()}-${shape}-${scheme}.svg`),
        head(COLUMN, h, title, 'Drawn by scripts/land.mts: a heading as the home page of mohanadtarek.com sets one.') +
          `<g fill="${palette[scheme].fg}" transform="translate(0,${o.baseline})">${o.g}</g>` +
          `<path d="${line.d}" fill="${palette[scheme].rule}"/>\n</svg>\n`,
      )
    }
  }
}

console.log('drew', OUT)
