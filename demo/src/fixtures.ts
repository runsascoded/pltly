// Plot fixtures shared by the demo page (`main.tsx`, guarded by the plotly-backend e2e specs) and
// the backend-parity page (`svg-interact.tsx`).

export const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
export const lineData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'A', x, y: x.map(v => v), line: { width: 2, color: '#1f77b4' } },
  { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' } },
  { type: 'scatter', mode: 'lines', name: 'C', x, y: x.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' } },
]

// Shadow-trace fixture: a single visible legend entry per group. Group 'B' has
// one visible member (B) plus a chain of `showlegend:false` segments (B-old1,
// B-old2). Hovering C should fade ALL B segments (including the shadows) — the
// bug regressed here is that pltly skipped `showlegend:false` traces
// unconditionally, so older segments stayed solid. Single-visible-member group
// → color is irrelevant to matching; here the shadows happen to share B's
// color (the tomat WallclockPlot shape, where restart segments share the
// metric's color), but `shadow-recolor` below covers the different-color case.
export const shadowData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'B-old1', x, y: x.map(v => v * 1.5 - 2), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'B-old2', x, y: x.map(v => v * 1.5 - 1), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'C', x, y: x.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' }, legendgroup: 'C', showlegend: true },
]

// crashes case: shadow deliberately a DIFFERENT color from its visible sibling
// (crashes' 12mo overlay uses `lightenColor`, its "future" segment uses
// `fadeColor`). Group 'P' has ONE visible member (P, blue) + one shadow
// (P-future, a lighter blue — distinct hex), so color must be IGNORED for the
// shadow to follow P. The old `(legendgroup, line.color)` tuple key failed
// here: P-future's color ≠ P's → it stayed solid when P was faded. Hover Q:
// both P and P-future must fade.
export const recolorData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'P', x, y: x.map(v => v * 1.2), line: { width: 2, color: '#1f77b4' }, legendgroup: 'P', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'P-future', x, y: x.map(v => v * 1.2 + 3), line: { width: 2, color: '#9ecae1' }, legendgroup: 'P', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'Q', x, y: x.map(v => v * 0.6 + 1), line: { width: 2, color: '#2ca02c' }, legendgroup: 'Q', showlegend: true },
]

// tomat multi-metric case: ONE group ('losses') with TWO visible members (TL
// red, VL orange), each with a same-color `showlegend:false` shadow. This is
// the case that *requires* color in the rule: hovering TL must fade VL and
// VL-old (orange) but keep TL and TL-old (red) solid. A legendgroup-only rule
// would (wrongly) treat both shadows identically.
export const multiData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'TL', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'VL', x, y: x.map(v => v * 1.5 + 4), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'losses', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'TL-old', x, y: x.map(v => v * 1.5 - 3), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'VL-old', x, y: x.map(v => v * 1.5 + 1), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'losses', showlegend: false },
]
export const barData: any[] = [
  { type: 'bar', name: 'A', x, y: x.map(v => v + 1), marker: { color: '#1f77b4' } },
  { type: 'bar', name: 'B', x, y: x.map(v => v * 1.2), marker: { color: '#ff7f0e' } },
  { type: 'bar', name: 'C', x, y: x.map(v => v * 0.8 + 1), marker: { color: '#2ca02c' } },
]

/** (`hovermode: 'closest'`: plotly's default, which these fixtures were written for; `<Plot>`'s is unified for bars
 *  and lines) */
export const baseLayout: any = {
  hovermode: 'closest',
  height: 220,
  margin: { l: 36, r: 16, t: 8, b: 28 },
  showlegend: true,
  legend: { orientation: 'h', y: -0.2 },
}
