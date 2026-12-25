/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 * With a controlled x range (`x`), x isn't kept: the drag asks for its range (`x.onChange`) and the axis shows
 * `x.range`, which has no range of its own to reset to (a double-click asks for `null`).
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AXIS_KEYS, dragAxes, dragMode, keptRanges, panKeys, panRange, relayoutUpdate, zoomBox, zoomRanges, type DoubleClick, type ZoomBox } from './pan'
import type { AxisId, AxisInput, AxisLayout, Layout } from './schema'
import { isValidRange, layoutRange, subplotAt, type Scene, type Subplot } from './scene'
import { sameXRange, xRangeOf, type XRange, type XRangeInput } from '../core/x-range'

/** Per axis: the range to show, as `layout` input (`layoutRange`: date axes' as date strings), or `'auto'` to
 *  autorange (after a double-click on an axis the layout gives a range). */
type Ranges = Partial<Record<AxisId, [AxisInput, AxisInput] | 'auto'>>
export type RelayoutUpdate = Record<string, unknown>
type Keys = Record<AxisId, string>

/** A controlled x range: the range `layout`'s x axis shows (`null`: autorange), and what to call with the range a
 *  drag or double-click asks for, when it isn't `range`. */
export interface XControl { range: XRangeInput | null, onChange?: (range: XRange | null) => void }

/** plotly pans and zooms from the first px of movement (`dragbox`'s `minDrag: 1`; `zoomBox` has the zoom's
 *  thresholds). */
const MIN_DRAG = 1

/** A zoom drag under way: its box, and where it began (px in `area`, the plot area it's in: stacked panels each have
 *  their own). */
export interface ZoomDrag { box: ZoomBox, start: [number, number], area: { x: number, y: number, width: number, height: number } }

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

/** The layout to draw (`layout`, with any pan's or zoom's ranges), whether a drag is under way, and a zoom drag's
 *  box. `sceneRef` holds the last scene drawn: drags start from its ranges and plot area. Touch drags pan or zoom
 *  only with `touchDrag`; otherwise a swipe over the plot scrolls the page. */
