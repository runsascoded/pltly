/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 * With a controlled x range (`x`), x isn't kept: the drag asks for its range (`x.onChange`) and the axis shows
 * `x.range`. A double-click asks for its home (`x.home`: the layout's own `xaxis.range`), as it goes back to an
 * uncontrolled axis's, or (`null`) autorange.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { keptRanges, MIN_PINCH, panKeys, panRange, pinchFrom, pinchRange, pinchZoom, relayoutUpdate, wheelZoom, withinBounds, xLabelBand, zoomAbout, zoomBox, zoomRanges, type AxisBounds, type DoubleClick, type TouchClaim, type TouchMode, type ZoomBox } from './pan'
import { AXIS_KEYS, dragAxes, dragMode, zoomAxes } from './movable'
import { movedBeyondTap, type Point } from '../interaction/tap'
import { dragLinks, fixedAxes, linkedZoom, type DragLinks } from './constraints'
import { letterOf, type AxisId, type AxisInput, type AxisLayout, type Layout, type XAxisId } from './schema'
import { isValidRange, layoutRange, subplotAt, type Scene, type Subplot } from './scene'
import { layoutEnds, sameXRange, xRangeOf, type XRange, type XRangeInput } from '../core/x-range'

const { abs, hypot } = Math

/** Per axis: the range to show, as `layout` input (`layoutRange`: date axes' as date strings), or `'auto'` to
 *  autorange (after a double-click on an axis the layout gives a range). */
type Ranges = Partial<Record<AxisId, [AxisInput, AxisInput] | 'auto'>>
export type RelayoutUpdate = Record<string, unknown>
type Keys = Record<AxisId, string>

/** A controlled x range: the range `layout`'s x axis shows (`null`: autorange), what to call with the range a drag
 *  or double-click asks for, when it isn't `range`, and the range a double-click resets to (`homeXRange`: the
 *  layout's own, under `range`; `null`: none, so it autoranges). */
export interface XControl { range: XRangeInput | null, onChange?: (range: XRange | null) => void, home?: XRangeInput | null }

/** plotly pans and zooms from the first px of movement (`dragbox`'s `minDrag: 1`; `zoomBox` has the zoom's
 *  thresholds). */
const MIN_DRAG = 1

/** plotly `cartesian/constants.REDRAWDELAY`: a wheel zoom is done (and `onRelayout` told) this long (ms) after its
 *  last wheel event. */
const REDRAW_DELAY = 50

/** Two taps this close in time (ms), each within the tap threshold of the other, are a double tap. */
const DOUBLE_TAP_MS = 300

type AxisRanges = Partial<Record<AxisId, [number, number]>>

/** `usePan`'s options. */
export interface PanOptions {
  onRelayout?: (update: RelayoutUpdate) => void
  /** plotly's `config.doubleClick` (default `'reset+autosize'`). */
  doubleClick?: DoubleClick
  /** What touch does on the plot area (default `'scroll'`); see `TouchMode`. */
  touch?: TouchMode
  /** plotly's `config.scrollZoom`: the wheel zooms the hovered panel's axes without `fixedrange`, about the pointer,
   *  whatever the `dragmode`. */
  scrollZoom?: boolean
  /** A controlled x range. */
  x?: XControl
  /** `touch: 'pan'`: which gesture a finger is, shared with the long press's scrub (`HoverLayer`) */
  claim?: { current: TouchClaim | null }
  /** Where a mouse's drag isn't a pan or a zoom (px on the figure): a heatmap's columns, picked from a panel under it */
  skip?: (x: number, y: number) => boolean
}

/** A zoom drag under way: its box, and where it began (px in `area`, the plot area it's in: stacked panels each have
 *  their own). */
export interface ZoomDrag { box: ZoomBox, start: [number, number], area: { x: number, y: number, width: number, height: number } }

/** The scene's axes' ranges, and their types. */
const rangesOf = (scene: Scene): AxisRanges => ({
  x: scene.xaxis.range,
  ...scene.xaxis2 && { x2: scene.xaxis2.range },
  y: scene.yaxis.range,
  ...scene.yaxis2 && { y2: scene.yaxis2.range },
})
/** The scene's axes' `minallowed` / `maxallowed` (those that have any) */
const boundsOf = (scene: Scene): Partial<Record<AxisId, AxisBounds>> => Object.fromEntries(
  ([['x', scene.xaxis], ['x2', scene.xaxis2], ['y', scene.yaxis], ['y2', scene.yaxis2]] as const).flatMap(([id, ax]) => ax?.bounds ? [[id, ax.bounds]] : []))
/** Each of `ranges` within its axis's bounds */
const bounded = (ranges: AxisRanges, bounds: Partial<Record<AxisId, AxisBounds>>): AxisRanges =>
  Object.fromEntries(Object.entries(ranges).map(([id, r]) => [id, withinBounds(r, bounds[id as AxisId])]))
const typesOf = (scene: Scene) => ({ x: scene.xaxis.type, x2: scene.xaxis2?.type ?? 'linear', y: scene.yaxis.type, y2: scene.yaxis2?.type ?? 'linear' } as const)
type Types = ReturnType<typeof typesOf>
const asLayout = (r: AxisRanges, types: Types): Ranges =>
  Object.fromEntries(Object.entries(r).map(([id, range]) => [id, layoutRange({ range, type: types[id as AxisId] })]))

function withRanges(layout: Layout, ranges: Ranges): Layout {
  const out = { ...layout }
  // (each axis keeps its own attributes, so its own type)
  const axes: Partial<Record<typeof AXIS_KEYS[AxisId], AxisLayout>> = out
  for (const [id, range] of Object.entries(ranges) as [AxisId, [AxisInput, AxisInput] | 'auto'][]) {
    const k = AXIS_KEYS[id]
    axes[k] = range === 'auto' ? { ...layout[k], range: undefined, autorange: true } : { ...layout[k], range, autorange: false }
  }
  return out
}

/** The layout to draw (`layout`, with any pan's, zoom's, wheel zoom's or pinch's ranges), whether a drag (or wheel
 *  zoom, or pinch) is under way, and a zoom drag's box. `sceneRef` holds the last scene drawn: drags start from its
 *  ranges and plot area. Touch follows `touch`: one finger pans or zooms only with `'drag'`; with `'scrub'`, two
 *  fingers pan and pinch x, and a double tap is a double-click; with `'pan'`, one finger dragged sideways pans x (unless a
 *  long press has made it a scrub: `claim`), two zoom it, and a double tap is a double-click. */
export function usePan(
  ref: RefObject<HTMLDivElement | null>,
  layout: Layout,
  sceneRef: RefObject<Scene | null>,
  { onRelayout, doubleClick = 'reset+autosize', touch = 'scroll', scrollZoom = false, x, claim, skip }: PanOptions = {},
): { layout: Layout, dragging: boolean, zoom: ZoomDrag | null } {
  const axes = dragAxes(layout).join()
  const wheelAxes = scrollZoom ? zoomAxes(layout).join() : ''
  // (two fingers move x, whatever the `dragmode`)
  const pinchXs = touch === 'scrub' || touch === 'pan' ? zoomAxes(layout).filter(id => letterOf(id) === 'x').join() : ''
  // a double-click resets what a drag, the wheel or a pinch can move
  const resetAxes = [...new Set([...dragAxes(layout), ...scrollZoom ? zoomAxes(layout) : [], ...pinchXs ? pinchXs.split(',') as AxisId[] : []])].join()
  const mode = dragMode(layout)
  const keys = panKeys(layout)
  const keysStr = JSON.stringify(keys)
  const [kept, setKept] = useState<{ keys: Keys, ranges: Ranges } | null>(null)
  const [dragged, setDragged] = useState<Ranges | null>(null)
  const [zoom, setZoom] = useState<ZoomDrag | null>(null)
  const controlled = !!x
  const stillKept = useMemo((): Ranges | null => {
    const k = keptRanges(kept, keys)
    if (!controlled || !k?.x) return k
    // (a controlled x shows `x.range`)
    const { x: _, ...rest } = k
    return Object.keys(rest).length ? rest : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kept, keysStr, controlled])
  const ranges = dragged ?? stillKept
  const view = useMemo(() => ranges ? withRanges(layout, ranges) : layout, [layout, ranges])
  const live = useRef({ keys, stillKept, layout, onRelayout, x, skip })
  live.current = { keys, stillKept, layout, onRelayout, x, skip }
  // plotly `_rangeInitial`: the ranges the layout alone draws (after its `scaleanchor`s), which a reset goes back to
  const initial = useRef<Ranges | null>(null)
  useEffect(() => {
    const scene = sceneRef.current
    if (!ranges && scene) initial.current = asLayout(rangesOf(scene), typesOf(scene))
  })

  useEffect(() => {
    const el = ref.current
    if (!el || !resetAxes) return
    const ids = axes ? axes.split(',') as AxisId[] : []
    const wheelIds = wheelAxes ? wheelAxes.split(',') as AxisId[] : []
    const resetIds = resetAxes.split(',') as AxisId[]
    const pinchable = (id: XAxisId) => pinchXs.split(',').includes(id)
    /** Asks for a controlled x range (`null`: autorange), unless it's the one shown. */
    const askX = (range: XRange | null | undefined) => {
      const { x } = live.current
      if (x && range !== undefined && !sameXRange(x.range, range)) x.onChange?.(range)
    }
    /** The scene, the plot area (panel) `e` is over (not the legend or an annotation), the axes a drag there
     *  moves (plotly: each subplot's drag cover), and those it carries along (`scaleanchor`s). */
    const inPlot = (e: MouseEvent, axisIds = ids): { scene: Scene, panel: Subplot, pids: AxisId[], x: boolean, y: boolean, links: DragLinks } | null => {
      const scene = sceneRef.current
      const svg = el.querySelector('svg')
      const t = e.target as Element | null
      if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation')) return null
      const r = svg.getBoundingClientRect()
      const panel = subplotAt(scene, e.clientX - r.left, e.clientY - r.top)
      if (live.current.skip?.(e.clientX - r.left, e.clientY - r.top)) return null
      const fixed = fixedAxes(scene.constraints, live.current.layout)
      const pids = panel ? axisIds.filter(id => !fixed.has(id) && (id === panel.xaxis || (panel.yaxes as AxisId[]).includes(id))) : []
      if (!panel || !pids.length) return null
      const links = dragLinks(scene.constraints, pids.filter(id => letterOf(id) === 'x'), pids.filter(id => letterOf(id) === 'y'))
      return { scene, panel, pids, x: pids.includes(panel.xaxis), y: pids.some(id => letterOf(id) === 'y'), links }
    }
    const onHover = (e: MouseEvent) => {
      const hit = inPlot(e)
      el.style.cursor = !hit ? '' : mode === 'zoom' ? 'crosshair' : hit.x && hit.y ? 'move' : hit.x ? 'ew-resize' : 'ns-resize'
    }
    const onLeave = () => { el.style.cursor = '' }
    // no text selection (not on `pointerdown`: that would suppress the `mousedown` / `click` hover listens to)
    const onMouseDown = (e: MouseEvent) => { if (e.button === 0 && inPlot(e)) e.preventDefault() }
    /** Keeps `ranges` (over what's kept already: a zoom along x keeps an earlier zoom's y), and tells the app. A
     *  controlled x isn't kept: the app gets the range it asks for. */
    const keep = (ranges: AxisRanges, types: Types) => {
      if (!Object.keys(ranges).length) return
      const { keys, stillKept, onRelayout, x } = live.current
      const { x: xr, ...rest } = ranges
      setKept({ keys, ranges: { ...stillKept, ...asLayout(x ? rest : ranges, types) } })
      const update = relayoutUpdate(ranges, types)
      onRelayout?.(update)
      if (xr) askX(xRangeOf(update))
    }
    const onPointerDown = (down: PointerEvent) => {
      const hit = ids.length && down.button === 0 && (touch === 'drag' || down.pointerType !== 'touch') ? inPlot(down) : null
      if (!hit) return
      const { scene, panel, pids, x, y, links } = hit
      const base = rangesOf(scene)
      const bounds = boundsOf(scene)
      // (each move's range from where the drag began, within the bounds: a pan stops at an edge)
      const at = (e: PointerEvent) => {
        const out: AxisRanges = {}
        for (const id of pids) {
          const b = base[id]
          if (b) out[id] = withinBounds(letterOf(id) === 'x' ? panRange(b, id, e.clientX - down.clientX, panel.width) : panRange(b, id, e.clientY - down.clientY, panel.height), bounds[id])
        }
        return out
      }
      const types = typesOf(scene)
      const listen = (onMove: (e: PointerEvent) => void, onEnd: (e: PointerEvent) => void) => {
        const end = (e: PointerEvent) => {
          document.removeEventListener('pointermove', onMove)
          document.removeEventListener('pointerup', end)
          document.removeEventListener('pointercancel', end)
          onEnd(e)
        }
        document.addEventListener('pointermove', onMove)
        document.addEventListener('pointerup', end)
        document.addEventListener('pointercancel', end)
      }
      if (mode === 'zoom') {
        const r = el.querySelector('svg')!.getBoundingClientRect()
        const area = { x: panel.x, y: panel.y, width: panel.width, height: panel.height }
        const local = (e: PointerEvent): [number, number] => [e.clientX - r.left - area.x, e.clientY - r.top - area.y]
        const start = local(down)
        const size = [area.width, area.height] as const
        let box: ZoomBox | null = null
        listen(e => {
          if (!box && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG) return
          box = zoomBox(start, local(e), size, x, y, links.constrained)
          setZoom({ box, start, area })
        }, e => {
          if (!box) return
          setZoom(null)
          if (e.type === 'pointerup') keep(bounded(zoomRanges(zoomBox(start, local(e), size, x, y, links.constrained), base, pids, size, links), bounds), types)
        })
        return
      }
      let moved = false
      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG) return
        moved = true
        setDragged(asLayout(at(e), types))
      }
      // (plotly's update names the axes constrained with the panel's too, as they are)
      const linked = Object.fromEntries([...links.x, ...links.y].flatMap(id => base[id] ? [[id, base[id]]] : []))
      const onEnd = (e: PointerEvent) => {
        if (!moved) return
        setDragged(null)
        if (e.type === 'pointerup') keep({ ...linked, ...at(e) }, types)
      }
      listen(onMove, onEnd)
    }
    // plotly `dragbox#zoomWheel`: each wheel event zooms the hovered panel's axes about the pointer, previewed; the zoom
    // is kept (and the app told) `REDRAW_DELAY` ms after the last one
    let wheel: { ranges: AxisRanges, timer: ReturnType<typeof setTimeout> } | null = null
    const onWheel = (e: WheelEvent) => {
      const hit = inPlot(e, wheelIds)
      if (!hit) return
      e.preventDefault()
      const { scene, panel, pids, links } = hit
      const r = el.querySelector('svg')!.getBoundingClientRect()
      const fx = (e.clientX - r.left - panel.x) / panel.width
      const fy = (panel.y + panel.height - (e.clientY - r.top)) / panel.height
      const zoom = wheelZoom(e.deltaY)
      // (zooms during one wheel gesture build on each other, before the scene redraws)
      const base = rangesOf(scene)
      const bounds = boundsOf(scene)
      const ranges: AxisRanges = { ...wheel?.ranges }
      for (const id of pids) {
        const b = ranges[id] ?? base[id]
        if (b) ranges[id] = withinBounds(zoomAbout(b, letterOf(id) === 'x' ? fx : fy, zoom), bounds[id])
      }
      // the axes constrained with the panel's zoom by as much, about their centers (plotly `updateSubplots`'
      // `scaleAndGetShift`)
      const along = (letter: 'x' | 'y') => pids.some(id => letterOf(id) === letter) ? links[letter] : []
      for (const id of [...along('x'), ...along('y')]) {
        const b = ranges[id] ?? base[id]
        if (b) ranges[id] = withinBounds(zoomAbout(b, 0.5, zoom), bounds[id])
      }
      const types = typesOf(scene)
      if (wheel) clearTimeout(wheel.timer)
      setDragged(asLayout(ranges, types))
      wheel = {
        ranges,
        timer: setTimeout(() => {
          wheel = null
          setDragged(null)
          keep(ranges, types)
        }, REDRAW_DELAY),
      }
    }
    // plotly's `doubleClick` (default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges; else autorange)
    const resetAt = (e: MouseEvent) => {
      const hit = inPlot(e, resetIds)
      if (!hit) return
      const { links } = hit
      const { keys, stillKept, layout, onRelayout, x } = live.current
      // plotly relayouts with nothing (`plotly_relayout` gets `{}`)
      if (!doubleClick) return onRelayout?.({})
      const initialOf = (id: AxisId) => {
        const r = initial.current?.[id]
        return r && r !== 'auto' ? r : undefined
      }
      // (the panel's axes: plotly's `axList`.) A controlled x goes back to its home, so it's moved unless it's there,
      // or, with none, autoranges (on the plotly backend, pltly sets plotly's initial range to it, or clears it,
      // which plotly reads the same way). Kept as it began (an axis constrained with a panned one) isn't moved.
      const home = x?.home ?? null
      const moved = (id: AxisId) => {
        if (id === 'x' && x) return home ? !sameXRange(x.range, xRangeOf({ 'xaxis.range': home })!) : x.range !== null
        const k = stillKept?.[id]
        const i = initialOf(id)
        return k !== undefined && k !== 'auto' && !(i && k[0] === i[0] && k[1] === i[1])
      }
      const panned = hit.pids.some(moved)
      const reset = doubleClick === 'reset' || (doubleClick === 'reset+autosize' && panned)
      // (a reset resets the axes constrained with the panel's too)
      const pids = reset ? [...hit.pids, ...links.x, ...links.y] : hit.pids
      const update: RelayoutUpdate = {}
      const autoranged: Ranges = {}
      const constrained = new Set(hit.scene.constraints.flatMap(g => Object.keys(g) as AxisId[]))
      for (const id of pids) {
        const k = AXIS_KEYS[id]
        const own = id === 'x' && x
        const range = own ? home ? layoutEnds(home) : undefined : isValidRange(layout[k]?.range) ? layout[k]!.range : undefined
        // (a `scaleanchor` may have moved the layout's range: plotly resets to the range drawn)
        const back = range && !own && constrained.has(id) ? initialOf(id) ?? range : range
        if (reset && back) update[`${k}.range`] = [back[0], back[1]]
        else {
          update[`${k}.autorange`] = true
          if (range) autoranged[id] = 'auto'
        }
      }
      // other panels' axes keep their pans and zooms
      const others: Ranges = Object.fromEntries(Object.entries(stillKept ?? {}).filter(([id]) => !pids.includes(id as AxisId)))
      const next = reset ? others : { ...others, ...autoranged }
      setKept(Object.keys(next).length ? { keys, ranges: next } : null)
      onRelayout?.(update)
      if (pids.includes('x')) askX(xRangeOf(update))
    }
    let ignoreDblclickUntil = 0
    const onDoubleClick = (e: MouseEvent) => {
      // (after a double tap pltly saw itself: the browser's `dblclick` for it, if any)
      if (performance.now() >= ignoreDblclickUntil) resetAt(e)
    }

    // `touch: 'scrub'`: two fingers pan and pinch x (`pinchRange`), previewed, kept when either lifts; a finger left
    // down does nothing more. They only pan until their distance apart changes by `PINCH_DEADZONE` (`pinchFrom`).
    // Two taps on the plot area are a double-click.
    const touches = new Map<number, { start: Point, x: number, y: number }>()
    /** A touch gesture on x: the ranges and panel it began with, and x's range now */
    type XDrag = { base: AxisRanges, panel: Subplot, ys: AxisId[], links: DragLinks, types: Types, bounds?: AxisBounds, range?: [number, number] }
    /** `d0`: the fingers' distance apart when they landed; `from`: the spacing along x the zoom counts from, once they
     *  pinch (`pinchFrom`; `touch: 'pan'`'s, where they began); `frame`: a move's, to come (once a frame: both fingers
     *  have moved by then, so the spacing between one's move and the other's doesn't count) */
    let pinch: XDrag & { ids: [number, number], start: [number, number], left: number, d0: number, from: number | null, frame?: number } | null = null
    // `touch: 'pan'` (and either's on an x axis's tick labels): one finger dragged sideways pans x, from where it began;
    // mostly vertical, it's the browser's (a scroll, then `pointercancel`), and after a long press, the hover's (`claim`)
    let one: XDrag & { id: number, start: Point } | null = null
    const zoomOnly = touch === 'pan'
    /** A pinch's (or pan's) ranges: its panel's x axis's, and as a zoom box would, those constrained with it, zoomed by
     *  as much about their centers (on a constrained panel, its y axes too, as plotly's wheel zooms them). */
    const pinched = (p: XDrag, range: [number, number]): AxisRanges => {
      const [b0, b1] = p.base[p.panel.xaxis]!
      const [f0, f1] = [(range[0] - b0) / (b1 - b0), (range[1] - b0) / (b1 - b0)]
      const along = [...p.links.x, ...p.links.constrained ? p.ys : []]
      return {
        ...Object.fromEntries(along.flatMap(id => p.base[id] ? [[id, linkedZoom(p.base[id]!, f0, f1)]] : [])),
        [p.panel.xaxis]: range,
      }
    }
    let multi = false
    let lastTap: { t: number, p: Point } | null = null
    const endTouch = (e: PointerEvent) => {
      const t = touches.get(e.pointerId)
      if (!t) return
      // (a move yet to be drawn, first)
      if (pinch?.frame !== undefined && pinch.ids.includes(e.pointerId)) {
        cancelAnimationFrame(pinch.frame)
        pinchMove()
      }
      touches.delete(e.pointerId)
      if (one?.id === e.pointerId) {
        const o = one
        one = null
        if (o.range) {
          setDragged(null)
          if (e.type === 'pointerup') keep(pinched(o, o.range), o.types)
        }
      }
      if (pinch?.ids.includes(e.pointerId)) {
        const p = pinch
        pinch = null
        setDragged(null)
        if (p.range && e.type === 'pointerup') keep(pinched(p, p.range), p.types)
      }
      if (!touches.size) {
        const tap = !multi && e.type === 'pointerup' && !movedBeyondTap(t.start, { x: e.clientX, y: e.clientY })
        multi = false
        if (!tap) return void (lastTap = null)
        const now = performance.now()
        if (lastTap && now - lastTap.t < DOUBLE_TAP_MS && !movedBeyondTap(lastTap.p, t.start)) {
          lastTap = null
          ignoreDblclickUntil = now + 500
          resetAt(e)
        } else lastTap = { t: now, p: t.start }
      }
    }
    const onTouchMove = (e: PointerEvent) => {
      const t = touches.get(e.pointerId)
      if (!t) return
      t.x = e.clientX
      t.y = e.clientY
      if (one?.id === e.pointerId) {
        const c = claim?.current?.id === one.id ? claim.current : null
        if (c?.by === 'scrub') return
        const dx = e.clientX - one.start.x
        if (!one.range) {
          // (from past a tap's reach, and mostly sideways)
          if (!movedBeyondTap(one.start, { x: e.clientX, y: e.clientY }) || abs(dx) <= abs(e.clientY - one.start.y)) return
          if (c) c.by = 'pan'
        }
        one.range = withinBounds(panRange(one.base[one.panel.xaxis]!, 'x', dx, one.panel.width), one.bounds)
        setDragged(asLayout(pinched(one, one.range), one.types))
        return
      }
      if (!pinch || !pinch.ids.includes(e.pointerId)) return
      pinch.frame ??= requestAnimationFrame(pinchMove)
    }
    const pinchMove = () => {
      const p = pinch
      if (!p) return
      p.frame = undefined
      const [f, g] = p.ids.map(id => touches.get(id)!)
      const [a, b] = [f.x - p.left, g.x - p.left]
      // (`'scrub'`: past the dead zone, a pinch)
      if (!zoomOnly && p.from === null) p.from = pinchFrom(p.d0, hypot(g.x - f.x, g.y - f.y), abs(b - a))
      // (fingers closer than `MIN_PINCH` along x, stacked, only pan; once they spread that far, it's a pinch from
      // there: the panned range, the fingers as they are)
      if (p.from !== null && p.from < MIN_PINCH && abs(b - a) >= MIN_PINCH) {
        if (!zoomOnly) {
          const panned = withinBounds(pinchRange(p.base[p.panel.xaxis]!, p.start, [a, b], p.panel.width, null), p.bounds)
          p.base = { ...p.base, ...pinched(p, panned) }
        }
        p.start = [a, b]
        p.from = abs(b - a)
      }
      // (within x's bounds: at an edge, the pinch zooms about it. `'pan'`'s fingers zoom only, about where they began)
      p.range = withinBounds(zoomOnly ? pinchZoom(p.base[p.panel.xaxis]!, p.start, [a, b], p.panel.width) : pinchRange(p.base[p.panel.xaxis]!, p.start, [a, b], p.panel.width, p.from), p.bounds)
      setDragged(asLayout(pinched(p, p.range), p.types))
    }
    /** A finger on an x axis's tick labels (`xLabelBand`), one that pans: it pans x, sideways, as `'pan'`'s does on the
     *  plot area */
    const onLabels = (e: PointerEvent) => {
      const scene = sceneRef.current
      const svg = el.querySelector('svg')
      const t = e.target as Element | null
      if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation, .pltly-colorbar')) return null
      const r = svg.getBoundingClientRect()
      const [x, y] = [e.clientX - r.left, e.clientY - r.top]
      const fixed = fixedAxes(scene.constraints, live.current.layout)
      for (const id of pinchXs ? pinchXs.split(',') as XAxisId[] : []) {
        const b = xLabelBand(scene, id)
        const panel = scene.subplots.find(p => p.xaxis === id)
        if (!b || !panel || fixed.has(id) || x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) continue
        return { scene, panel, pids: [id] as AxisId[], links: dragLinks(scene.constraints, [id], []) }
      }
      return null
    }
    const onTouchDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      const plot = inPlot(e, resetIds)
      const hit = plot ?? onLabels(e)
      if (!hit) return
      const start = { x: e.clientX, y: e.clientY }
      touches.set(e.pointerId, { start, x: e.clientX, y: e.clientY })
      const { scene, panel, pids, links } = hit
      const movesX = pinchable(panel.xaxis) && pids.includes(panel.xaxis)
      const drag = (): XDrag => ({ base: rangesOf(scene), panel, ys: pids.filter(id => letterOf(id) === 'y'), links, types: typesOf(scene), bounds: boundsOf(scene)[panel.xaxis] })
      if (touches.size === 1) {
        if (claim && claim.current?.id !== e.pointerId) claim.current = { id: e.pointerId, by: null }
        one = (zoomOnly || !plot) && movesX ? { ...drag(), id: e.pointerId, start } : null
        return
      }
      multi = true
      lastTap = null
      // (a pan under way: the pinch goes on from it)
      const from = one?.range && one
      one = null
      if (pinch || touches.size !== 2 || !movesX) return
      const ids = [...touches.keys()] as [number, number]
      const left = el.querySelector('svg')!.getBoundingClientRect().left + panel.x
      const d = drag()
      const [f, g] = ids.map(id => touches.get(id)!)
      const xs: [number, number] = [f.x - left, g.x - left]
      pinch = {
        ...d, ...from && { base: { ...d.base, ...pinched(from, from.range!) }, range: from.range }, ids, start: xs, left,
        d0: hypot(g.x - f.x, g.y - f.y), from: zoomOnly ? abs(xs[1] - xs[0]) : null,
      }
    }
    // `'drag'`: touch drags pan / zoom instead of scrolling the page (as plotly's do). `'scrub'`: the browser keeps
    // vertical swipes (the page scrolls), and leaves pltly horizontal ones and two fingers
    const touchAction = el.style.touchAction
    if (touch === 'drag') el.style.touchAction = 'none'
    else if (touch === 'scrub' || touch === 'pan') el.style.touchAction = 'pan-y'
    if (ids.length) {
      el.addEventListener('mousemove', onHover)
      el.addEventListener('mouseleave', onLeave)
      el.addEventListener('mousedown', onMouseDown)
      el.addEventListener('pointerdown', onPointerDown)
    }
    el.addEventListener('dblclick', onDoubleClick)
    if (wheelIds.length) el.addEventListener('wheel', onWheel, { passive: false })
    if (touch === 'scrub' || touch === 'pan') {
      el.addEventListener('pointerdown', onTouchDown)
      document.addEventListener('pointermove', onTouchMove)
      document.addEventListener('pointerup', endTouch)
      document.addEventListener('pointercancel', endTouch)
    }
    return () => {
      el.style.touchAction = touchAction
      el.style.cursor = ''
      el.removeEventListener('mousemove', onHover)
      el.removeEventListener('mouseleave', onLeave)
      el.removeEventListener('mousedown', onMouseDown)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('dblclick', onDoubleClick)
      el.removeEventListener('wheel', onWheel)
      if (wheel) clearTimeout(wheel.timer)
      el.removeEventListener('pointerdown', onTouchDown)
      document.removeEventListener('pointermove', onTouchMove)
      document.removeEventListener('pointerup', endTouch)
      document.removeEventListener('pointercancel', endTouch)
      if (pinch?.frame !== undefined) cancelAnimationFrame(pinch.frame)
    }
  }, [ref, sceneRef, axes, wheelAxes, pinchXs, resetAxes, mode, doubleClick, touch, claim])

  return { layout: view, dragging: dragged !== null || zoom !== null, zoom }
}
