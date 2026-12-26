/**
 * Histograms (`type: 'histogram'`): plotly's bins, on a linear position axis, which the scene then draws as bars.
 *
 * Ported from plotly.js (MIT):
 * - `src/traces/histogram/cross_trace_defaults.ts`: which histograms share bins, and the first of their `xbins` /
 *   `nbinsx` that counts;
 * - `src/traces/histogram/calc.ts`: `calcAllAutoBins` (bins fitted to the data across a group, then aligned per
 *   trace), `handleSingleValueOverlays`, the binning, `cdf`;
 * - `bin_functions.ts`, `norm_functions.ts`, `average.ts` (`histfunc`, `histnorm`);
 * - `bin_label_vals.ts` (hover spans rounded to the data's precision, numeric part);
 * - `src/plots/cartesian/axes.ts#autoBin` and `autoShiftNumericBins`.
 *
 * Not ported: date, category and log position axes (the scene reports them), month-sized bins, 2-D histograms.
 */
import { distinctVals, type BarMode } from './bars'
import { autoTicks, expandRange, roundUp, tickFirst, tickIncrement } from './ticks'
import type { HistogramTrace } from './schema'

const { abs, floor, log, max, min, pow, round, sqrt, LN10 } = Math

export type HistFunc = 'count' | 'sum' | 'avg' | 'min' | 'max'
export type HistNorm = '' | 'percent' | 'probability' | 'density' | 'probability density'

export interface HistogramInput {
  /** The trace's index in `data`. */
  index: number
  trace: HistogramTrace
  orientation: 'v' | 'h'
  /** The trace's axes (`'x' + yaxis`): histograms share bins per pair of axes and orientation. */
  axes: string
  /** The position axis (`'x'`, or the y axis for `'h'`). */
  posAxis: string
  /** Positions, data units (`undefined`: not a number). */
  pos: (number | undefined)[]
  /** What `histfunc` aggregates (the other coordinate), unless it's `'count'`. */
  counter?: (number | undefined)[]
  /** `visible: true`; `'legendonly'` traces aren't binned, but still count toward their group's automatic bins (so
   *  toggling one in the legend leaves the others' bins alone). */
  shown: boolean
}

export interface HistogramResult {
  /** The bins from the first nonempty one to the last (plotly drops empty ones at the ends, so autorange leaves them
   *  out): centers (plotly `p`), values (`s`), and the indices of the data in each (`pts`). */
  p: number[]
  s: number[]
  pts: number[][]
  /** Hover spans (plotly `ph0` / `ph1`): the bin's edges, rounded to the data's precision, or the bin's one value
   *  when all its data share it; absent for cumulative histograms. */
  ph?: [number, number][]
  /** With one bin: its width (plotly `width1`, which bars can't infer from neighbors). */
  width1?: number
}

interface BinSpec { start: number, end: number, size: number }

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)
const binDir = (h: HistogramInput) => h.orientation === 'v' ? 'x' : 'y'
const binsOf = (h: HistogramInput) => (h.orientation === 'v' ? h.trace.xbins : h.trace.ybins) ?? {}
const nbinsOf = (h: HistogramInput) => h.orientation === 'v' ? h.trace.nbinsx : h.trace.nbinsy
/** plotly `cleanBound` (numeric): a number, or `null` (fitted instead). */
const cleanBound = (v: unknown): number | null => v !== null && v !== '' && isFinite(Number(v)) ? Number(v) : null

