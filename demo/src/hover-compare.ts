// Hover extraction for the hover-parity harness: the same "comparable" structure from plotly's
// `.hoverlayer` and from `<SvgPlot>`'s `g.pltly-hover`, in absolute SVG pixels. Runs in the browser
// (colors are normalized via computed styles). Compared in `e2e/svg-hover-parity.spec.ts`.
import { dashNums, fillFromDom, fillOf, lines, normColor, pointTextC, pointTextFromPlotly, translateOf, type PatternC, type PointTextC, type Pt } from './svg-compare'

export interface HoverTextC {
  lines: string[]
  x: number
  y: number
  anchor: string
  fontSize: number
  fontFamily: string
  color: string
}

export interface PointLabelC {
  /** The label box outline (path vertices, absolute), arrow tip included. */
  box: Pt[]
  fill: string
  stroke: string
  nums: HoverTextC
  name: HoverTextC | null
  nameRect: { x: number, y: number, width: number, height: number, fill: string } | null
}

export interface CommonLabelC {
  box: Pt[]
  fill: string
  stroke: string
  text: HoverTextC
}

export interface UnifiedItemC {
  x: number
  y: number
  text: HoverTextC
  symbolOpacity: number
  fill: { x: number, y: number, width: number, height: number, color: string } | null
  line: { x1: number, x2: number, y: number, color: string, width: number, dash: number[] } | null
  marker: { x: number, y: number, r: number, color: string, opacity: number, lineColor: string | null, lineWidth: number } | null
  bar: { x: number, y: number, fill: string, pattern: PatternC | null } | null
  sample: PointTextC | null
}

export interface UnifiedC {
  bg: { x: number, y: number, width: number, height: number, fill: string, stroke: string, strokeWidth: number }
  title: HoverTextC | null
  items: UnifiedItemC[]
}

export type SpikeC =
  | { kind: 'line', x1: number, y1: number, x2: number, y2: number, stroke: string, width: number, dash: number[] }
  | { kind: 'circle', cx: number, cy: number, r: number, fill: string }

export interface HoverC {
  labels: PointLabelC[]
  common: CommonLabelC | null
  unified: UnifiedC | null
  spikes: SpikeC[]
}

const num = (s: string | null | undefined) => s ? parseFloat(s) : 0

/** SVG path (`M L H V h v Z`, as plotly's hover paths use) → vertices, translated. */
export function pathVertices(d: string, [tx, ty]: Pt): Pt[] {
  const tokens = d.match(/[MLHVZmlhvz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
  const out: Pt[] = []
  let x = 0
  let y = 0
  let i = 0
  let cmd = ''
  const next = () => parseFloat(tokens[i++])
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++]
    switch (cmd) {
      case 'M': case 'L': x = next(); y = next(); break
      case 'H': x = next(); break
      case 'V': y = next(); break
      case 'h': x += next(); break
      case 'v': y += next(); break
      case 'Z': case 'z': continue
      default: throw new Error(`unexpected path command ${cmd} in ${d}`)
    }
    out.push([x + tx, y + ty])
  }
  return out
}

