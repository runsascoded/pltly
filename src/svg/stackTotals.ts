/**
 * Stack totals (pltly's `layout.stacktotals`; plotly has none): each stack of bars' sum over its drawn segments, as
 * text past its end; and, with `soletext: 'hide'`, the segment whose label the total stands in for (a stack's only
 * nonzero one, whose label would read the same number).
 *
 * Pure: a group of bars' stacks (`barStacks`), and where a total's text goes (`stackTotalBox`); `layoutScene` draws
 * them as `scene.stackTotals`.
 */
import type { BarDatum } from './bars'
import type { HoverFont, HoverText } from './hoverLabels'
import type { TextBox } from './text'
import type { XAxisId, YAxisId } from './schema'

const { max, min } = Math

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** One bar trace of a group (a pair of axes, one orientation), drawn or not. */
export interface StackTrace {
  /** Its index in the figure's data. */
  trace: number
  /** Positions (calc units) and values (data units, before `barnorm`), by point. */
  pos: readonly (number | undefined)[]
  size: readonly (number | undefined)[]
  /** Its bars as laid out (`barCrossTraceCalc`); `null` if it isn't drawn (`legendonly`). */
  bars: readonly BarDatum[] | null
}

/** The drawn bars at one position. */
export interface BarStack {
  /** Its index in the group's order (positions as they first appear over its traces, drawn or not): what
   *  `stacktotals`' per-stack arrays follow. */
  k: number
  /** The span of its bars along the position axis (calc units). */
  p0: number
  p1: number
  /** The sum of its drawn segments' values. */
  total: number
  /** Its far end along the value axis, as laid out: the highest of its bars' ends. */
  end: number
  /** Its one nonzero drawn segment (trace, and point), if it has only one. */
  sole: { trace: number, i: number } | null
}

/** A group of bars' stacks, by position, in the group's order; none where no drawn bar is. Values that are missing
 *  or zero aren't segments. */
export function barStacks(traces: readonly StackTrace[]): BarStack[] {
  const order = new Map<number, number>()
  for (const { pos } of traces) {
    for (const p of pos) if (p !== undefined && !order.has(p)) order.set(p, order.size)
  }
  const stacks = new Map<number, BarStack & { n: number }>()
  for (const { trace, pos, size, bars } of traces) {
    for (const d of bars ?? []) {
      const p = pos[d.i]
      const k = p === undefined ? undefined : order.get(p)
      if (k === undefined) continue
      let s = stacks.get(k)
      if (!s) stacks.set(k, s = { k, p0: d.p0, p1: d.p1, total: 0, end: -Infinity, sole: null, n: 0 })
      s.p0 = min(s.p0, d.p0)
      s.p1 = max(s.p1, d.p1)
      for (const e of [d.s0, d.s1]) if (isNum(e)) s.end = max(s.end, e)
      const v = size[d.i]
      if (!isNum(v) || v === 0) continue
      s.total += v
      s.n++
      s.sole = s.n === 1 ? { trace, i: d.i } : null
    }
  }
  return [...stacks.values()].sort((a, b) => a.k - b.k).map(({ n: _, ...s }) => s)
}

/** A stack total as drawn. */
export interface StackTotalScene {
  /** Its group's axes, and its stack's index in the group's order. */
  xaxis: XAxisId
  yaxis: YAxisId
  k: number
  total: number
  /** The `<text>`: its first line's baseline, centered on the stack. */
  text: HoverText
  /** Where it shows (pixels), for `annotationoverlap: 'hide'`. */
  box: { left: number, right: number, top: number, bottom: number }
}

/**
 * Where a total's text goes: `pad` pixels past the stack's end (`end`, pixels, along the value axis), centered on the
 * stack (`center`, along the position axis). `dir`: which way values grow, in pixels (+1: right / down, -1: left /
 * up).
 */
export function stackTotalBox(args: { box: TextBox, font: HoverFont, horizontal: boolean, center: number, end: number, dir: 1 | -1, pad: number }): Pick<StackTotalScene, 'text' | 'box'> {
  const { box: { width, height, ascent, lines }, font, horizontal, center, end, dir, pad } = args
  const near = end + dir * pad
  const [far, extent] = [near + dir * (horizontal ? width : height), horizontal ? width : height]
  const [lo, hi] = [min(near, far), min(near, far) + extent]
  const box = horizontal
    ? { left: lo, right: hi, top: center - height / 2, bottom: center + height / 2 }
    : { left: center - width / 2, right: center + width / 2, top: lo, bottom: hi }
  return {
    text: { x: (box.left + box.right) / 2, y: box.top + ascent, anchor: 'middle', lines, font },
    box,
  }
}