/** Every shown histogram's bins, by trace index. */
export function binHistograms(inputs: HistogramInput[], barmode: BarMode): Map<number, HistogramResult> {
  const out = new Map<number, HistogramResult>()
  const specs = new Map<number, BinSpec>()
  const groups = binGroups(inputs, barmode)
  const singles: HistogramInput[] = []
  for (const group of groups) {
    const spec = groupSpec(group)
    if (!spec) continue
    // plotly: calc.ts#calcAllAutoBins — a single-valued overlaid histogram, binned alone, takes its bin size from the
    // others
    const first = group.find(h => h.shown)
    if (barmode === 'overlay' && first && spec.dataSpan === 0 && !first.trace.bingroup && !(first.orientation === 'v' ? first.trace.xbins : first.trace.ybins)) {
      singles.push(...group)
      continue
    }
    for (const h of group) specs.set(h.index, traceSpec(h, group, spec))
  }
  for (const h of singles) specs.set(h.index, singleValueSpec(h, inputs, specs))
  for (const group of groups) {
    const binned = group.filter(h => h.shown && specs.has(h.index)).map(h => ({ h, ...binTrace(h, specs.get(h.index)!) }))
    // plotly: calc.ts — hover spans round to what separates the group's data from its bins' edges
    const leftGap = min(...binned.map(b => b.leftGap))
    const rightGap = min(...binned.map(b => b.rightGap))
    for (const { h, result, binEdges, uniqueValsPerBin, bins } of binned) {
      if (result.ph && !uniqueValsPerBin) {
        const roundFn = binSpanLabelRound(leftGap, rightGap, binEdges)
        result.ph = bins.map(n => [roundFn(binEdges[n], false), roundFn(binEdges[n + 1], true)])
      }
      out.set(h.index, result)
    }
  }
  return out
}

/** plotly: cross_trace_defaults.ts — histograms that share bins. Outside `overlay` mode, those on one pair of axes
 *  with one orientation must (in `group` mode, those with an `alignmentgroup` do per position axis); others share
 *  them by `bingroup`. */
function binGroups(inputs: HistogramInput[], barmode: BarMode): HistogramInput[][] {
  const mustMatch = new Map<string, HistogramInput[]>()
  const others: HistogramInput[] = []
  for (const h of inputs) {
    let name = ''
    if (barmode === 'group' && h.trace.alignmentgroup) name = h.posAxis + h.orientation
    if (!name && barmode !== 'overlay') name = h.axes + binDir(h)
    if (name) mustMatch.set(name, [...mustMatch.get(name) ?? [], h])
    else others.push(h)
  }
  const groups = new Map<string, HistogramInput[]>()
  const add = (name: string, h: HistogramInput) => groups.set(name, [...groups.get(name) ?? [], h])
  for (const [name, hs] of mustMatch) {
    if (hs.length === 1) { others.push(hs[0]); continue }
    const groupName = hs[0].trace.bingroup || name
    for (const h of hs) add(groupName, h)
  }
  // (plotly's fallback group name is the trace's uid)
  for (const h of others) add(h.trace.bingroup || `\0${h.index}__${binDir(h)}`, h)
  return [...groups.values()]
}

/** plotly: calc.ts#calcAllAutoBins, the group's part — its bins: the first `start` / `end` / `size` (or `nbins`) a
 *  member gives, the rest fitted to all the members' data. `null` when there's none. */
function groupSpec(group: HistogramInput[]): (BinSpec & { dataSpan: number }) | null {
  const first = (attr: 'start' | 'end' | 'size') => {
    for (const h of group) {
      const v = binsOf(h)[attr]
      if (v !== undefined) return { found: true, value: v }
    }
    return { found: false, value: undefined }
  }
  const [start, end, size] = [first('start'), first('end'), first('size')]
  const nbinsFrom = group.find(h => nbinsOf(h) !== undefined)
  const nbins = size.found ? 0 : nbinsOf(nbinsFrom ?? group[0]) ?? 0
  const allPos = group.flatMap(h => h.pos)
  const auto = autoBin(allPos, nbins, size.found ? cleanDtick(size.value) : undefined)
  if (!auto) return null
  // plotly: `cumulativeSpec = tracei.cumulative`, the loop's last trace — a bin more past the data, unless the current
  // bin's included
  const cumulative = group[group.length - 1].trace.cumulative
  if (cumulative?.enabled && (cumulative.currentbin ?? 'include') !== 'include') {
    if (cumulative.direction === 'decreasing') auto.start = tickIncrement(auto.start, auto.size, true)
    else auto.end = tickIncrement(auto.end, auto.size, false)
  }
  const bound = (b: { found: boolean, value: unknown }, dflt: number) => b.found ? cleanBound(b.value) ?? dflt : dflt
  return { start: bound(start, auto.start), end: bound(end, auto.end), size: auto.size, dataSpan: auto.dataSpan }
}

