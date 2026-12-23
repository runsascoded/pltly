/**
 * What measuring text needs from a TTF / OTF file: each character's glyph, advance widths, kerning, and the
 * line's ascent and descent, all in font units. Reads the tables in place, as they're asked for.
 * Format: https://learn.microsoft.com/typography/opentype/spec/
 */

export interface SfntFont {
  unitsPerEm: number
  /** Above and below the baseline (both positive). */
  ascent: number
  descent: number
  /** A code point's glyph; 0 (`.notdef`) if the font has none. */
  glyph: (codePoint: number) => number
  advance: (glyph: number) => number
  /** Added to `left`'s advance when `right` follows it. */
  kern: (left: number, right: number) => number
  /** How far a glyph's outline reaches above and below the baseline (`null`: it has none, e.g. a space).
   *  TrueType outlines (`glyf`) only: absent for CFF fonts. */
  bounds?: (glyph: number) => { yMin: number, yMax: number } | null
}

interface Reader {
  u16: (offset: number) => number
  i16: (offset: number) => number
  u32: (offset: number) => number
  tag: (offset: number) => string
}

function reader(data: ArrayBuffer | Uint8Array): Reader {
  const view = data instanceof ArrayBuffer ? new DataView(data) : new DataView(data.buffer, data.byteOffset, data.byteLength)
  return {
    u16: o => view.getUint16(o),
    i16: o => view.getInt16(o),
    u32: o => view.getUint32(o),
    tag: o => String.fromCharCode(...[0, 1, 2, 3].map(i => view.getUint8(o + i))),
  }
}

/** The index in `[0, n)` where `compare` gives 0 (negative: look lower; positive: higher), or -1. */
function search(n: number, compare: (i: number) => number): number {
  let [lo, hi] = [0, n - 1]
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const c = compare(mid)
    if (!c) return mid
    if (c < 0) hi = mid - 1
    else lo = mid + 1
  }
  return -1
}

/** `x` against the range `[start, end]`, for `search`. */
const inRange = (x: number, start: number, end: number) => x < start ? -1 : x > end ? 1 : 0

/** `cmap`: the widest-ranging Unicode subtable, in format 12 (all of Unicode) or 4 (up to U+FFFF). */
function glyphLookup({ u16, u32 }: Reader, cmap: number): SfntFont['glyph'] {
  const subtables = Array.from({ length: u16(cmap + 2) }, (_, i) => {
    const record = cmap + 4 + 8 * i
    const [platform, encoding, at] = [u16(record), u16(record + 2), cmap + u32(record + 4)]
    return { unicode: platform === 0 || platform === 3 && (encoding === 1 || encoding === 10), format: u16(at), at }
  }).filter(t => t.unicode)
  const full = subtables.find(t => t.format === 12)
  if (full) {
    const groups = full.at + 16
    return c => {
      const i = search(u32(full.at + 12), k => inRange(c, u32(groups + 12 * k), u32(groups + 12 * k + 4)))
      return i < 0 ? 0 : u32(groups + 12 * i + 8) + c - u32(groups + 12 * i)
    }
  }
  const bmp = subtables.find(t => t.format === 4)
  if (!bmp) throw new Error('pltly/svg: the font has no Unicode `cmap` (format 4 or 12)')
  const size = u16(bmp.at + 6)
  const ends = bmp.at + 14
  const [starts, deltas, rangeOffsets] = [1, 2, 3].map(k => ends + 2 + k * size)
  return c => {
    const i = search(size / 2, k => inRange(c, u16(starts + 2 * k), u16(ends + 2 * k)))
    if (i < 0) return 0
    const [delta, rangeOffset] = [u16(deltas + 2 * i), u16(rangeOffsets + 2 * i)]
    const glyph = rangeOffset ? u16(rangeOffsets + 2 * i + rangeOffset + 2 * (c - u16(starts + 2 * i))) : c
    return rangeOffset && !glyph ? 0 : (glyph + delta) & 0xffff
  }
}

/** A `Coverage` table's index of `glyph`, or -1. */
function coverageIndex({ u16 }: Reader, at: number, glyph: number): number {
  const n = u16(at + 2)
  if (u16(at) === 1) return search(n, i => glyph - u16(at + 4 + 2 * i))
  const i = search(n, k => inRange(glyph, u16(at + 4 + 6 * k), u16(at + 6 + 6 * k)))
  return i < 0 ? -1 : u16(at + 8 + 6 * i) + glyph - u16(at + 4 + 6 * i)
}

/** A `ClassDef` table's class of `glyph`; 0 if it isn't listed. */
function glyphClass({ u16 }: Reader, at: number, glyph: number): number {
  if (u16(at) === 1) {
    const i = glyph - u16(at + 2)
    return i >= 0 && i < u16(at + 4) ? u16(at + 6 + 2 * i) : 0
  }
  const i = search(u16(at + 2), k => inRange(glyph, u16(at + 4 + 6 * k), u16(at + 6 + 6 * k)))
  return i < 0 ? 0 : u16(at + 8 + 6 * i)
}

const bits = (flags: number) => flags.toString(2).replace(/0/g, '').length

/** A pair adjustment subtable's kerning, or `null` if it doesn't cover the pair (the next subtable may). */
function pairKern(r: Reader, at: number, left: number, right: number): number | null {
  const { u16, i16 } = r
  const covered = coverageIndex(r, at + u16(at + 2), left)
  if (covered < 0) return null
  const [first, second] = [u16(at + 4), u16(at + 6)]
  const [firstSize, secondSize] = [2 * bits(first), 2 * bits(second)]
  // a value record has a field for each bit set; the third is the advance
  const advance = (value: number, format: number) => format & 4 ? i16(value + 2 * bits(format & 3)) : 0
  const kern = (record: number) => advance(record, first) + advance(record + firstSize, second)
  if (u16(at) === 1) {
    const pairs = at + u16(at + 10 + 2 * covered)
    const size = 2 + firstSize + secondSize
    const i = search(u16(pairs), k => right - u16(pairs + 2 + size * k))
    return i < 0 ? null : kern(pairs + 4 + size * i)
  }
  const row = glyphClass(r, at + u16(at + 8), left) * u16(at + 14) + glyphClass(r, at + u16(at + 10), right)
  return kern(at + 16 + row * (firstSize + secondSize))
}

