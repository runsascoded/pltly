/**
 * Text content: line breaks, bold and styled runs, and `%{…}` templates.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `lib/svg_text_utils.ts#buildSVGText` (`<br>`, `<b>`, `<sup>`, `<sub>`, `<span style>`; a tag spanning a
 *   `<br>` continues on the next line; a span's CSS goes on its `<tspan>`, `color` as `fill`; lines are
 *   `LINE_SPACING` em of the text's own font apart, whatever a span's `font-size`; `<sup>` / `<sub>` at 70% size,
 *   shifted by `SHIFT_DY`, then back by `RESET_DY`) and `#plainText` (truncation).
 * - `lib/index.ts#templateFormatString`: `%{key}` lookup (nested `a.b[0]`), `%{key:d3format}`,
 *   `%{key|d3timeformat}`, the `*Label` fallback for unformatted keys, `xother`/`yother`, the fork's
 *   `hovertemplatefallback` / `texttemplatefallback` default `'-'`.
 */
import { dateInputToMs, formatDateWith, templateNumberFormat } from './ticks'
import type { MeasureText } from './legend'

const { max } = Math

/** plotly: constants/alignment.ts */
export const LINE_SPACING = 1.3

const MARKUP = /(<br\s*\/?>|<\/?b>|<\/?su[pb]>|<span(?:\s[^<>]*)?>|<\/span>)/i
const BR = /^<br\s*\/?>$/i
/** plotly: `svg_text_utils.ts` `STYLEMATCH` */
const STYLE = /(^|[\s"'])style\s*=\s*("([^"]*);?"|'([^']*);?')/i

/** `<sup>` / `<sub>`: their size, their baseline's shift (em of their own size; down is positive), and the shift
 *  back after them (em of the text around them). plotly: svg_text_utils.ts `TAG_STYLES`, `SHIFT_DY`, `RESET_DY`. */
export const SHIFT_SIZE = 0.7
export const SHIFT_DY = { sup: -0.6, sub: 0.3 }
export const RESET_DY = { sup: 0.42, sub: -0.21 }

/** Updates the open tags (outermost first) for `tag`, and whether it was one. */
function openClose(open: string[], tag: string): boolean {
  const t = tag.toLowerCase()
  if (t === '<b>' || t === '<sup>' || t === '<sub>' || t.startsWith('<span')) open.push(tag)
  else if (t === '</b>' || t === '</sup>' || t === '</sub>' || t === '</span>') {
    const kind = t.slice(2, -1)
    for (let i = open.length - 1; i >= 0; i--) {
      if (open[i].slice(1).toLowerCase().startsWith(kind)) { open.splice(i, 1); break }
    }
  } else return false
  return true
}

const closing = (open: string[]) => open.map(t => t.toLowerCase().startsWith('<span') ? '</span>' : `</${t.slice(1)}`).reverse().join('')

/**
 * Split pseudo-HTML into lines. Each text piece is wrapped in the tags open around it, so every line is
 * balanced (`'a<b>b<br>c</b>'` → `['a<b>b</b>', '<b>c</b>']`); see `lineRuns`.
 */
export function splitLines(text: string): string[] {
  const lines = ['']
  const open: string[] = []
  for (const part of text.split(MARKUP)) {
    if (!part || openClose(open, part)) continue
    if (BR.test(part)) lines.push('')
    else lines[lines.length - 1] += open.join('') + part + closing(open)
  }
  return lines
}

/** A run of one line, and the font changes its tags make (`<b>`; `<sup>` / `<sub>`; a span's `font-size` in px,
 *  `color`, `font-weight`, `font-family`). */
export interface TextRun { text: string, bold: boolean, size?: number, color?: string, family?: string, shift?: 'sup' | 'sub' }

/** `<span style>`'s CSS declarations, by property. */
export function spanStyle(tag: string): Record<string, string> {
  const m = tag.match(STYLE)
  const css = m ? m[3] ?? m[4] ?? '' : ''
  return Object.fromEntries(css.split(';').map(d => d.split(':')).filter(d => d.length > 1).map(([k, ...v]) => [k.trim().toLowerCase(), v.join(':').trim()]))
}

const isBold = (weight: string) => weight === 'bold' || weight === 'bolder' || Number(weight) >= 600

// plotly: lib/svg_text_utils.ts#convertEntities
const ENTITIES: Record<string, string> = { mu: 'μ', amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', times: '×', plusmn: '±', deg: '°' }
const ENTITY = /&(#\d+|#x[\da-fA-F]+|[a-z]+);/g

/** Text with plotly's entities decoded: `&lt;` `&gt;` `&amp;` `&nbsp;` `&mu;` `&times;` `&plusmn;` `&deg;`, and
 *  numeric ones (`&#946;`, `&#x3b2;`). Others stay as written. */
export function convertEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(ENTITY, (whole, inner: string) => {
    if (inner[0] !== '#') return ENTITIES[inner] ?? whole
    const code = inner[1] === 'x' ? parseInt(inner.slice(2), 16) : parseInt(inner.slice(1), 10)
    return code > 0x10FFFF ? whole : String.fromCodePoint(code)
  })
}

/** The runs of one line from `splitLines`, with their fonts; entities decoded (`convertEntities`). */
export function lineRuns(line: string): TextRun[] {
  const runs: TextRun[] = []
  const open: string[] = []
  for (const text of line.split(MARKUP)) {
    if (!text || openClose(open, text) || BR.test(text)) continue
    const run: TextRun = { text: convertEntities(text), bold: false }
    for (const tag of open) {
      const t = tag.toLowerCase()
      if (t === '<b>') { run.bold = true; continue }
      if (t === '<sup>' || t === '<sub>') { run.shift = t === '<sup>' ? 'sup' : 'sub'; continue }
      const css = spanStyle(tag)
      if (css['font-size']) run.size = parseFloat(css['font-size'])
      if (css.color) run.color = css.color
      if (css['font-weight']) run.bold = isBold(css['font-weight'])
      if (css['font-family']) run.family = css['font-family']
    }
    runs.push(run)
  }
  return runs
}

/** Measure one line from `splitLines`, each run in its font: as wide as its runs, as tall as the tallest (a
 *  `<sup>`'s reach above the baseline, and a `<sub>`'s below it, raised and lowered with them). */
export function measureLine(line: string, font: { family: string, size: number }, measure: MeasureText): ReturnType<MeasureText> {
  if (!line.includes('<')) return measure(convertEntities(line), font)
  const ms = lineRuns(line).map(r => {
    const size = (r.size ?? font.size) * (r.shift ? SHIFT_SIZE : 1)
    const m = measure(r.text, { family: r.family ?? font.family, size, ...r.bold && { weight: 'bold' as const } })
    if (!r.shift) return m
    const up = -SHIFT_DY[r.shift] * size
    const add = (v: number | undefined, d: number) => v === undefined ? undefined : v + d
    return { ...m, ascent: add(m.ascent, up), descent: add(m.descent, -up), inkAscent: add(m.inkAscent, up), inkDescent: add(m.inkDescent, -up) }
  })
  if (!ms.length) return measure('', font)
  const most = (k: 'ascent' | 'descent' | 'inkAscent' | 'inkDescent') => ms.some(m => m[k] !== undefined) ? max(...ms.map(m => m[k] ?? 0)) : undefined
  const ink = ms.every(m => m.inkAscent !== undefined && m.inkDescent !== undefined) && { inkAscent: most('inkAscent'), inkDescent: most('inkDescent') }
  return { width: ms.reduce((w, m) => w + m.width, 0), height: max(...ms.map(m => m.height)), ascent: most('ascent'), descent: most('descent'), ...ink }
}

export interface TextBox {
  width: number
  height: number
  ascent: number
  lines: string[]
  /** How far the glyphs reach above the first baseline, and below the last one (when the measure tells). */
  ink?: { ascent: number, descent: number }
}

/** SVG bounding box of `text` (lines at `LINE_SPACING` em), from the injected measurement. */
export function textBox(text: string, font: { family: string, size: number }, measure: MeasureText): TextBox {
  const lines = splitLines(text)
  const ms = lines.map(line => measureLine(line, font, measure))
  const ascent = ms[0].ascent ?? 0.8 * font.size
  const descent = ms[0].descent ?? 0.2 * font.size
  const [first, last] = [ms[0], ms[ms.length - 1]]
  return {
    width: max(...ms.map(m => m.width)),
    height: (lines.length - 1) * LINE_SPACING * font.size + ascent + descent,
    ascent,
    lines,
    ...first.inkAscent !== undefined && last.inkDescent !== undefined && { ink: { ascent: first.inkAscent, descent: last.inkDescent } },
  }
}

const TAG = /(<[^<>]*>)/
const ONE_TAG = /<(\/?)([^ >]*)(\s+(.*))?>/i

/** plotly: lib/svg_text_utils.ts#plainText — truncate to `len` visible chars (tags don't count). */
export function plainText(str: string, len: number): string {
  const limit = len !== undefined && len !== -1 ? len : Infinity
  const allowed = ['br', 'sub', 'sup', 'b', 'i', 'em', 's', 'u']
  const ellipsis = '...'
  const parts = str.split(TAG)
  const out: string[] = []
  let prevTag = ''
  let l = 0
  for (const p of parts) {
    const m = p.match(ONE_TAG)
    const tagType = m && m[2].toLowerCase()
    if (tagType) {
      if (allowed.includes(tagType)) {
        out.push(p)
        prevTag = tagType
      }
    } else {
      const pLen = p.length
      if (l + pLen < limit) {
        out.push(p)
        l += pLen
      } else if (l < limit) {
        const pLen2 = limit - l
        if (prevTag && (prevTag !== 'br' || pLen2 <= ellipsis.length || pLen <= ellipsis.length)) out.pop()
        out.push(limit > ellipsis.length ? p.slice(0, max(0, pLen2 - ellipsis.length)) + ellipsis : p.slice(0, pLen2))
        break
      }
      prevTag = ''
    }
  }
  return out.join('')
}

// plotly: lib/index.ts
const TEMPLATE_STRING_REGEX = /%{([^\s%{}:]*)([:|\|][^}]*)?}/g
const SIMPLE_PROPERTY_REGEX = /^\w*$/
/** The fork's `hovertemplatefallback` / `texttemplatefallback` default (stock 2.x has none). */
const TEMPLATE_FALLBACK = '-'

/** plotly `nestedProperty(obj, 'a.b[0].c').get()` */
function nestedGet(obj: unknown, path: string): unknown {
  let cur: unknown = obj
  for (const part of path.split('.')) {
    const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part)
    if (!m) return undefined
    if (m[1]) {
      if (cur === null || typeof cur !== 'object') return undefined
      cur = (cur as Record<string, unknown>)[m[1]]
    }
    for (const idx of m[2].matchAll(/\[(\d+)\]/g)) {
      if (!Array.isArray(cur)) return undefined
      cur = cur[Number(idx[1])]
    }
  }
  return cur
}

/** plotly: lib/index.ts#templateFormatString, as `hovertemplateString` / `texttemplateString` call it. */
export function templateString(template: string, data: Record<string, unknown>, labels: Record<string, unknown>): string {
  return template.replace(TEMPLATE_STRING_REGEX, (match: string, key: string, format: string | undefined) => {
    const isOther = ['xother', 'yother'].includes(key)
    const isSpaceOther = ['_xother', '_yother'].includes(key)
    const isSpaceOtherSpace = ['_xother_', '_yother_'].includes(key)
    const isOtherSpace = ['xother_', 'yother_'].includes(key)
    const hasOther = isOther || isSpaceOther || isOtherSpace || isSpaceOtherSpace
    if (isSpaceOther || isSpaceOtherSpace) key = key.substring(1)
    if (isOtherSpace || isSpaceOtherSpace) key = key.substring(0, key.length - 1)
    let value: unknown
    if (hasOther) {
      if (labels[key] === undefined) return ''
      value = labels[key]
    } else if (Object.prototype.hasOwnProperty.call(data, key)) {
      value = data[key]
    } else if (!SIMPLE_PROPERTY_REGEX.test(key)) {
      value = nestedGet(data, key)
    }
    if (value === undefined) return TEMPLATE_FALLBACK
    if (format) {
      if (format[0] === ':' && value !== '') value = templateNumberFormat(format.slice(1))(value as number)
      if (format[0] === '|') value = formatDateWith(dateInputToMs(value as number | string | Date), format.slice(1))
    } else if (Object.prototype.hasOwnProperty.call(labels, key + 'Label')) {
      value = labels[key + 'Label']
    }
    if (hasOther) {
      value = '(' + value + ')'
      if (isSpaceOther || isSpaceOtherSpace) value = ' ' + value
      if (isOtherSpace || isSpaceOtherSpace) value = value + ' '
    }
    return String(value)
  })
}

const TEXT_OFFSET_SIGN = { start: 1, end: -1, middle: 0, bottom: 1, top: -1 } as const

/**
 * Where a scatter label sits around its point (plotly: drawing#textPointPosition): the offset of its first line's
 * baseline, and its anchor. `markerRadius`: the drawn marker's (0 without markers), which labels stay clear of.
 */
export function pointTextOffset(position: string, fontSize: number, markerRadius: number, nLines: number): { dx: number, dy: number, anchor: 'start' | 'middle' | 'end' } {
  const v = position.includes('top') ? 'top' : position.includes('bottom') ? 'bottom' : 'middle'
  const anchor = position.includes('left') ? 'end' : position.includes('right') ? 'start' : 'middle'
  const r = markerRadius ? markerRadius / 0.8 + 1 : 0
  const numLines = (nLines - 1) * LINE_SPACING + 1
  const sv = TEXT_OFFSET_SIGN[v]
  return {
    dx: TEXT_OFFSET_SIGN[anchor] * r,
    dy: fontSize * 0.75 + sv * r + ((sv - 1) * numLines * fontSize) / 2,
    anchor,
  }
}
