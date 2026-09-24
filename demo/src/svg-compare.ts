// Scene extraction for the scene-parity harness: the same "comparable" structure is built from
// our `Scene` (`fromScene`) and from a rendered plotly graph div (`fromPlotly`), then compared in
// `e2e/svg-scene-parity.spec.ts`. Runs in the browser (colors are normalized via computed styles).
import type { Scene } from '../../src/svg/scene'

export type Pt = [number, number]
export interface Seg { x1: number, y1: number, x2: number, y2: number }

export interface AxisC {
  /** Resolved range, linear space. */
  range: [number, number]
  /** Tick values (linear space) and labels, from `ax._vals` / `computeTicks`. */
  tickValues: number[]
  tickLabels: string[]
  /** Tick pixel positions (absolute). */
  tickPos: number[]
  /** Drawn labels: anchor point, `text-anchor`, lines. */
  labels: { x: number, y: number, anchor: string, lines: string[] }[]
  tickMarks: { segments: Seg[], color: string, width: number } | null
  grid: { segments: Seg[], color: string, width: number } | null
  zeroline: { segment: Seg, color: string, width: number } | null
  line: { segment: Seg, color: string, width: number } | null
  title: { lines: string[], x: number, y: number, fontSize: number } | null
  font: { size: number, color: string } | null
}

export interface BarsC {
  rects: { x: number, y: number, width: number, height: number, fill: string }[]
  lineWidth: number
  /** Only compared when `lineWidth > 0`. */
  lineColor: string | null
}

export interface ScatterC {
  /** Line: all valid points in order (plotly: calcdata + `c2p`; see header note in the spec). */
  linePoints: Pt[] | null
  /** Line: per painted segment, first and last point (plotly: parsed `path.js-line` `d`). */
  segmentEnds: [Pt, Pt][] | null
  lineColor: string | null
  lineWidth: number | null
  dash: number[] | null
  markers: Pt[] | null
  markerR: number | null
  markerColor: string | null
}

export interface Comparable {
  size: { width: number, height: number }
  plot: { x: number, y: number, width: number, height: number }
  paperBg: string
  plotBg: string
  x: AxisC
  y: AxisC
  bars: BarsC[]
  scatters: ScatterC[]
}

let colorProbe: HTMLDivElement | null = null
/** Any CSS color (incl. `var(--x, fallback)`) → computed `rgb(...)` / `rgba(...)`. */
export function normColor(c: string | null | undefined): string {
  if (!c) return ''
  if (!colorProbe) {
    colorProbe = document.createElement('div')
    colorProbe.style.display = 'none'
    document.body.appendChild(colorProbe)
  }
  colorProbe.style.color = ''
  colorProbe.style.color = c
  if (!colorProbe.style.color) throw new Error(`unparseable color ${JSON.stringify(c)}`)
  return getComputedStyle(colorProbe).color
}

const px = (s: string | null | undefined) => s ? parseFloat(s) : 0
const dashNums = (s: string | null | undefined) => !s || s === 'none' ? [] : s.split(/[\s,]+/).filter(Boolean).map(parseFloat)

// ---------------------------------------------------------------------------
// Ours