function textC(el: SVGTextElement, [tx, ty]: Pt, style: 'css' | 'attr'): HoverTextC {
  const get = (css: string, a: string) => style === 'css' ? el.style.getPropertyValue(css) : el.getAttribute(a) ?? ''
  return {
    lines: lines(el),
    x: tx + num(el.getAttribute('x')),
    y: ty + num(el.getAttribute('y')),
    anchor: el.getAttribute('text-anchor') ?? 'start',
    fontSize: parseFloat(get('font-size', 'font-size')),
    fontFamily: get('font-family', 'font-family').replace(/'/g, '"'),
    color: normColor(get('fill', 'fill')),
  }
}

/** DOM order isn't compared: plotly keeps a label's element (and its place) from one hover to the next,
 *  so its order depends on where the pointer was before. */
function byNameAndPosition(labels: PointLabelC[]): PointLabelC[] {
  const name = (l: PointLabelC) => l.name?.lines.join() ?? ''
  return [...labels].sort((a, b) => name(a).localeCompare(name(b)) || a.nums.y - b.nums.y || a.nums.x - b.nums.x)
}

// ---------------------------------------------------------------------------
// plotly

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function hoverFromPlotly(gd: any): HoverC {
  const layer = (gd as Element).querySelector('.hoverlayer')!
  const labels: PointLabelC[] = Array.from(layer.querySelectorAll(':scope > g.hovertext')).map(g => {
    const t = translateOf(g)
    const path = g.querySelector('path') as SVGPathElement
    const name = g.querySelector('text.name') as SVGTextElement | null
    const rect = g.querySelector('rect') as SVGRectElement | null
    return {
      box: pathVertices(path.getAttribute('d')!, t),
      fill: normColor(path.style.fill),
      stroke: normColor(path.style.stroke),
      nums: textC(g.querySelector('text.nums') as SVGTextElement, t, 'css'),
      name: name ? textC(name, t, 'css') : null,
      nameRect: rect ? { x: t[0] + num(rect.getAttribute('x')), y: t[1] + num(rect.getAttribute('y')), width: num(rect.getAttribute('width')), height: num(rect.getAttribute('height')), fill: fillOf(rect) } : null,
    }
  })
  const ax = layer.querySelector(':scope > g.axistext')
  let common: CommonLabelC | null = null
  if (ax) {
    const t = translateOf(ax)
    const path = ax.querySelector('path') as SVGPathElement
    common = { box: pathVertices(path.getAttribute('d')!, t), fill: normColor(path.style.fill), stroke: normColor(path.style.stroke), text: textC(ax.querySelector('text') as SVGTextElement, t, 'css') }
  }
  const lg = layer.querySelector<SVGGElement>(':scope > g.legend')
  let unified: UnifiedC | null = null
  if (lg) {
    // (`unifiedHoverY` moves it by CSS)
    const css = lg.style.transform && new DOMMatrix(getComputedStyle(lg).transform)
    const t: Pt = css ? [css.e, css.f] : translateOf(lg)
    const bg = lg.querySelector('rect.bg') as SVGRectElement
    const title = lg.querySelector('text.legendtitletext') as SVGTextElement | null
    const items = Array.from(lg.querySelectorAll('g.traces')).map(tr => {
      const [gx, gy] = translateOf(tr.parentElement)
      const [ix, iy] = translateOf(tr)
      const o: Pt = [t[0] + gx + ix, t[1] + gy + iy]
      const lineEl = tr.querySelector('g.legendlines path') as SVGPathElement | null
      const pt = tr.querySelector('g.legendpoints path.scatterpts') as SVGPathElement | null
      const barEl = tr.querySelector('g.legendpoints path.legendundefined') as SVGPathElement | null
      const fillEl = tr.querySelector('g.legendfill path') as SVGPathElement | null
      const sampleEl = tr.querySelector('g.legendpoints g.pointtext text') as SVGTextElement | null
      let fill: UnifiedItemC['fill'] = null
      if (fillEl) {
        const m = /^M([-\d.]+),([-\d.]+)h([-\d.]+)v([-\d.]+)h-[\d.]+z$/.exec(fillEl.getAttribute('d') ?? '')
        if (!m) throw new Error(`unexpected legend fill ${fillEl.getAttribute('d')}`)
        fill = { x: o[0] + parseFloat(m[1]), y: o[1] + parseFloat(m[2]), width: parseFloat(m[3]), height: parseFloat(m[4]), color: fillOf(fillEl) }
      }
      let line: UnifiedItemC['line'] = null
      if (lineEl) {
        const m = /^M([-\d.]+),([-\d.]+)h([-\d.]+)$/.exec(lineEl.getAttribute('d') ?? '')
        if (!m) throw new Error(`unexpected legend line ${lineEl.getAttribute('d')}`)
        const x1 = o[0] + parseFloat(m[1])
        line = { x1, x2: x1 + parseFloat(m[3]), y: o[1] + parseFloat(m[2]), color: fillOf(lineEl, 'stroke'), width: num(lineEl.style.strokeWidth), dash: dashNums(lineEl.style.strokeDasharray) }
      }
      let marker: UnifiedItemC['marker'] = null
      if (pt) {
        const [mx, my] = translateOf(pt)
        const lw = num(pt.style.strokeWidth)
        marker = { x: o[0] + mx, y: o[1] + my, r: parseFloat(/^M([\d.]+),0A/.exec(pt.getAttribute('d')!)![1]), color: fillOf(pt), opacity: parseFloat(pt.style.opacity || '1'), lineColor: lw ? fillOf(pt, 'stroke') : null, lineWidth: lw }
      }
      let bar: UnifiedItemC['bar'] = null
      if (barEl) {
        const [bx, by] = translateOf(barEl)
        bar = { x: o[0] + bx - 6, y: o[1] + by - 6, ...fillFromDom(barEl, [o[0] + bx, o[1] + by]) }
      }
      return {
        x: o[0],
        y: o[1],
        text: textC(tr.querySelector('text.legendtext') as SVGTextElement, o, 'css'),
        symbolOpacity: parseFloat((tr.querySelector('g.layers') as SVGElement | null)?.style.opacity || '1'),
        fill,
        line,
        marker,
        bar,
        sample: sampleEl && pointTextFromPlotly(sampleEl, o),
      }
    })
    unified = {
      bg: { x: t[0] + num(bg.getAttribute('x')), y: t[1] + num(bg.getAttribute('y')), width: num(bg.getAttribute('width')), height: num(bg.getAttribute('height')), fill: fillOf(bg), stroke: normColor(bg.style.stroke), strokeWidth: num(bg.style.strokeWidth) },
      title: title ? textC(title, t, 'css') : null,
      items,
    }
  }
  const spikes: SpikeC[] = Array.from(layer.querySelectorAll(':scope > .spikeline')).map(el => el.tagName === 'circle'
    ? { kind: 'circle' as const, cx: num(el.getAttribute('cx')), cy: num(el.getAttribute('cy')), r: num(el.getAttribute('r')), fill: normColor(el.getAttribute('fill')) }
    : { kind: 'line' as const, x1: num(el.getAttribute('x1')), y1: num(el.getAttribute('y1')), x2: num(el.getAttribute('x2')), y2: num(el.getAttribute('y2')), stroke: normColor(el.getAttribute('stroke')), width: num(el.getAttribute('stroke-width')), dash: dashNums(el.getAttribute('stroke-dasharray')) })
  return { labels: byNameAndPosition(labels), common, unified, spikes }
}

// ---------------------------------------------------------------------------
// ours

export function hoverFromSvg(root: Element): HoverC {
  const layer = root.querySelector('g.pltly-hover')!
  const labels: PointLabelC[] = Array.from(layer.querySelectorAll(':scope > g.pltly-hover-label')).map(g => {
    const t = translateOf(g)
    const path = g.querySelector('path')!
    const name = g.querySelector('text.name') as SVGTextElement | null
    const rect = g.querySelector('rect')
    return {
      box: pathVertices(path.getAttribute('d')!, t),
      fill: normColor(path.getAttribute('fill')),
      stroke: normColor(path.getAttribute('stroke')),
      nums: textC(g.querySelector('text.nums') as SVGTextElement, t, 'attr'),
      name: name ? textC(name, t, 'attr') : null,
      nameRect: rect ? { x: t[0] + num(rect.getAttribute('x')), y: t[1] + num(rect.getAttribute('y')), width: num(rect.getAttribute('width')), height: num(rect.getAttribute('height')), fill: normColor(rect.getAttribute('fill')) } : null,
    }
  })
  const ax = layer.querySelector(':scope > g.pltly-hover-axis')
  let common: CommonLabelC | null = null
  if (ax) {
    const t = translateOf(ax)
    const path = ax.querySelector('path')!
    common = { box: pathVertices(path.getAttribute('d')!, t), fill: normColor(path.getAttribute('fill')), stroke: normColor(path.getAttribute('stroke')), text: textC(ax.querySelector('text') as SVGTextElement, t, 'attr') }
  }
  const ug = layer.querySelector(':scope > g.pltly-hover-unified')
  let unified: UnifiedC | null = null
  if (ug) {
    const t = translateOf(ug)
    const bg = ug.querySelector('rect.bg')!
    const title = ug.querySelector('text.title') as SVGTextElement | null
    unified = {
      bg: { x: t[0] + num(bg.getAttribute('x')), y: t[1] + num(bg.getAttribute('y')), width: num(bg.getAttribute('width')), height: num(bg.getAttribute('height')), fill: normColor(bg.getAttribute('fill')), stroke: normColor(bg.getAttribute('stroke')), strokeWidth: num(bg.getAttribute('stroke-width')) },
      title: title ? textC(title, t, 'attr') : null,
      items: Array.from(ug.querySelectorAll('g.pltly-hover-item')).map(it => {
        const [ix, iy] = translateOf(it)
        const o: Pt = [t[0] + ix, t[1] + iy]
        const sym = it.querySelector('g.symbol')!
        const l = sym.querySelector('line')
        const c = sym.querySelector('circle')
        const b = sym.querySelector<SVGRectElement>(':scope > rect:not(.pltly-fill-swatch)')
        const f = sym.querySelector<SVGRectElement>(':scope > rect.pltly-fill-swatch')
        const s = sym.querySelector<SVGTextElement>(':scope > text.pltly-text-sample')
        const clw = c ? num(c.getAttribute('stroke-width') ?? '0') : 0
        return {
          x: o[0],
          y: o[1],
          text: textC(it.querySelector(':scope > text') as SVGTextElement, o, 'attr'),
          symbolOpacity: parseFloat(sym.getAttribute('opacity') || '1'),
          fill: f && { x: o[0] + num(f.getAttribute('x')), y: o[1] + num(f.getAttribute('y')), width: num(f.getAttribute('width')), height: num(f.getAttribute('height')), color: normColor(f.getAttribute('fill')) },
          line: l && { x1: o[0] + num(l.getAttribute('x1')), x2: o[0] + num(l.getAttribute('x2')), y: o[1] + num(l.getAttribute('y1')), color: normColor(l.getAttribute('stroke')), width: num(l.getAttribute('stroke-width')), dash: dashNums(l.getAttribute('stroke-dasharray')) },
          marker: c && { x: o[0] + num(c.getAttribute('cx')), y: o[1] + num(c.getAttribute('cy')), r: num(c.getAttribute('r')), color: normColor(c.getAttribute('fill')), opacity: num(c.getAttribute('opacity') ?? '1'), lineColor: clw ? normColor(c.getAttribute('stroke')) : null, lineWidth: clw },
          bar: b && { x: o[0] + num(b.getAttribute('x')), y: o[1] + num(b.getAttribute('y')), ...fillFromDom(b, o) },
          sample: s && pointTextC({
            x: o[0] + num(s.getAttribute('x')),
            y: o[1] + num(s.getAttribute('y')),
            anchor: s.getAttribute('text-anchor') ?? 'start',
            lines: lines(s),
            font: { family: s.getAttribute('font-family') ?? '', size: num(s.getAttribute('font-size')), color: s.getAttribute('fill') ?? '', shadow: s.style.textShadow || undefined },
          }),
        }
      }),
    }
  }
  const spikes: SpikeC[] = Array.from(layer.querySelectorAll(':scope > .pltly-spikeline')).map(el => el.tagName === 'circle'
    ? { kind: 'circle' as const, cx: num(el.getAttribute('cx')), cy: num(el.getAttribute('cy')), r: num(el.getAttribute('r')), fill: normColor(el.getAttribute('fill')) }
    : { kind: 'line' as const, x1: num(el.getAttribute('x1')), y1: num(el.getAttribute('y1')), x2: num(el.getAttribute('x2')), y2: num(el.getAttribute('y2')), stroke: normColor(el.getAttribute('stroke')), width: num(el.getAttribute('stroke-width')), dash: dashNums(el.getAttribute('stroke-dasharray')) })
  return { labels: byNameAndPosition(labels), common, unified, spikes }
}