/** plotly: calc.ts#calcAllAutoBins, the trace's part — its own `start` / `end`, or, when the group's were given, its
 *  data's (its start moved down to one of the group's bin edges). */
function traceSpec(h: HistogramInput, group: HistogramInput[], spec: BinSpec): BinSpec {
  const own = binsOf(h)
  const out = { ...spec }
  const startIn = cleanBound(own.start) ?? undefined
  const startFound = group.some(g => binsOf(g).start !== undefined)
  if ((startFound || startIn !== undefined) && startIn !== spec.start) {
    const traceStart = startIn ?? minOf(h.pos)
    if (isNum(traceStart)) {
      const r0 = expandRange([traceStart, tickIncrement(traceStart, spec.size, false)])[0]
      let newStart = tickFirst(r0, spec.size, spec.start, false)
      if (newStart > traceStart) newStart = tickIncrement(newStart, spec.size, true)
      out.start = newStart
    }
  }
  const endIn = cleanBound(own.end) ?? undefined
  const endFound = group.some(g => binsOf(g).end !== undefined)
  if ((endFound || endIn !== undefined) && endIn !== spec.end) {
    const traceEnd = endIn ?? maxOf(h.pos)
    if (isNum(traceEnd)) out.end = traceEnd
  }
  return out
}

/** plotly: calc.ts#handleSingleValueOverlays — an overlaid histogram whose data are one value: a bin that size, around
 *  it, where the size is the smallest of the other histograms' on its axes, or else the smallest difference between
 *  the single values. */
function singleValueSpec(h: HistogramInput, inputs: HistogramInput[], specs: Map<number, BinSpec>): BinSpec {
  const connected = inputs.filter(g => g.shown && g.orientation === h.orientation && g.axes === h.axes)
  let minSize = Infinity
  const values: number[] = []
  for (const g of connected) {
    const spec = specs.get(g.index)
    if (spec) minSize = min(minSize, spec.size)
    else {
      const v = g.pos.find(isNum)
      if (v !== undefined) values.push(v)
    }
  }
  if (!isFinite(minSize)) minSize = distinctVals(values).minDiff
  const v = h.pos.find(isNum) ?? 0
  return { start: v - minSize / 2, end: v + minSize / 2, size: minSize }
}

/** plotly `cleanTicks.dtick` (linear): a positive number, else 1. */
function cleanDtick(v: unknown): number {
  const n = Number(v)
  return v && isFinite(n) && n > 0 ? n : 1
}

function minOf(a: (number | undefined)[]): number | undefined {
  let m: number | undefined
  for (const v of a) if (isNum(v) && (m === undefined || v < m)) m = v
  return m
}

function maxOf(a: (number | undefined)[]): number | undefined {
  let m: number | undefined
  for (const v of a) if (isNum(v) && (m === undefined || v > m)) m = v
  return m
}

/** plotly: lib/stats.ts#stdev (over the numbers; population). */
function stdev(a: (number | undefined)[]): number {
  const nums = a.filter(isNum)
  const mean = nums.reduce((s, v) => s + v, 0) / nums.length
  return sqrt(nums.reduce((s, v) => s + pow(v - mean, 2), 0) / nums.length)
}

/**
 * Bins fitted to `data`: `nbins` of them, or `size` apart, or else (plotly's "totally auto") about twice the standard
 * deviation over the count's 0.4th power, but no smaller than the data's smallest step; rounded to a "nice" tick
 * spacing, starting on one, then shifted half a bin when the data sit on the edges. `null` without data.
 * plotly: axes.ts#autoBin (numeric).
 */