export function fromScene(scene: Scene): Comparable {
  const axis = (letter: 'x' | 'y'): AxisC => {
    const a = letter === 'x' ? scene.xaxis : scene.yaxis
    return {
      range: a.range,
      tickValues: a.ticks.map(t => t.value),
      tickLabels: a.ticks.map(t => t.text),
      tickPos: a.ticks.map(t => t.pos),
      labels: a.ticks.flatMap(t => t.label ? [{ x: t.label.x, y: t.label.y, anchor: t.label.anchor, lines: t.label.lines }] : []),
      tickMarks: a.tickMarks && { segments: a.tickMarks.segments, color: normColor(a.tickMarks.color), width: a.tickMarks.width },
      grid: a.grid && a.grid.segments.length ? { segments: a.grid.segments, color: normColor(a.grid.color), width: a.grid.width } : null,
      zeroline: a.zeroline && { segment: a.zeroline.segment, color: normColor(a.zeroline.color), width: a.zeroline.width },
      line: a.line && { segment: a.line.segment, color: normColor(a.line.color), width: a.line.width },
      title: a.title && { lines: a.title.lines, x: a.title.x, y: a.title.y, fontSize: a.title.font.size },
      font: a.font ? { size: a.font.size, color: normColor(a.font.color) } : null,
    }
  }
  return {
    size: { width: scene.width, height: scene.height },
    plot: scene.plot,
    paperBg: normColor(scene.paperBg),
    plotBg: normColor(scene.plotBg),
    x: axis('x'),
    y: axis('y'),
    bars: scene.bars.map(b => ({
      rects: b.rects.map(r => ({ x: r.x, y: r.y, width: r.width, height: r.height, fill: normColor(r.fill) })),
      lineWidth: b.line.width,
      lineColor: b.line.width > 0 ? normColor(b.line.color) : null,
    })),
    scatters: scene.scatters.map(s => ({
      linePoints: s.line ? s.line.segments.flat() : null,
      segmentEnds: s.line ? s.line.segments.map(seg => [seg[0], seg[seg.length - 1]] as [Pt, Pt]) : null,
      lineColor: s.line ? normColor(s.line.color) : null,
      lineWidth: s.line ? s.line.width : null,
      dash: s.line ? dashNums(s.line.dasharray) : null,
      markers: s.markers ? s.markers.points.map(p => [p.x, p.y] as Pt) : null,
      markerR: s.markers ? s.markers.r : null,
      markerColor: s.markers ? normColor(s.markers.color) : null,
    })),
  }
}

// ---------------------------------------------------------------------------
// plotly

const TRANSLATE_RE = /translate\(\s*([-\d.e]+)[\s,]*([-\d.e]+)?\s*\)/g
/** Sum of all `translate(...)`s in an element's `transform` (plotly chains e.g. a multi-line shift). */
function translateOf(el: Element | null): Pt {
  let x = 0
  let y = 0
  for (const m of (el?.getAttribute('transform') ?? '').matchAll(TRANSLATE_RE)) {
    x += parseFloat(m[1])
    y += parseFloat(m[2] ?? '0')
  }
  return [x, y]
}

/** plotly styles translucent fills as `fill: rgb(...)` + `fill-opacity`; fold them into one color. */
function fillOf(el: SVGElement): string {
  const c = normColor(el.style.fill)
  const op = el.style.fillOpacity
  if (!op || +op === 1) return c
  const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(c)
  if (!m) throw new Error(`unexpected fill ${c}`)
  return normColor(`rgba(${m[1]}, ${m[2]}, ${m[3]}, ${(m[4] === undefined ? 1 : +m[4]) * +op})`)
}

/** `M x,y v len` / `M x,y h len` → segment (plotly grid/tick/zeroline paths). */
function relSegment(d: string, [tx, ty]: Pt): Seg {
  const m = /^M([-\d.e]+),([-\d.e]+)([vh])([-\d.e]+)$/.exec(d)
  if (!m) throw new Error(`unexpected path ${JSON.stringify(d)}`)
  const x = parseFloat(m[1]) + tx
  const y = parseFloat(m[2]) + ty
  const len = parseFloat(m[4])
  return m[3] === 'v' ? { x1: x, y1: y, x2: x, y2: y + len } : { x1: x, y1: y, x2: x + len, y2: y }
}

