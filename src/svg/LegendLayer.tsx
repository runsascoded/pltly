/** Renders the legend, and scrolls it when it's taller than `maxheight`. */
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { SHOW_ALL_TRACE, type LegendEntry, type LegendItemScene, type LegendItemSize, type LegendScene } from './legend'
import type { LegendTarget } from '../interaction/legend-targets'
import { BarSwatch } from './PatternFill'
import { TextAt, TextLines } from './TextLines'
import { symbolPath, type MarkerSymbol } from './symbols'

const { max, min } = Math

// plotly: components/legend/constants.ts
const SCROLLBAR_COLOR = '#808BA4'

/** Legend item event hooks (interaction lives in `<SvgPlot>`; `SceneSvg` only forwards). `target`: the part under
 *  the pointer, with `split` (else `'label'`, for the whole item); "Hide all" (`SHOW_ALL_TRACE`) is a label. */
export interface LegendItemHandlers {
  onMouseOver?: (trace: number, target: LegendTarget) => void
  onMouseOut?: (trace: number, target: LegendTarget) => void
  onClick?: (trace: number, target: LegendTarget) => void
  onDoubleClick?: (trace: number) => void
}

/** A custom legend item's interaction state. */
export interface LegendItemState {
  /** The pointer is over the item. */
  hovered: boolean
  /** Clicked (pinned / soloed). */
  pinned: boolean
  /** The plot's active trace (pinned, else hovered, else another plot's), so it's highlighted. */
  active: boolean
  /** Another trace is active, so this one is faded. */
  dimmed: boolean
}

/** Custom legend items: `size` gives each entry's box (layout reserves it, in place of plotly's symbol and text),
 *  and `render` draws it, with `(0, 0)` the box's top-left. pltly keeps the item's hover, click / pin and drag. */
export interface LegendItemRenderer {
  size: LegendItemSize
  render: (entry: LegendEntry, state: LegendItemState) => ReactNode
}

export interface LegendRenderOpts {
  handlers?: LegendItemHandlers
  /** Font weight per trace index (e.g. the pinned trace bold). */
  fontWeight?: (trace: number) => string | number | undefined
  /** Whether a trace's item is pinned: its `<g>` gets `pltly-legend-item--pinned`, and (`pinBox`) a box behind it. */
  pinned?: (trace: number) => boolean
  /** A pinned item (not a custom one, which draws its own) gets a box behind it, `pltly-legend-pin`: its hit area,
   *  tinted with the legend's text color. */
  pinBox?: boolean
  /** Draws custom items (`LegendItemScene.custom`); without it, they're left empty. */
  renderItem?: LegendItemRenderer['render']
  /** Each custom item's state, by trace index. */
  itemState?: (trace: number) => LegendItemState
  /** A hit region for the swatch and one for the label (`.pltly-legend-swatch-hit`, `.pltly-legend-label-hit`), in
   *  place of the item's one, so handlers get the part (`legend.swatch` / `legend.label`). Custom items keep one. */
  split?: boolean
  /** Whether a trace's swatch is drawn hollow (toggled off, `legend.swatch.click: 'toggle'`) */
  hollow?: (trace: number) => boolean
}

const IDLE: LegendItemState = { hovered: false, pinned: false, active: false, dimmed: false }

/** A hollow swatch's outline, px */
const HOLLOW_STROKE = 1.5

/** A marker: a `<circle>`, or the symbol's path (`symbolPath`) at the point. */
export function MarkerShape({ symbol, x, y, r, fill, opacity, stroke, strokeWidth, className }: {
  symbol: MarkerSymbol
  x: number
  y: number
  r: number
  fill: string
  opacity: number
  stroke: string
  strokeWidth: number
  className?: string
}) {
  const style = {
    className,
    fill,
    opacity: opacity === 1 ? undefined : opacity,
    stroke: strokeWidth ? stroke : undefined,
    strokeWidth: strokeWidth || undefined,
  }
  const d = symbolPath(symbol, r)
  return d === null ? <circle cx={x} cy={y} r={r} {...style} /> : <path transform={`translate(${x},${y})`} d={d} {...style} />
}

/** A legend item's symbol, drawn as plotly layers it: fill, line, bar, marker, "Aa" (also in the unified hover box).
 *  `hollow` (a trace toggled off): outlines in its colors, a line dotted. */
