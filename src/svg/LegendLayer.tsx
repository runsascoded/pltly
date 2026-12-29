/** Renders the legend, and scrolls it when it's taller than `maxheight`. */
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { SHOW_ALL_TRACE, type LegendEntry, type LegendItemScene, type LegendItemSize, type LegendScene } from './legend'
import type { LegendTarget } from '../interaction/legend-targets'
import { useMatchMedia } from '../react/useMatchMedia'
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
  /** What an item's button says (the keyboard's): `pressed` (`aria-pressed`), and `hidden` when that doesn't say so
   *  (its name then ends ", hidden"). Default: pressed when pinned */
  aria?: (trace: number) => { pressed?: boolean, hidden?: boolean }
  /** An item's `aria-description` (its parts' tips) */
  description?: (trace: number) => string | undefined
  /** Whether a click on a part does something (built in): with the pointer over it (a finger: while it's down), its
   *  hit region is tinted, the legend's text color at 0.14, so it shows which part a click would hit. Custom items
   *  show their own. Any hovered region has `pltly-legend-hit--hover`, for an app's own style. */
  clickable?: (trace: number, target: LegendTarget) => boolean
}

const IDLE: LegendItemState = { hovered: false, pinned: false, active: false, dimmed: false }

/** A hovered hit region's tint (the legend's text color), when a click on it does something */
const HOVER_TINT = 0.14

/** A hit region's least height on a touch screen (a coarse pointer), px */
export const TOUCH_HIT = 24

/** Arrow keys (and Home / End): how far they step through the items */
const STEPS: Record<string, number | 'first' | 'last'> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' }

/** An item's keyboard focus: whether it's the legend's one tab stop, and has the focus ring */
interface ItemFocus {
  tabStop: boolean
  ring: boolean
  /** Keyboard focus came, or went */
  onFocus: (trace: number) => void
  onBlur: (trace: number) => void
}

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