export function autoBin(data: (number | undefined)[], nbins: number, size?: number): (BinSpec & { dataSpan: number }) | null {
  const dataMin = minOf(data)
  const dataMax = maxOf(data)
  if (dataMin === undefined || dataMax === undefined) return null
  let dtick: number
  if (size) dtick = size
  else {
    let size0: number
    if (nbins) size0 = (dataMax - dataMin) / nbins
    else {
      const { minDiff } = distinctVals(data.filter(isNum))
      const msexp = pow(10, floor(log(minDiff) / LN10))
      const minSize = msexp * roundUp(minDiff / msexp, [0.9, 1.9, 4.9, 9.9], true)
      size0 = max(minSize, 2 * stdev(data) / pow(data.length, 0.4))
      if (!isNum(size0)) size0 = 1
    }
    dtick = autoTicks('linear', size0, [dataMin, dataMax]).dtick as number
  }
  const axrev = dataMax < dataMin
  let binStart = tickIncrement(tickFirst(expandRange([dataMin, dataMax])[0], dtick, 0, axrev), dtick, true)
  binStart = autoShiftNumericBins(binStart, data, dtick, dataMin, dataMax)
  const bincount = 1 + floor((dataMax - binStart) / dtick)
  return { start: binStart, end: binStart + bincount * dtick, size: dtick, dataSpan: dataMax - dataMin }
}

/** plotly: axes.ts#autoShiftNumericBins — whole-number data: bins start half a unit down (centered on the numbers,
 *  for bins under 1); else many points within 1% of the edges and few mid-bin: half a bin over. */
function autoShiftNumericBins(binStart: number, data: (number | undefined)[], dtick: number, dataMin: number, dataMax: number): number {
  let edgecount = 0
  let midcount = 0
  let intcount = 0
  let blankCount = 0
  const nearEdge = (v: number) => (1 + (v - binStart) * 100 / dtick) % 100 < 2
  for (const v of data) {
    if ((v as number) % 1 === 0) intcount++
    else if (!isNum(v)) blankCount++
    if (nearEdge(v as number)) edgecount++
    if (nearEdge((v as number) + dtick / 2)) midcount++
  }
  const dataCount = data.length - blankCount
  if (intcount === dataCount) {
    if (dtick < 1) binStart = dataMin - 0.5 * dtick
    else {
      binStart -= 0.5
      if (binStart + dtick < dataMin) binStart += dtick
    }
  } else if (midcount < dataCount * 0.1) {
    if (edgecount > dataCount * 0.3 || nearEdge(dataMin) || nearEdge(dataMax)) {
      const binshift = dtick / 2
      binStart += binStart + binshift < dataMin ? binshift : -binshift
    }
  }
  return binStart
}

type BinFunc = (n: number, i: number, size: (number | null)[], counter: (number | undefined)[], counts: number[]) => number

/** plotly: bin_functions.ts — what one datum adds to its bin, and to the total. */
const BIN_FUNCS: Record<HistFunc, BinFunc> = {
  count: (n, _i, size) => { size[n]!++; return 1 },
  sum: (n, i, size, counter) => {
    const v = counter[i]
    if (!isNum(v)) return 0
    size[n]! += v
    return v
  },
  avg: (n, i, size, counter, counts) => {
    const v = counter[i]
    if (isNum(v)) { size[n]! += v; counts[n]++ }
    return 0
  },
  min: (n, i, size, counter) => {
    const v = counter[i]
    if (!isNum(v)) return 0
    const s = size[n]
    if (s === null) { size[n] = v; return v }
    if (s > v) { size[n] = v; return v - s }
    return 0
  },
  max: (n, i, size, counter) => {
    const v = counter[i]
    if (!isNum(v)) return 0
    const s = size[n]
    if (s === null) { size[n] = v; return v }
    if (s < v) { size[n] = v; return v - s }
    return 0
  },
}

/** plotly: norm_functions.ts */
function normalize(norm: HistNorm, size: (number | null)[], total: number, inc: number[]): void {
  const n = size.length
  const scale = (f: (k: number) => number) => { for (let k = 0; k < n; k++) size[k] = (size[k] as number) * f(k) }
  if (norm === 'percent') scale(() => 100 / total)
  else if (norm === 'probability') scale(() => 1 / total)
  else if (norm === 'density') scale(k => inc[k])
  else if (norm === 'probability density') scale(k => inc[k] / total)
}