/** `M x,y H x2` / `M x,y V y2` → segment (plotly axis lines). */
function absSegment(d: string): Seg {
  const m = /^M([-\d.e]+),([-\d.e]+)([VH])([-\d.e]+)$/.exec(d)
  if (!m) throw new Error(`unexpected axis line path ${JSON.stringify(d)}`)
  const x = parseFloat(m[1])
  const y = parseFloat(m[2])
  const v = parseFloat(m[4])
  return m[3] === 'V' ? { x1: x, y1: y, x2: x, y2: v } : { x1: x, y1: y, x2: v, y2: y }
}

/** `M x,y L x,y L ...` → points. */
function polyline(d: string): Pt[] {
  if (!/^M/.test(d)) throw new Error(`unexpected line path ${JSON.stringify(d)}`)
  return d.slice(1).split('L').map(p => {
    const [x, y] = p.split(',').map(parseFloat)
    return [x, y]
  })
}

const BAR_RE = /^M([-\d.e]+),([-\d.e]+)V([-\d.e]+)H([-\d.e]+)V([-\d.e]+)Z$/

function lines(text: Element): string[] {
  const tspans = text.querySelectorAll('tspan.line')
  return tspans.length ? Array.from(tspans, t => t.textContent ?? '') : [text.textContent ?? '']
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromPlotly(gd: any): Comparable {
  const fl = gd._fullLayout
  const gs = fl._size
  const root: Element = gd
  const axis = (letter: 'x' | 'y'): AxisC => {
    const ax = fl[`${letter}axis`]
    const vals: { x: number, text: string }[] = ax._vals
    const tickPaths = Array.from(root.querySelectorAll(`.${letter}axislayer-above path.${letter}tick`))
    const tickFirst = tickPaths[0] as SVGPathElement | undefined
    const gridPaths = Array.from(root.querySelectorAll(`.gridlayer .${letter} path.${letter}grid`))
    const zl = root.querySelector(`.zerolinelayer path.${letter}zl`) as SVGPathElement | null
    const lineEl = root.querySelector(`path.${letter}lines-above`) as SVGPathElement | null
    const lineD = lineEl?.getAttribute('d') ?? ''
    const titleEl = root.querySelector(`text.${letter}title`)
    const labelEls = Array.from(root.querySelectorAll(`.${letter}axislayer-above g.${letter}tick text`))
    return {
      range: [ax._rl[0], ax._rl[1]],
      tickValues: vals.map(v => v.x),
      tickLabels: vals.map(v => v.text),
      tickPos: vals.map(v => ax._offset + ax.l2p(v.x)),
      labels: labelEls.map(t => {
        const [tx, ty] = translateOf(t)
        return { x: tx + px(t.getAttribute('x')), y: ty + px(t.getAttribute('y')), anchor: t.getAttribute('text-anchor') ?? '', lines: lines(t) }
      }),
      tickMarks: tickFirst
        ? {
          segments: tickPaths.map(p => relSegment(p.getAttribute('d')!, translateOf(p))),
          color: normColor(tickFirst.style.stroke),
          width: px(tickFirst.style.strokeWidth),
        }
        : null,
      grid: gridPaths.length
        ? {
          segments: gridPaths.map(p => relSegment(p.getAttribute('d')!, translateOf(p))),
          color: normColor((gridPaths[0] as SVGPathElement).style.stroke),
          width: px((gridPaths[0] as SVGPathElement).style.strokeWidth),
        }
        : null,
      zeroline: zl ? { segment: relSegment(zl.getAttribute('d')!, translateOf(zl)), color: normColor(zl.style.stroke), width: px(zl.style.strokeWidth) } : null,
      line: lineEl && lineD && lineD !== 'M0,0'
        ? { segment: absSegment(lineD), color: normColor(lineEl.style.stroke), width: px(lineEl.style.strokeWidth) }
        : null,
      title: titleEl
        ? { lines: lines(titleEl), x: px(titleEl.getAttribute('x')), y: px(titleEl.getAttribute('y')), fontSize: px((titleEl as SVGTextElement).style.fontSize) }
        : null,
      // (plotly drops `tickfont` when `showticklabels: false`)
      font: ax.showticklabels ? { size: ax.tickfont.size, color: normColor(ax.tickfont.color) } : null,
    }
  }

  const bars: BarsC[] = Array.from(root.querySelectorAll('.barlayer .trace.bars')).map(tr => {
    const paths = Array.from(tr.querySelectorAll('g.point > path')) as SVGPathElement[]
    const rects = paths.flatMap(p => {
      const d = p.getAttribute('d') ?? ''
      // blank bars (missing / zero size, no outline) are painted as zero-extent paths; skip them
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((p.parentNode as any).__data__?.isBlank) return []
      const m = BAR_RE.exec(d)
      if (!m) throw new Error(`unexpected bar path ${JSON.stringify(d)}`)
      const [x0, y0, y1, x1] = [m[1], m[2], m[3], m[4]].map(parseFloat)
      return [{
        x: gs.l + Math.min(x0, x1),
        y: gs.t + Math.min(y0, y1),
        width: Math.abs(x1 - x0),
        height: Math.abs(y1 - y0),
        fill: fillOf(p),
      }]
    })
    const first = paths[0]
    const lineWidth = first ? px(first.style.strokeWidth) : 0
    return { rects, lineWidth, lineColor: lineWidth > 0 ? normColor(first.style.stroke) : null }
  })

  // calcdata (for line points) by trace index, for the visible scatter traces in draw order
  const scatterCd = (gd.calcdata as { trace: { type: string, visible: unknown, mode: string } }[][])
    .filter(cd => cd[0].trace.type === 'scatter' && cd[0].trace.visible === true)
  const xa = fl.xaxis
  const ya = fl.yaxis
  const scatters: ScatterC[] = Array.from(root.querySelectorAll('.scatterlayer .trace.scatter')).map((tr, k) => {
    const trace = scatterCd[k][0].trace
    const hasLines = trace.mode.includes('lines')
    const hasMarkers = trace.mode.includes('markers')
    const linePaths = Array.from(tr.querySelectorAll('path.js-line')) as SVGPathElement[]
    const segs = linePaths.map(p => polyline(p.getAttribute('d')!).map(([x, y]) => [x + gs.l, y + gs.t] as Pt))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const validPts = (scatterCd[k] as any[])
      .filter(di => typeof di.x === 'number' && typeof di.y === 'number')
      .map(di => [xa._offset + xa.c2p(di.x), ya._offset + ya.c2p(di.y)] as Pt)
    const pointPaths = Array.from(tr.querySelectorAll('g.points path.point')) as SVGPathElement[]
    const firstLine = linePaths[0]
    const firstPoint = pointPaths[0]
    return {
      linePoints: hasLines ? validPts : null,
      segmentEnds: hasLines ? segs.map(s => [s[0], s[s.length - 1]] as [Pt, Pt]) : null,
      lineColor: hasLines && firstLine ? normColor(firstLine.style.stroke) : null,
      lineWidth: hasLines && firstLine ? px(firstLine.style.strokeWidth) : null,
      dash: hasLines && firstLine ? dashNums(firstLine.style.strokeDasharray) : null,
      markers: hasMarkers ? pointPaths.map(p => { const [x, y] = translateOf(p); return [x + gs.l, y + gs.t] as Pt }) : null,
      markerR: hasMarkers && firstPoint ? parseFloat(/^M([\d.]+),0A/.exec(firstPoint.getAttribute('d')!)![1]) : null,
      markerColor: hasMarkers && firstPoint ? fillOf(firstPoint) : null,
    }
  })

  return {
    size: { width: fl.width, height: fl.height },
    plot: { x: gs.l, y: gs.t, width: gs.w, height: gs.h },
    paperBg: normColor(fl.paper_bgcolor),
    plotBg: normColor(fl.plot_bgcolor),
    x: axis('x'),
    y: axis('y'),
    bars,
    scatters,
  }
}