export function usePan(
  ref: RefObject<HTMLDivElement | null>,
  layout: Layout,
  sceneRef: RefObject<Scene | null>,
  onRelayout?: (update: RelayoutUpdate) => void,
  doubleClick: DoubleClick = 'reset+autosize',
  touchDrag = false,
  x?: XControl,
): { layout: Layout, dragging: boolean, zoom: ZoomDrag | null } {
  const axes = dragAxes(layout).join()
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
  const live = useRef({ keys, stillKept, layout, onRelayout, x })
  live.current = { keys, stillKept, layout, onRelayout, x }

  useEffect(() => {
    const el = ref.current
    if (!el || !axes) return
    const ids = axes.split(',') as AxisId[]
    /** Asks for a controlled x range (`null`: autorange), unless it's the one shown. */
    const askX = (range: XRange | null | undefined) => {
      const { x } = live.current
      if (x && range !== undefined && !sameXRange(x.range, range)) x.onChange?.(range)
    }
    /** The scene, the plot area (panel) `e` is over (not the legend or an annotation), and the axes a drag there
     *  moves: x and the panel's y axes (plotly: each subplot's drag cover). */
    const inPlot = (e: MouseEvent): { scene: Scene, panel: Subplot, pids: AxisId[], x: boolean, y: boolean } | null => {
      const scene = sceneRef.current
      const svg = el.querySelector('svg')
      const t = e.target as Element | null
      if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation')) return null
      const r = svg.getBoundingClientRect()
      const panel = subplotAt(scene, e.clientX - r.left, e.clientY - r.top)
      const pids = panel ? ids.filter(id => id === 'x' || panel.yaxes.includes(id)) : []
      return panel && pids.length ? { scene, panel, pids, x: pids.includes('x'), y: pids.some(id => id !== 'x') } : null
    }
    const onHover = (e: MouseEvent) => {
      const hit = inPlot(e)
      el.style.cursor = !hit ? '' : mode === 'zoom' ? 'crosshair' : hit.x && hit.y ? 'move' : hit.x ? 'ew-resize' : 'ns-resize'
    }
    const onLeave = () => { el.style.cursor = '' }
    // no text selection (not on `pointerdown`: that would suppress the `mousedown` / `click` hover listens to)
    const onMouseDown = (e: MouseEvent) => { if (e.button === 0 && inPlot(e)) e.preventDefault() }
    const onPointerDown = (down: PointerEvent) => {
      const hit = down.button === 0 && (touchDrag || down.pointerType !== 'touch') ? inPlot(down) : null
      if (!hit) return
      const { scene, panel, pids, x, y } = hit
      const base: Partial<Record<AxisId, [number, number]>> = { x: scene.xaxis.range, y: scene.yaxis.range, ...scene.yaxis2 && { y2: scene.yaxis2.range } }
      const at = (e: PointerEvent) => {
        const out: Partial<Record<AxisId, [number, number]>> = {}
        for (const id of pids) {
          const b = base[id]
          if (b) out[id] = id === 'x' ? panRange(b, id, e.clientX - down.clientX, panel.width) : panRange(b, id, e.clientY - down.clientY, panel.height)
        }
        return out
      }
      const types = { x: scene.xaxis.type, y: scene.yaxis.type, y2: scene.yaxis2?.type ?? 'linear' } as const
      const asLayout = (r: Partial<Record<AxisId, [number, number]>>): Ranges =>
        Object.fromEntries(Object.entries(r).map(([id, range]) => [id, layoutRange({ range, type: types[id as AxisId] })]))
      /** Keeps `ranges` (over what's kept already: a zoom along x keeps an earlier zoom's y), and tells the app. A
       *  controlled x isn't kept: the app gets the range it asks for. */
      const keep = (ranges: Partial<Record<AxisId, [number, number]>>) => {
        if (!Object.keys(ranges).length) return
        const { keys, stillKept, onRelayout, x } = live.current
        const { x: xr, ...rest } = ranges
        setKept({ keys, ranges: { ...stillKept, ...asLayout(x ? rest : ranges) } })
        const update = relayoutUpdate(ranges, types)
        onRelayout?.(update)
        if (xr) askX(xRangeOf(update))
      }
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
          box = zoomBox(start, local(e), size, x, y)
          setZoom({ box, start, area })
        }, e => {
          if (!box) return
          setZoom(null)
          if (e.type === 'pointerup') keep(zoomRanges(zoomBox(start, local(e), size, x, y), base, pids, size))
        })
        return
      }
      let moved = false
      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG) return
        moved = true
        setDragged(asLayout(at(e)))
      }
      const onEnd = (e: PointerEvent) => {
        if (!moved) return
        setDragged(null)
        if (e.type === 'pointerup') keep(at(e))
      }
      listen(onMove, onEnd)
    }
    // plotly's `doubleClick` (default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges; else autorange)
    const onDoubleClick = (e: MouseEvent) => {
      const hit = inPlot(e)
      if (!hit) return
      const { pids } = hit
      const { keys, stillKept, layout, onRelayout, x } = live.current
      // plotly relayouts with nothing (`plotly_relayout` gets `{}`)
      if (!doubleClick) return onRelayout?.({})
      // (the panel's axes: plotly's `axList`.) A controlled x has no range to go back to, so it's moved unless it
      // autoranges (on the plotly backend, pltly clears its initial range, which plotly reads the same way).
      const moved = (id: AxisId) => id === 'x' && x ? x.range !== null : stillKept?.[id] !== undefined && stillKept[id] !== 'auto'
      const panned = pids.some(moved)
      const reset = doubleClick === 'reset' || (doubleClick === 'reset+autosize' && panned)
      const update: RelayoutUpdate = {}
      const autoranged: Ranges = {}
      for (const id of pids) {
        const k = AXIS_KEYS[id]
        const range = !(id === 'x' && x) && isValidRange(layout[k]?.range) ? layout[k]!.range : undefined
        if (reset && range) update[`${k}.range`] = [range[0], range[1]]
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
      if (pids.includes('x')) askX(null)
    }
    // with `touchDrag`, touch drags pan / zoom instead of scrolling the page (as plotly's do)
    const touchAction = el.style.touchAction
    if (touchDrag) el.style.touchAction = 'none'
    el.addEventListener('mousemove', onHover)
    el.addEventListener('mouseleave', onLeave)
    el.addEventListener('mousedown', onMouseDown)
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('dblclick', onDoubleClick)
    return () => {
      el.style.touchAction = touchAction
      el.style.cursor = ''
      el.removeEventListener('mousemove', onHover)
      el.removeEventListener('mouseleave', onLeave)
      el.removeEventListener('mousedown', onMouseDown)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('dblclick', onDoubleClick)
    }
  }, [ref, sceneRef, axes, mode, doubleClick, touchDrag])

  return { layout: view, dragging: dragged !== null || zoom !== null, zoom }
}