export function SymbolShapes({ symbol, hollow }: { symbol: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>, hollow?: boolean }) {
  const { fill, line, marker, bar, sample } = symbol
  if (hollow) {
    const w = HOLLOW_STROKE
    return (
      <g className="pltly-legend-hollow">
        {fill && <rect x={fill.x + w / 2} y={fill.y + w / 2} width={max(fill.width - w, 0)} height={max(fill.height - w, 0)} fill="none" stroke={fill.color} strokeWidth={w} />}
        {line && <line x1={line.x1} y1={line.y} x2={line.x2} y2={line.y} stroke={line.color} strokeWidth={max(min(line.width, 2), 1)} strokeDasharray="1 3" strokeLinecap="round" />}
        {bar && <rect x={bar.x + w / 2} y={bar.y + w / 2} width={max(bar.width - w, 0)} height={max(bar.height - w, 0)} fill="none" stroke={bar.fill} strokeWidth={w} />}
        {marker && <MarkerShape symbol={marker.symbol} x={marker.x} y={marker.y} r={max(marker.r - w / 2, 1)} fill="none" opacity={1} stroke={marker.color} strokeWidth={w} />}
        {sample && <TextAt t={sample} className="pltly-text-sample" />}
      </g>
    )
  }
  return (
    <>
      {fill && <rect className="pltly-fill-swatch" x={fill.x} y={fill.y} width={fill.width} height={fill.height} fill={fill.color} />}
      {line && <line x1={line.x1} y1={line.y} x2={line.x2} y2={line.y} stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dasharray || undefined} />}
      {bar && <BarSwatch bar={bar} />}
      {marker && <MarkerShape symbol={marker.symbol} x={marker.x} y={marker.y} r={marker.r} fill={marker.color} opacity={marker.opacity} stroke={marker.lineColor} strokeWidth={marker.lineWidth} />}
      {sample && <TextAt t={sample} className="pltly-text-sample" />}
    </>
  )
}

function LegendItem({ item, font, opts }: { item: LegendItemScene, font: LegendScene['font'], opts?: LegendRenderOpts }) {
  const { text, hit, custom } = item
  const h = opts?.handlers
  const weight = opts?.fontWeight?.(item.trace)
  const pinned = !!opts?.pinned?.(item.trace)
  const all = item.trace === SHOW_ALL_TRACE
  const split = !!opts?.split && !custom && !all
  /** A hit region's events, for its part */
  const on = (target: LegendTarget) => ({
    onMouseOver: h?.onMouseOver && (() => h.onMouseOver!(item.trace, target)),
    onMouseOut: h?.onMouseOut && (() => h.onMouseOut!(item.trace, target)),
    onClick: h?.onClick && (() => h.onClick!(item.trace, target)),
  })
  // the swatch's region runs to just before the text
  const edge = min(max(text.x - 2, hit.x), hit.x + hit.width)
  const hitProps = { fill: 'transparent', pointerEvents: 'all', style: { cursor: 'pointer' } } as const
  return (
    <g
      className={[
        'pltly-legend-item',
        pinned && 'pltly-legend-item--pinned',
        all && 'pltly-legend-all',
      ].filter(Boolean).join(' ')}
      data-trace={item.trace}
      // (legend drag reads names here: a custom item may show none, or another)
      data-name={item.name}
      opacity={item.opacity === 1 ? undefined : item.opacity}
      {...!split && on('label')}
      onDoubleClick={h?.onDoubleClick && !all ? () => h.onDoubleClick!(item.trace) : undefined}
    >
      {pinned && opts?.pinBox && !custom && (
        <rect className="pltly-legend-pin" x={hit.x} y={hit.y} width={hit.width} height={hit.height} rx={3} fill={font.color} fillOpacity={0.1} stroke={font.color} strokeOpacity={0.4} pointerEvents="none" />
      )}
      {custom
        ? (
          <g className="pltly-legend-custom" transform={`translate(${custom.x},${custom.y})`}>
            {opts?.renderItem?.(custom.entry, opts.itemState?.(item.trace) ?? IDLE)}
          </g>
        )
        : (
          <>
            <g className="pltly-legend-symbol" opacity={item.symbolOpacity === 1 ? undefined : item.symbolOpacity}>
              <SymbolShapes symbol={item} hollow={opts?.hollow?.(item.trace)} />
            </g>
            <text x={text.x} y={text.y} textAnchor="start" fontSize={font.size} fill={font.color} fontFamily={font.family} fontWeight={weight} style={{ whiteSpace: 'pre' }}>
              <TextLines lines={text.lines} x={text.x} y={text.y} />
            </text>
          </>
        )}
      {split
        ? (
          <>
            <rect className="pltly-legend-hit pltly-legend-swatch-hit" x={hit.x} y={hit.y} width={edge - hit.x} height={hit.height} {...hitProps} {...on('swatch')} />
            <rect className="pltly-legend-hit pltly-legend-label-hit" x={edge} y={hit.y} width={hit.x + hit.width - edge} height={hit.height} {...hitProps} {...on('label')} />
          </>
        )
        : <rect className="pltly-legend-hit" x={hit.x} y={hit.y} width={hit.width} height={hit.height} {...hitProps} />}
    </g>
  )
}

