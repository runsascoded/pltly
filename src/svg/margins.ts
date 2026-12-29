/**
 * Margin pushes → plot area: plotly's automargin. Components that draw outside the plot area (the
 * legend, axis tick labels + titles with `automargin`) each register a push; the margins become the
 * smallest that fit every push.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `plots/plots.ts#autoMargin`: per-push `pad` (12px, or the smallest requested margin), the
 *   `maxSpaceW`/`maxSpaceH` scaling of oversized pushes, `xl`/`xr`/`yt`/`yb` defaulting to `x`/`y`.
 * - `plots/plots.ts#doAutoMargin`: the l/r and t/b pair solve over every pair of pushes (plus the
 *   requested margins as the `base` push), the `minreducedwidth/height` clamp, rounding;
 *   `#initMargins` (the requested margins, rounded); `#didMarginChange` (1px tolerance).
 * - `#doAutoMargin`'s `reservedMargin`: what container-referenced legends reserve on one side (plotly
 *   `legend/draw.ts#expandMargin`), less what the requested margin already leaves past the pushes. (Title
 *   automargin and shifted axes, which also reserve, aren't modeled.) plotly doesn't bound them, so a legend
 *   reserving the figure's width leaves no plot area; pltly shrinks them, in proportion, to keep the plot the
 *   pushes' minimum (`minreducedwidth` / `minreducedheight`, 64px).
 * - pltly's `added` margins: what container-referenced colorbars take on one side, past the requested margin and the
 *   pushes (not in them: the requested margin holds the axes' labels), shrunk the same way.
 */
const { abs, max, min, round } = Math

// plotly: plots/layout_attributes.ts (`minreducedwidth` / `minreducedheight`), plots.ts
const MIN_REDUCED = 64
const MIN_SPECIFIED = 2

export interface Margins { l: number, r: number, t: number, b: number }
/** plotly `_fullLayout._size`. */
export interface PlotSize extends Margins { w: number, h: number }

/**
 * One component's margin requirement (plotly `autoMargin`'s `o`): `x`/`y` are the plot fractions
 * of its anchor, `xl`/`xr`/`yt`/`yb` (default `x`/`y`) per-edge fractions, and `l`/`r`/`t`/`b` the
 * pixels it needs past them.
 */
export interface MarginPush {
  x: number
  y: number
  xl?: number
  xr?: number
  yt?: number
  yb?: number
  l: number
  r: number
  t: number
  b: number
}

/** plotly: plots.ts#initMargins — the margins as requested, rounded. */
export function baseSize(margin: Margins, size: { width: number, height: number }): PlotSize {
  const l = round(margin.l), r = round(margin.r), t = round(margin.t), b = round(margin.b)
  return { l, r, t, b, w: round(size.width) - l - r, h: round(size.height) - t - b }
}

/**
 * plotly: plots.ts#autoMargin (per push) + #doAutoMargin (all pushes). `autoexpand: false` isn't
 * handled here: callers pass no pushes (plotly records none).
 */
export function autoMargins(
  margin: Margins,
  size: { width: number, height: number },
  pushList: readonly MarginPush[],
  reservedList: readonly Partial<Margins>[] = [],
  addedList: readonly Partial<Margins>[] = [],
): PlotSize {
  const { width, height } = size
  const constrain = (v: number, lo: number, hi: number) => min(max(v, lo), hi)
  const maxSpaceW = max(0, width - constrain(width - margin.l - margin.r, MIN_SPECIFIED, MIN_REDUCED))
  const maxSpaceH = max(0, height - constrain(height - margin.t - margin.b, MIN_SPECIFIED, MIN_REDUCED))
  type Side = { val: number, size: number }
  const pushes: { l: Side, r: Side, t: Side, b: Side }[] = [{
    l: { val: 0, size: margin.l },
    r: { val: 1, size: margin.r },
    t: { val: 1, size: margin.t },
    b: { val: 0, size: margin.b },
  }]
  const pad = min(12, margin.l, margin.r, margin.t, margin.b)
  for (const push of pushList) {
    let { l, r, t, b } = push
    if (maxSpaceW) {
      const rW = (l + r) / maxSpaceW
      if (rW > 1) { l /= rW; r /= rW }
    }
    if (maxSpaceH) {
      const rH = (t + b) / maxSpaceH
      if (rH > 1) { t /= rH; b /= rH }
    }
    pushes.push({
      l: { val: push.xl ?? push.x, size: l + pad },
      r: { val: push.xr ?? push.x, size: r + pad },
      b: { val: push.yb ?? push.y, size: b + pad },
      t: { val: push.yt ?? push.y, size: t + pad },
    })
  }
  const sides = ['l', 'r', 't', 'b'] as const
  const reserved: Margins = { l: 0, r: 0, t: 0, b: 0 }
  for (const s of sides) {
    reserved[s] = max(0, ...reservedList.map(m => m[s] ?? 0))
    // only what the requested margin doesn't already leave past the largest push
    const pushed = max(0, ...pushes.slice(1).map(p => p[s].size))
    reserved[s] = max(0, reserved[s] - max(0, margin[s] - pushed)) + max(0, ...addedList.map(m => m[s] ?? 0))
  }
  const availW = width - reserved.l - reserved.r
  const availH = height - reserved.t - reserved.b
  let { l: ml, r: mr, t: mt, b: mb } = margin
  for (const p1 of pushes) {
    const { val: fl, size: pl } = p1.l
    const { val: fb, size: pb } = p1.b
    for (const p2 of pushes) {
      const { val: fr, size: pr } = p2.r
      if (fr > fl) {
        const newL = (pl * fr + (pr - availW) * fl) / (fr - fl)
        const newR = (pr * (1 - fl) + (pl - availW) * (1 - fr)) / (fr - fl)
        if (newL + newR > ml + mr) { ml = newL; mr = newR }
      }
      const { val: ft, size: pt } = p2.t
      if (ft > fb) {
        const newB = (pb * ft + (pt - availH) * fb) / (ft - fb)
        const newT = (pt * (1 - fb) + (pb - availH) * (1 - ft)) / (ft - fb)
        if (newB + newT > mb + mt) { mb = newB; mt = newT }
      }
    }
  }
  if (maxSpaceW) {
    const rW = (ml + mr) / maxSpaceW
    if (rW > 1) { ml /= rW; mr /= rW }
  }
  if (maxSpaceH) {
    const rH = (mb + mt) / maxSpaceH
    if (rH > 1) { mb /= rH; mt /= rH }
  }
  // (pltly's guard) reserved margins get what's left of the room the pushes may take
  const fit = (a: 'l' | 't', z: 'r' | 'b', room: number) => {
    const k = max(0, room) / (reserved[a] + reserved[z])
    if (k < 1) { reserved[a] *= k; reserved[z] *= k }
  }
  fit('l', 'r', maxSpaceW - round(ml) - round(mr))
  fit('t', 'b', maxSpaceH - round(mt) - round(mb))
  const l = round(ml) + reserved.l, r = round(mr) + reserved.r, t = round(mt) + reserved.t, b = round(mb) + reserved.b
  return { l, r, t, b, w: round(width) - l - r, h: round(height) - t - b }
}

/** plotly: plots.ts#didMarginChange (1px tolerance, so rounding noise can't loop forever). */
export function didMarginChange(a: PlotSize, b: PlotSize): boolean {
  return (['l', 'r', 't', 'b', 'w', 'h'] as const).some(k => abs(b[k] - a[k]) > 1)
}