/** `GPOS`'s `kern` feature for Latin (else the default script), or `null` if it has none. */
function gposKern(r: Reader, gpos: number): SfntFont['kern'] | null {
  const { u16, u32, tag } = r
  const [scripts, features, lookups] = [4, 6, 8].map(o => gpos + u16(gpos + o))
  const records = (list: number) => Array.from({ length: u16(list) }, (_, i) => ({ tag: tag(list + 2 + 6 * i), at: list + u16(list + 6 + 6 * i) }))
  const script = ['latn', 'DFLT'].map(t => records(scripts).find(s => s.tag === t)).find(Boolean)
  if (!script || !u16(script.at)) return null
  const langSys = script.at + u16(script.at)
  const list = (at: number) => Array.from({ length: u16(at) }, (_, i) => u16(at + 2 + 2 * i))
  const all = records(features)
  const kernLookups = [...new Set(list(langSys + 4).filter(i => all[i].tag === 'kern').flatMap(i => list(all[i].at + 2)))].sort((a, b) => a - b)
  const pairTables = kernLookups.map(i => {
    const lookup = lookups + u16(lookups + 2 + 2 * i)
    const type = u16(lookup)
    return list(lookup + 4).flatMap(offset => {
      const at = lookup + offset
      // an extension (type 9) points to a subtable of another type
      return type === 9 ? u16(at + 2) === 2 ? [at + u32(at + 4)] : [] : type === 2 ? [at] : []
    })
  }).filter(tables => tables.length)
  if (!pairTables.length) return null
  // each lookup applies once, from its first subtable to cover the pair
  return (left, right) => pairTables.reduce((sum, tables) => {
    for (const at of tables) {
      const kern = pairKern(r, at, left, right)
      if (kern !== null) return sum + kern
    }
    return sum
  }, 0)
}

/** The older `kern` table's horizontal pairs (format 0). */
function kernTable({ u16, i16, u32 }: Reader, at: number): SfntFont['kern'] {
  const tables: number[] = []
  for (let i = 0, sub = at + 4; i < u16(at + 2); i++, sub += u16(sub + 2)) {
    if (u16(sub + 4) === 1) tables.push(sub + 6)
  }
  return (left, right) => tables.reduce((sum, t) => {
    const i = search(u16(t), k => (left * 0x10000 + right) - u32(t + 8 + 6 * k))
    return i < 0 ? sum : sum + i16(t + 12 + 6 * i)
  }, 0)
}

/** In `OS/2`'s `fsSelection`: the line is `sTypoAscender` / `sTypoDescender`, not `hhea`'s. */
const USE_TYPO_METRICS = 1 << 7

/** Parses a TTF or OTF file (not WOFF / WOFF2, nor a collection). */
export function parseSfnt(data: ArrayBuffer | Uint8Array): SfntFont {
  const r = reader(data)
  const { u16, i16, u32, tag } = r
  const signature = tag(0)
  if (!['\0\x01\0\0', 'OTTO', 'true'].includes(signature)) throw new Error(`pltly/svg: not a TTF or OTF font (it starts with ${JSON.stringify(signature)})`)
  const tables = new Map(Array.from({ length: u16(4) }, (_, i) => [tag(12 + 16 * i), u32(20 + 16 * i)]))
  const table = (name: string) => {
    const at = tables.get(name)
    if (at === undefined) throw new Error(`pltly/svg: the font has no \`${name}\` table`)
    return at
  }
  const [hhea, hmtx, gpos, kern] = [table('hhea'), table('hmtx'), tables.get('GPOS'), tables.get('kern')]
  const widths = u16(hhea + 34)
  // Chrome honors `USE_TYPO_METRICS` on Linux and Android (Skia's FreeType port), not on macOS
  const os2 = tables.get('OS/2')
  const line = os2 !== undefined && u16(os2 + 62) & USE_TYPO_METRICS ? os2 + 68 : hhea + 4
  return {
    unitsPerEm: u16(table('head') + 18),
    ascent: i16(line),
    descent: -i16(line + 2),
    glyph: glyphLookup(r, table('cmap')),
    // glyphs past the last width share it
    advance: glyph => u16(hmtx + 4 * Math.min(glyph, widths - 1)),
    kern: (gpos !== undefined && gposKern(r, gpos)) || (kern !== undefined && u16(kern) === 0 && kernTable(r, kern)) || (() => 0),
    ...glyfBounds(r, tables),
  }
}

/** `glyf` outlines' bounding boxes, located by `loca` (short or long offsets, per `head`). */
function glyfBounds({ u16, u32, i16 }: Reader, tables: Map<string, number>): Pick<SfntFont, 'bounds'> {
  const [glyf, loca, head] = [tables.get('glyf'), tables.get('loca'), tables.get('head')]
  if (glyf === undefined || loca === undefined || head === undefined) return {}
  const long = i16(head + 50) === 1
  const offset = (g: number) => long ? u32(loca + 4 * g) : 2 * u16(loca + 2 * g)
  return {
    bounds: glyph => {
      const [start, end] = [offset(glyph), offset(glyph + 1)]
      return start === end ? null : { yMin: i16(glyf + start + 4), yMax: i16(glyf + start + 8) }
    },
  }
}