/** plotly: calc.ts#cdf */
function cdf(size: (number | null)[], direction: 'increasing' | 'decreasing', currentBin: 'include' | 'exclude' | 'half'): void {
  const s = size as number[]
  let prevSum = 0
  const firstHalfPoint = (i: number) => { prevSum = s[i]; s[i] /= 2 }
  const nextHalfPoint = (i: number) => { const vi = s[i]; s[i] = prevSum + vi / 2; prevSum += vi }
  if (currentBin === 'half') {
    if (direction === 'increasing') {
      firstHalfPoint(0)
      for (let i = 1; i < s.length; i++) nextHalfPoint(i)
    } else {
      firstHalfPoint(s.length - 1)
      for (let i = s.length - 2; i >= 0; i--) nextHalfPoint(i)
    }
  } else if (direction === 'increasing') {
    for (let i = 1; i < s.length; i++) s[i] += s[i - 1]
    if (currentBin === 'exclude') { s.unshift(0); s.pop() }
  } else {
    for (let i = s.length - 2; i >= 0; i--) s[i] += s[i + 1]
    if (currentBin === 'exclude') { s.push(0); s.shift() }
  }
}

/** plotly: calc.ts#calc — one trace's bins, the data in each, normalized and accumulated, and what its hover spans
 *  need: its bin edges, how far its data sit from them, whether each bin's data share one value. */
function binTrace(h: HistogramInput, spec: BinSpec): {
  result: HistogramResult
  binEdges: number[]
  leftGap: number
  rightGap: number
  uniqueValsPerBin: boolean
  /** Which bin each of `result`'s is. */
  bins: number[]
} {
  const { trace } = h
  const cumulative = { enabled: false, direction: 'increasing' as const, currentbin: 'include' as const, ...trace.cumulative }
  let norm: HistNorm = trace.histnorm ?? ''
  let densityNorm = norm.includes('density')
  if (cumulative.enabled && densityNorm) {
    // a density's integral is the plain count's (or probability's)
    norm = norm.replace(/ ?density$/, '') as HistNorm
    densityNorm = false
  }
  const func: HistFunc = h.counter ? trace.histfunc ?? 'count' : 'count'
  const binFunc = BIN_FUNCS[func]
  const isAvg = func === 'avg'
  const sizeInit = func === 'max' || func === 'min' ? null : 0
  const pos: number[] = []
  const size: (number | null)[] = []
  const inputPoints: number[][] = []
  const binEdges: number[] = []
  const inc: number[] = []
  const counts: number[] = []
  let i = spec.start
  // (the end, a little lower in case of rounding errors)
  const binEnd = spec.end + (i - tickIncrement(i, spec.size, false)) / 1e6
  while (i < binEnd && pos.length < 1e6) {
    const i2 = tickIncrement(i, spec.size, false)
    pos.push((i + i2) / 2)
    size.push(sizeInit)
    inputPoints.push([])
    binEdges.push(i)
    if (densityNorm) inc.push(1 / (i2 - i))
    if (isAvg) counts.push(0)
    if (i2 <= i) break
    i = i2
  }
  binEdges.push(i)
  const nMax = size.length
  let total = 0
  let uniqueValsPerBin = true
  let leftGap = Infinity
  let rightGap = Infinity
  const counter = h.counter ?? []
  h.pos.forEach((posi, k) => {
    if (!isNum(posi)) return
    // plotly: lib/search.ts#findBin
    const n = floor((posi - spec.start) / spec.size + 1e-9)
    if (n < 0 || n >= nMax) return
    total += binFunc(n, k, size, counter, counts)
    if (uniqueValsPerBin && inputPoints[n].length && posi !== h.pos[inputPoints[n][0]]) uniqueValsPerBin = false
    inputPoints[n].push(k)
    leftGap = min(leftGap, posi - binEdges[n])
    rightGap = min(rightGap, binEdges[n + 1] - posi)
  })
  if (isAvg) total = average(size, counts)
  normalize(norm, size, total, inc)
  if (cumulative.enabled) cdf(size, cumulative.direction, cumulative.currentbin)
  const seriesLen = min(pos.length, size.length)
  let first = 0
  let last = seriesLen - 1
  for (let k = 0; k < seriesLen; k++) {
    if (size[k]) { first = k; break }
  }
  for (let k = seriesLen - 1; k >= first; k--) {
    if (size[k]) { last = k; break }
  }
  const result: HistogramResult = { p: [], s: [], pts: [], ...!cumulative.enabled && { ph: [] } }
  const bins: number[] = []
  for (let k = first; k <= last; k++) {
    const s = size[k]
    if (!isNum(pos[k]) || !isNum(s)) continue
    bins.push(k)
    result.p.push(pos[k])
    result.s.push(s)
    result.pts.push(inputPoints[k])
    if (result.ph) {
      // (the bins' rounded edges, when their data differ, come after the group's gaps are known: `binHistograms`)
      const v = inputPoints[k].length ? h.pos[inputPoints[k][0]] as number : pos[k]
      result.ph.push([v, v])
    }
  }
  if (result.p.length === 1) result.width1 = tickIncrement(result.p[0], spec.size, false) - result.p[0]
  return { result, binEdges, leftGap, rightGap, uniqueValsPerBin, bins }
}