/**
 * Wheel, touch drag, and scrollbar drag. Past either end, wheel and touch go on to scroll the page.
 * (Unlike plotly, the items follow the wheel and finger 1:1; plotly scales by the scrollbar's travel.)
 */
function useLegendScroll(maxTop: number, barMax: number, startAtEnd: boolean) {
  const ref = useRef<SVGGElement>(null)
  // `null` until scrolled by hand: at the start, or the end (`scrollstart: 'end'`), as the legend changes
  const [scrolled, setScrolled] = useState<number | null>(null)
  const top = scrolled === null ? (startAtEnd ? maxTop : 0) : min(scrolled, maxTop)
  const topRef = useRef(top)
  topRef.current = top
  useEffect(() => {
    const el = ref.current
    if (!el || !maxTop) return
    /** Whether there was anywhere to scroll. */
    const scrollTo = (to: number) => {
      const next = max(0, min(to, maxTop))
      if (next === topRef.current) return false
      topRef.current = next
      setScrolled(next)
      return true
    }
    const onWheel = (e: WheelEvent) => {
      if (scrollTo(topRef.current + e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1))) e.preventDefault()
    }
    let touchY: number | null = null
    let scrolling = false
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches.length === 1 ? e.touches[0].clientY : null
      scrolling = false
    }
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null) return
      const { clientY } = e.touches[0]
      scrolling = scrollTo(topRef.current + touchY - clientY) || scrolling
      touchY = clientY
      // (once it's ours, the browser can't take the gesture over mid-way)
      if (scrolling) e.preventDefault()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
    }
  }, [maxTop])

  const drag = useRef<{ y: number, top: number } | null>(null)
  const bar = {
    onPointerDown: (e: PointerEvent<SVGRectElement>) => {
      if (e.pointerType === 'touch') return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { y: e.clientY, top: topRef.current }
    },
    onPointerMove: (e: PointerEvent<SVGRectElement>) => {
      if (drag.current) setScrolled(max(0, min(drag.current.top + (e.clientY - drag.current.y) * maxTop / barMax, maxTop)))
    },
    onPointerUp: () => { drag.current = null },
    onPointerCancel: () => { drag.current = null },
  }
  return { ref, top, bar }
}

export function LegendLayer({ legend, opts }: { legend: LegendScene, opts?: LegendRenderOpts }) {
  const { bg, scroll } = legend
  const clipId = `pltly-legend-${useId().replace(/:/g, '')}`
  const { ref, top, bar } = useLegendScroll(scroll?.max ?? 0, scroll?.barMax ?? 0, scroll?.startAtEnd ?? false)
  const items = legend.items.map(item => <LegendItem key={item.trace} item={item} font={legend.font} opts={opts} />)
  return (
    <g ref={ref} className="pltly-legend">
      <rect
        className="pltly-legend-bg"
        x={bg.x}
        y={bg.y}
        width={bg.width}
        height={bg.height}
        fill={bg.fill}
        stroke={bg.strokeWidth ? bg.stroke : undefined}
        strokeWidth={bg.strokeWidth || undefined}
        shapeRendering="crispEdges"
        pointerEvents={scroll ? 'all' : undefined}
      />
      {scroll
        ? (
          <>
            <defs><clipPath id={clipId}><rect x={scroll.clip.x} y={scroll.clip.y} width={scroll.clip.width} height={scroll.clip.height} /></clipPath></defs>
            <g clipPath={`url(#${clipId})`}>
              <g className="pltly-legend-items" transform={`translate(0,${-top})`}>{items}</g>
            </g>
            <rect
              className="pltly-legend-scrollbar"
              x={scroll.bar.x}
              y={scroll.bar.y + top * scroll.barMax / scroll.max}
              width={scroll.bar.width}
              height={scroll.bar.height}
              rx={3}
              fill={SCROLLBAR_COLOR}
              data-pltly-keep-pin=""
              {...bar}
            />
          </>
        )
        : items}
    </g>
  )
}