function LegendItem({ item, font, opts, focus, minHit }: {
  item: LegendItemScene
  font: LegendScene['font']
  opts?: LegendRenderOpts
  /** Without it, the item isn't focusable (no handlers) */
  focus?: ItemFocus
  /** The hit regions' least height (`TOUCH_HIT` on touch) */
  minHit: number
}) {
  const { text, custom } = item
  const grow = max(0, (minHit - item.hit.height) / 2)
  const hit = { ...item.hit, y: item.hit.y - grow, height: item.hit.height + 2 * grow }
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
  // the swatch's region runs to just before the text (flipped, from just after it)
  const edge = item.flipped?.edge ?? min(max(text.x - 2, hit.x), hit.x + hit.width)
  const [swatchX, swatchW, labelX, labelW] = item.flipped
    ? [edge, hit.x + hit.width - edge, hit.x, edge - hit.x]
    : [hit.x, edge - hit.x, edge, hit.x + hit.width - edge]
  // the part a click would hit, tinted while the pointer's over it (a finger: while it's down; it leaves as it lifts)
  const [hot, setHot] = useState<LegendTarget | null>(null)
  const hitClass = (target: LegendTarget) => `pltly-legend-hit${split ? ` pltly-legend-${target}-hit` : ''}${hot === target ? ' pltly-legend-hit--hover' : ''}`
  const hitProps = (target: LegendTarget) => {
    const lit = hot === target && !custom && !!opts?.clickable?.(item.trace, target)
    return {
      fill: lit ? font.color : 'transparent',
      ...lit && { fillOpacity: HOVER_TINT, rx: 3 },
      pointerEvents: 'all',
      style: { cursor: 'pointer' },
      onPointerEnter: () => setHot(target),
      onPointerLeave: () => setHot(null),
    } as const
  }
  // The keyboard: focus hovers the label (keyboard focus only: a click focuses the item too, and the pointer has
  // hovered its part), Enter / Space click it, Shift+Enter / Space the swatch; arrows, Home and End step; Escape
  // leaves
  const aria = all ? {} : opts?.aria ? opts.aria(item.trace) : { pressed: pinned }
  const keys = focus && {
    role: 'button',
    tabIndex: focus.tabStop ? 0 : -1,
    'aria-pressed': aria.pressed,
    'aria-label': aria.hidden ? `${item.name}, hidden` : item.name,
    'aria-description': all ? undefined : opts?.description?.(item.trace),
    style: { outline: 'none' },
    onFocus: (e: FocusEvent<SVGGElement>) => { if (e.currentTarget.matches(':focus-visible')) focus.onFocus(item.trace) },
    onBlur: () => { if (focus.ring) focus.onBlur(item.trace) },
    onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        h?.onClick?.(item.trace, e.shiftKey ? 'swatch' : 'label')
        return
      }
      if (e.key === 'Escape') { e.currentTarget.blur(); return }
      const step = STEPS[e.key]
      if (step === undefined) return
      e.preventDefault()
      const items = Array.from(e.currentTarget.parentElement!.querySelectorAll<SVGGElement>(':scope > .pltly-legend-item[tabindex]'))
      const n = items.length
      const i = items.indexOf(e.currentTarget)
      items[step === 'first' ? 0 : step === 'last' ? n - 1 : (i + step + n) % n].focus()
    },
  }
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
      {...keys}
    >
      {pinned && opts?.pinBox && !custom && (
        <rect className="pltly-legend-pin" x={item.hit.x} y={item.hit.y} width={item.hit.width} height={item.hit.height} rx={3} fill={font.color} fillOpacity={0.1} stroke={font.color} strokeOpacity={0.4} pointerEvents="none" />
      )}
      {focus?.ring && (
        <rect className="pltly-legend-focus" x={item.hit.x - 1} y={item.hit.y - 1} width={item.hit.width + 2} height={item.hit.height + 2} rx={4} fill="none" stroke={font.color} strokeWidth={1.5} strokeOpacity={0.8} pointerEvents="none" />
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
            <rect className={hitClass('swatch')} x={swatchX} y={hit.y} width={swatchW} height={hit.height} {...hitProps('swatch')} {...on('swatch')} />
            <rect className={hitClass('label')} x={labelX} y={hit.y} width={labelW} height={hit.height} {...hitProps('label')} {...on('label')} />
          </>
        )
        : <rect className={hitClass('label')} x={hit.x} y={hit.y} width={hit.width} height={hit.height} {...hitProps('label')} />}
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

  /** Scrolls an item (`y0`–`y1`, in the items' coordinates) into the clip (`c0`–`c1`): the least it takes, but the first
   *  and last items to either end */
  const reveal = useCallback((y0: number, y1: number, c0: number, c1: number, end?: 'first' | 'last') => {
    const t = topRef.current
    const to = end === 'first' ? 0 : end === 'last' ? maxTop : y0 - t < c0 ? y0 - c0 : y1 - t > c1 ? y1 - c1 : t
    if (to !== t) setScrolled(max(0, min(to, maxTop)))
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
  return { ref, top, bar, reveal }
}

export function LegendLayer({ legend, opts }: { legend: LegendScene, opts?: LegendRenderOpts }) {
  const { bg, scroll } = legend
  const clipId = `pltly-legend-${useId().replace(/:/g, '')}`
  const { ref, top, bar, reveal } = useLegendScroll(scroll?.max ?? 0, scroll?.barMax ?? 0, scroll?.startAtEnd ?? false)
  const h = opts?.handlers
  const interactive = !!(h?.onClick || h?.onMouseOver)
  const minHit = useMatchMedia('(pointer: coarse)') && interactive ? TOUCH_HIT : 0
  // One tab stop: the pinned item's, else the last focused, else the first. `ring`: the item keyboard focus is on
  const [focused, setFocused] = useState<number | null>(null)
  const [ring, setRing] = useState<number | null>(null)
  const traces = legend.items.map(i => i.trace)
  const tabStop = [traces.find(t => opts?.pinned?.(t)), focused].find(t => t !== undefined && t !== null && traces.includes(t)) ?? traces[0]
  const onFocus = (trace: number) => {
    setFocused(trace)
    setRing(trace)
    const k = legend.items.findIndex(i => i.trace === trace)
    const item = legend.items[k]
    const end = k === 0 ? 'first' : k === legend.items.length - 1 ? 'last' : undefined
    if (scroll && item) reveal(item.hit.y, item.hit.y + item.hit.height, scroll.clip.y, scroll.clip.y + scroll.clip.height, end)
    h?.onMouseOver?.(trace, 'label')
  }
  const onBlur = (trace: number) => {
    setRing(r => r === trace ? null : r)
    h?.onMouseOut?.(trace, 'label')
  }
  const items = legend.items.map(item => (
    <LegendItem
      key={item.trace}
      item={item}
      font={legend.font}
      opts={opts}
      minHit={minHit}
      focus={interactive ? { tabStop: item.trace === tabStop, ring: ring === item.trace, onFocus, onBlur } : undefined}
    />
  ))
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
      {legend.items.some(i => i.pole) && (
        // (`placement: 'x'`: each item's line to its x, under the items)
        <g className="pltly-legend-poles" pointerEvents="none">
          {legend.items.map(({ trace, pole, opacity }) => pole && (
            <line key={trace} className="pltly-legend-pole" data-trace={trace} x1={pole.x} x2={pole.x} y1={pole.y1} y2={pole.y2} stroke={pole.color} strokeWidth={1} opacity={opacity === 1 ? undefined : opacity} shapeRendering="crispEdges" />
          ))}
        </g>
      )}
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