/** plotly: average.ts — each bin's mean (`null` when empty); their sum. */
function average(size: (number | null)[], counts: number[]): number {
  let total = 0
  for (let i = 0; i < size.length; i++) {
    if (counts[i]) {
      size[i] = (size[i] as number) / counts[i]
      total += size[i] as number
    } else size[i] = null
  }
  return total
}

/**
 * A bin edge's hover value: rounded at the largest digit that changes across the gaps between the group's data and
 * its bins' edges; a right edge one digit lower, so a value on an edge reads as in one bin, unless that takes over 3
 * digits more. plotly: bin_label_vals.ts (numeric).
 */
function binSpanLabelRound(leftGap: number, rightGap: number, binEdges: number[]): (v: number, isRightEdge: boolean) => number {
  const dv0 = -1.1 * rightGap
  const dv1 = -0.1 * rightGap
  const dv2 = leftGap - dv1
  const [edge0, edge1] = binEdges
  const leftDigit = min(biggestDigitChanged(edge0 + dv1, edge0 + dv2), biggestDigitChanged(edge1 + dv1, edge1 + dv2))
  const rightDigit = min(biggestDigitChanged(edge0 + dv0, edge0 + dv1), biggestDigitChanged(edge1 + dv0, edge1 + dv1))
  let digit: number
  let disambiguateEdges: boolean
  if (leftDigit > rightDigit && rightDigit < abs(edge1 - edge0) / 4000) {
    digit = leftDigit
    disambiguateEdges = false
  } else {
    digit = min(leftDigit, rightDigit)
    disambiguateEdges = true
  }
  return (v, isRightEdge) => {
    let roundedV = digit * round(v / digit)
    // rounded down, and could round up and still be within the gap: do
    if (roundedV + digit / 10 < v && roundedV + digit * 0.9 < v + leftGap) roundedV += digit
    if (isRightEdge && disambiguateEdges) roundedV -= digit
    return roundedV
  }
}

/** plotly: bin_label_vals.ts#biggestDigitChanged — the largest power of 10 whose digit changes across `[v1, v2]`. */
function biggestDigitChanged(v1: number, v2: number): number {
  // crossing zero: can't say
  if (v1 * v2 <= 0) return Infinity
  let digit = pow(10, floor(log(abs(v2 - v1)) / LN10))
  for (let i = 0; i < 10; i++) {
    const nextDigit = pow(10, floor(log(digit * 80) / LN10))
    if (digit === nextDigit) break
    if (floor(v2 / nextDigit) - floor(v1 / nextDigit) > 0.1) digit = nextDigit
    else break
  }
  return digit
}
