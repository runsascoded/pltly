/**
 * `<SvgPlot>`'s `dragmode: 'pan'`: dragging the plot area pans the axes `panAxes` names, previewing each move, and
 * `onRelayout` gets plotly's update at the end. As with a truthy plotly `uirevision`, the panned ranges stay until
 * `layout.uirevision`, an axis's `uirevision`, or an axis's `range` changes. A double-click is plotly's default
 * `'reset+autosize'`: after a pan, back to the layout's ranges (`'xaxis.range': [a, b]`, or `'xaxis.autorange': true`
 * for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { panAxes, panRange, relayoutUpdate, type DoubleClick } from './pan'
import type { AxisId, AxisInput, Layout } from './schema'
import { layoutRange, type Scene } from './scene'

/** Per axis: the range to show, as `layout` input (`layoutRange`: date axes' as date strings), or `'auto'` to
 *  autorange (after a double-click on an axis the layout gives a range). */
type Ranges = Partial<Record<AxisId, [AxisInput, AxisInput] | 'auto'>>
export type RelayoutUpdate = Record<string, unknown>

const AXIS_KEYS = { x: 'xaxis', y: 'yaxis', y2: 'yaxis2' } as const

/** plotly pans from the first px of movement (`dragbox`'s `minDrag: 1` in pan mode). */
const MIN_DRAG = 1

function withRanges(layout: Layout, ranges: Ranges): Layout {
  const out = { ...layout }
  for (const [id, range] of Object.entries(ranges) as [AxisId, [AxisInput, AxisInput] | 'auto'][]) {
    const k = AXIS_KEYS[id]
    out[k] = range === 'auto' ? { ...layout[k], range: undefined, autorange: true } : { ...layout[k], range, autorange: false }
  }
  return out
}

/** The layout to draw (`layout`, with any pan's ranges), and whether a drag is under way. `sceneRef` holds the
 *  last scene drawn: drags start from its ranges and plot area. */
export function usePan(
  ref: RefObject<HTMLDivElement | null>,
  layout: Layout,
  sceneRef: RefObject<Scene | null>,
  onRelayout?: (update: RelayoutUpdate) => void,
  doubleClick: DoubleClick = 'reset+autosize',
): { layout: Layout, dragging: boolean } {
  const axes = panAxes(layout).join()
  const key = JSON.stringify([layout.uirevision, ...Object.values(AXIS_KEYS).map(k => [layout[k]?.range, layout[k]?.uirevision])])
  const [kept, setKept] = useState<{ key: string, ranges: Ranges } | null>(null)
  const [dragged, setDragged] = useState<Ranges | null>(null)
  const ranges = dragged ?? (kept?.key === key ? kept.ranges : null)
  const view = useMemo(() => ranges ? withRanges(layout, ranges) : layout, [layout, ranges])
  const keptRef = useRef(kept)
  keptRef.current = kept
  const live = useRef({ key, layout, onRelayout })
  live.current = { key, layout, onRelayout }

  useEffect(() => {
    const el = ref.current
    if (!el || !axes) return
    const ids = axes.split(',') as AxisId[]
    const x = ids.includes('x')
    const y = ids.some(id => id !== 'x')
    const cursor = x && y ? 'move' : x ? 'ew-resize' : 'ns-resize'
    /** The scene, if `e` is over its plot area (not the legend or an annotation). */
    const inPlot = (e: MouseEvent) => {
      const scene = sceneRef.current
      const svg = el.querySelector('svg')
      const t = e.target as Element | null
      if (!scene || !svg || !t || !svg.contains(t) || t.closest('.pltly-legend, .pltly-annotation')) return null
      const r = svg.getBoundingClientRect()
      const [px, py] = [e.clientX - r.left, e.clientY - r.top]
      const { plot } = scene
      return px >= plot.x && px <= plot.x + plot.width && py >= plot.y && py <= plot.y + plot.height ? scene : null
    }
    const onHover = (e: MouseEvent) => { el.style.cursor = inPlot(e) ? cursor : '' }
    const onLeave = () => { el.style.cursor = '' }
    // no text selection (not on `pointerdown`: that would suppress the `mousedown` / `click` hover listens to)
    const onMouseDown = (e: MouseEvent) => { if (e.button === 0 && inPlot(e)) e.preventDefault() }
    const onPointerDown = (down: PointerEvent) => {
      const scene = down.button === 0 ? inPlot(down) : null
      if (!scene) return
      const base: Partial<Record<AxisId, [number, number]>> = { x: scene.xaxis.range, y: scene.yaxis.range, ...scene.yaxis2 && { y2: scene.yaxis2.range } }
      const at = (e: PointerEvent) => {
        const out: Partial<Record<AxisId, [number, number]>> = {}
        for (const id of ids) {
          const b = base[id]
          if (b) out[id] = id === 'x' ? panRange(b, id, e.clientX - down.clientX, scene.plot.width) : panRange(b, id, e.clientY - down.clientY, scene.plot.height)
        }
        return out
      }
      const types = { x: scene.xaxis.type, y: scene.yaxis.type, y2: scene.yaxis2?.type ?? 'linear' } as const
      const asLayout = (r: Partial<Record<AxisId, [number, number]>>): Ranges =>
        Object.fromEntries(Object.entries(r).map(([id, range]) => [id, layoutRange({ range, type: types[id as AxisId] })]))
      let moved = false
      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < MIN_DRAG) return
        moved = true
        setDragged(asLayout(at(e)))
      }
      const onEnd = (e: PointerEvent) => {
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onEnd)
        document.removeEventListener('pointercancel', onEnd)
        if (!moved) return
        setDragged(null)
        if (e.type !== 'pointerup') return
        const panned = at(e)
        setKept({ key: live.current.key, ranges: asLayout(panned) })
        live.current.onRelayout?.(relayoutUpdate(panned, types))
      }
      document.addEventListener('pointermove', onMove)
      document.addEventListener('pointerup', onEnd)
      document.addEventListener('pointercancel', onEnd)
    }
    // plotly's `doubleClick` (default `'reset+autosize'`: after a pan, back to the layout's ranges; else autorange)
    const onDoubleClick = (e: MouseEvent) => {
      if (!doubleClick || !inPlot(e)) return
      const { key, layout, onRelayout } = live.current
      const panned = keptRef.current?.key === key && ids.some(id => keptRef.current!.ranges[id] !== undefined && keptRef.current!.ranges[id] !== 'auto')
      const reset = doubleClick === 'reset' || (doubleClick === 'reset+autosize' && panned)
      const update: RelayoutUpdate = {}
      const autoranged: Ranges = {}
      for (const id of ids) {
        const k = AXIS_KEYS[id]
        const range = layout[k]?.range
        if (reset && range) update[`${k}.range`] = [range[0], range[1]]
        else {
          update[`${k}.autorange`] = true
          if (range) autoranged[id] = 'auto'
        }
      }
      setKept(reset || !Object.keys(autoranged).length ? null : { key, ranges: autoranged })
      onRelayout?.(update)
    }
    // touch drags pan instead of scrolling the page (as on plotly; `<Plot>`'s mobile layout turns panning off)
    const touchAction = el.style.touchAction
    el.style.touchAction = 'none'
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
  }, [ref, sceneRef, axes, doubleClick])

  return { layout: view, dragging: dragged !== null }
}
