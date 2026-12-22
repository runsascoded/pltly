/** Width-adaptive tick labels for evenly spaced axes (hours, years): as many as fit, unrotated. */
const { ceil, floor } = Math

/** One way to label the axis: a tick every `step` slots from slot `start` (default 0), slot `i` labeled `label(i)`. */
export interface TickOption {
  step: number
  start?: number
  label: (i: number) => string
}

export interface FittedTicks {
  /** The ticked slots. */
  idxs: number[]
  text: string[]
}

/** Px per character of plotly's default tick font (12px Open Sans). Its digits are tabular, and "a" / "p" are as wide. */
export const TICK_CHAR_PX = 7.6

export interface FitTicksOpts {
  /** Labels' px widths; default `TICK_CHAR_PX` per character. */
  measure?: (text: string) => number
  /** Ticks closer than this read as clutter even when their labels fit. */
  minSpacing?: number
  /** Px between adjacent labels. */
  gap?: number
}

/**
 * Ticks for `n` evenly spaced slots across `width` px: the first of `options` (most to least preferred)
 * whose ticks are at least `minSpacing` apart and whose adjacent labels, centered on their ticks, keep
 * `gap` px between them. If none fits, the last one.
 */
export function fitTicks(n: number, width: number, options: TickOption[], { measure = t => t.length * TICK_CHAR_PX, minSpacing = 26, gap = 6 }: FitTicksOpts = {}): FittedTicks {
  for (const [k, { step, start = 0, label }] of options.entries()) {
    const idxs = Array.from({ length: ceil((n - start) / step) }, (_, j) => start + j * step)
    const text = idxs.map(label)
    const spacing = width / n * step
    const widths = text.map(measure)
    const fits = spacing >= minSpacing && widths.every((w, j) => j === 0 || (widths[j - 1] + w) / 2 + gap <= spacing)
    if (fits || k === options.length - 1) return { idxs, text }
  }
  throw new Error('fitTicks: no options')
}

/** Each step with full labels, then short ones: fewer ticks before shorter labels. */
export const tickLadder = (steps: number[], label: (i: number, short: boolean) => string): TickOption[] =>
  steps.flatMap(step => [false, true].map(short => ({ step, label: (i: number) => label(i, short) })))

/** Hour `h`'s (0–23) tick label: "12a", "1a" … "11p", or (`short`) "12a", "1" … "11". Midnight and noon keep
 *  their suffix either way, so a short axis still reads AM / PM. */
export function hourLabel(h: number, short = false): string {
  return `${h % 12 || 12}${short && h % 12 ? '' : h < 12 ? 'a' : 'p'}`
}

/** "12a", "1a" … "11p". */
export const HOUR_LABELS: string[] = Array.from({ length: 24 }, (_, h) => hourLabel(h))

/** Ticks for a 24-hour axis `width` px wide: every hour on wide plots, every 2nd, 3rd … on narrower ones,
 *  dropping "a" / "p" where that fits more. */
export function hourTicks(width: number, opts?: FitTicksOpts): FittedTicks {
  return fitTicks(24, width, tickLadder([1, 2, 3, 4, 6], hourLabel), opts)
}

const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50]

/**
 * Ticks for a year axis from `first` to `last`, `width` px wide and showing `span` years (default
 * `last - first + 1`, as for a range padded half a year each side): every year where they fit, else every
 * 2nd, 5th, 10th …, on round years. Labels are `'yy`. On an axis spanning two centuries, the first tick and
 * the new century's first are in full ("1980 '90 2000 '10"). No ticks if `last` is before `first`.
 */
export function yearTicks(first: number, last: number, width: number, span = last - first + 1, opts?: FitTicksOpts): { tickvals: number[], ticktext: string[] } {
  const n = last - first + 1
  if (n <= 0) return { tickvals: [], ticktext: [] }
  const century = (y: number) => floor(y / 100)
  const centuries = century(first) !== century(last)
  const options = YEAR_STEPS
    .map(step => ({ step, start: (step - first % step) % step }))
    // (a coarse step can have no round year in range)
    .filter(({ start }) => start < n)
    .map(({ step, start }): TickOption => ({
      step,
      start,
      label: i => {
        const y = first + i
        const full = centuries && (i === start || century(y) !== century(y - step))
        return full ? String(y) : `'${String(y).slice(2)}`
      },
    }))
  const { idxs, text } = fitTicks(n, width * n / span, options, opts)
  return { tickvals: idxs.map(i => first + i), ticktext: text }
}
