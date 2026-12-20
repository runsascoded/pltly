/** Where value labels fit on bars: across them, along them, or above the ones that stand clear. */

const { max } = Math

/** Value labels' font px, and the smallest plotly may shrink inside labels to before hiding them. */
export const LABEL_FONT = 11
export const LABEL_MIN_FONT = 8
/** Px plotly keeps between a bar's edges and its text. */
export const TEXTPAD = 3

/** Px of a label's characters, and of its line, at `LABEL_FONT` in Verdana: plotly's font wherever Open Sans
 *  isn't installed, and the wider of the two. */
const CHAR_PX: Record<string, number> = { '.': 4, '-': 5, k: 6.5, M: 9.3, B: 7.5, '%': 11.8 }
const DIGIT_PX = 7
const LINE_PX = 13.5

/** A label's px width at `LABEL_FONT`. */
export const labelPx = (text: string) => [...text].reduce((w, c) => w + (CHAR_PX[c] ?? DIGIT_PX), 0)

/** How labels fit inside bars `barPx` wide, at the smallest size plotly may shrink them to: across the bar, along
 *  it (turned 90°), or not at all. */
export function insideFit(texts: readonly string[], barPx: number): 'across' | 'along' | null {
  const fits = (px: number) => px * LABEL_MIN_FONT / LABEL_FONT + 2 * TEXTPAD <= barPx
  return fits(max(0, ...texts.map(labelPx))) ? 'across' : fits(LINE_PX) ? 'along' : null
}

/** A bar, in px from the plot area's bottom left: its center, width and height. */
export interface LabeledBar {
  x: number
  w: number
  top: number
}

/**
 * Which `bars` (ordered by `x`) get a label above them (`widths[i]` px wide, `h` tall, `pad` over the bar), tallest
 * bar first: each label must stay within `[xMin, xMax]`, and clear every other bar and every label already placed.
 */
export function placeAbove(bars: readonly LabeledBar[], widths: readonly number[], { h = LINE_PX, pad, xMin, xMax }: {
  h?: number
  pad: number
  xMin: number
  xMax: number
}): boolean[] {
  const shown = bars.map(() => false)
  const widest = max(0, ...widths, ...bars.map(b => b.w))
  const order = bars.map((_, i) => i).filter(i => bars[i].top > 0).sort((a, b) => bars[b].top - bars[a].top || a - b)
  for (const i of order) {
    const { x, top } = bars[i]
    const half = widths[i] / 2
    if (x - half < xMin || x + half > xMax) continue
    const blocks = (j: number) => {
      const other = bars[j]
      const gap = Math.abs(other.x - x) - half
      return gap < other.w / 2 && other.top > top + pad
        || shown[j] && gap < widths[j] / 2 && Math.abs(other.top - top) < h
    }
    const near = (j: number) => j >= 0 && j < bars.length && Math.abs(bars[j].x - x) < half + widest / 2
    let clear = true
    for (const step of [-1, 1]) {
      for (let j = i + step; clear && near(j); j += step) clear = !blocks(j)
    }
    shown[i] = clear
  }
  return shown
}
