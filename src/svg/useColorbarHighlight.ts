/**
 * `<SvgPlot>`'s colorbar highlight (`colorbar.highlight`): the state (a trace's bar, at a value), its handlers (the
 * mouse over the bar, a touch drag along it or a finger held on it, its arrow keys), and `onColorbarHover`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject, type SVGProps } from 'react'
import type { ColorbarScene } from './colorbar'
import { highlightCount, highlightRange, zAtPoint, type ColorbarHoverEvent } from './colorbarHighlight'
import type { Scene } from './scene'
import { hoverLabelText } from './ticks'

const { abs, floor, log10, max, min, round } = Math

/** A highlight: trace `trace`'s colorbar, at value `z` */
export interface ColorbarActive { trace: number, z: number }

/** What `SceneSvg` draws a colorbar highlight from */
export interface ColorbarRenderOpts {
  active?: ColorbarActive | null
  /** What the cells that don't match fade to (default 0.3) */
  fadeOpacity?: number
  /** The marker's text (default: the bar's tick format, with more digits) */
  label?: (z: number, curveNumber: number) => string
  /** The trace whose bar has keyboard focus (its ring) */
  focused?: number | null
  /** An interactive bar's handlers and ARIA attributes */
  props?: (cb: ColorbarScene) => SVGProps<SVGGElement> | undefined
}

/** The default marker text: the value to the digits a pixel of the bar tells apart, in the bar's tick format */
export function defaultColorbarLabel(cb: ColorbarScene, z: number): string {
  const step = abs(cb.zrange[1] - cb.zrange[0]) / max(cb.orientation === 'h' ? cb.fill.width : cb.fill.height, 1)
  const e = step > 0 ? floor(log10(step)) : 0
  // (by integers: `round(z / 0.1) * 0.1` can come out 0.30000000000000004)
  return hoverLabelText(cb.axis, e < 0 ? round(z * 10 ** -e) / 10 ** -e : round(z / 10 ** e) * 10 ** e)
}

/** ms a finger held still on a bar takes to show the value under it */
export const COLORBAR_HOLD_MS = 250

/** A finger on a bar: where it landed; whether the bar has it (a move along the bar, or a hold), and its value shows */
type BarTouch = { id: number, x: number, y: number, along: 'x' | 'y', el: Element, claimed: boolean, hold?: ReturnType<typeof setTimeout> }

/** A pointer's point in the `<svg>`'s units */
function svgPoint(e: { clientX: number, clientY: number, currentTarget: Element }): { x: number, y: number } {
  const svg = (e.currentTarget as SVGGraphicsElement).ownerSVGElement
  const m = svg?.getScreenCTM()
  if (!svg || !m) return { x: e.clientX, y: e.clientY }
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
}

export function useColorbarHighlight(scene: Scene | null, container: RefObject<HTMLElement | null>, { fadeOpacity, colorbarLabel, onColorbarHover }: {
  fadeOpacity: number
  colorbarLabel?: (z: number, curveNumber: number) => string
  onColorbarHover?: (e: ColorbarHoverEvent | null) => void
}): ColorbarRenderOpts {
  const [active, setActive] = useState<ColorbarActive | null>(null)
  // a finger on a bar: the bar's once it moves along it (the page doesn't scroll: `touch-action` on an SVG element
  // doesn't stop it, a non-passive `touchmove` does), or holds still; across it, a swipe, the page's (a scroll, then
  // `pointercancel`)
  const touch = useRef<BarTouch | null>(null)
  /** Whether the bar has the finger, deciding on its first move */
  const claim = useCallback((x: number, y: number): boolean => {
    const t = touch.current
    if (!t) return false
    if (t.claimed) return true
    const [along, across] = t.along === 'x' ? [abs(x - t.x), abs(y - t.y)] : [abs(y - t.y), abs(x - t.x)]
    if (along === 0 && across === 0) return false
    clearTimeout(t.hold)
    if (along <= across) {
      touch.current = null
      return false
    }
    t.claimed = true
    return true
  }, [])
  useEffect(() => {
    const el = container.current
    if (!el) return
    const onTouchMove = (e: TouchEvent) => {
      const f = e.touches.length === 1 ? e.touches[0] : null
      if (!f) { if (touch.current) clearTimeout(touch.current.hold); touch.current = null; return }
      if (claim(f.clientX, f.clientY) && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [container, claim])
  const [focused, setFocused] = useState<number | null>(null)
  // each bar's last value: focus resumes there
  const last = useRef(new Map<number, number>())
  const bars = scene?.colorbars
  const barOf = useCallback((trace: number) => bars?.find(cb => cb.trace === trace && cb.highlight), [bars])
  // (a bar that's gone, or no longer highlights, ends it)
  const live = active && barOf(active.trace) ? active : null

  const label = useCallback((z: number, trace: number) => {
    if (colorbarLabel) return colorbarLabel(z, trace)
    const cb = barOf(trace)
    return cb ? defaultColorbarLabel(cb, z) : `${z}`
  }, [colorbarLabel, barOf])

  // the event: as the value (or the cells) change, and `null` when it ends
  const fired = useRef<string | null>(null)
  const onHoverRef = useRef(onColorbarHover)
  onHoverRef.current = onColorbarHover
  useEffect(() => {
    const cb = live && barOf(live.trace)
    const mark = live && scene?.heatmaps.find(h => h.trace === live.trace)
    const e: ColorbarHoverEvent | null = live && cb ? (() => {
      const range = highlightRange(live.z, cb.highlight!, cb.zrange)
      return { curveNumber: live.trace, z: live.z, range, cells: mark ? highlightCount(mark.image.cells, range, mark.zrange) : 0 }
    })() : null
    const key = e && JSON.stringify(e)
    if (key === fired.current) return
    fired.current = key
    onHoverRef.current?.(e)
  }, [live, barOf, scene])

  const props = useCallback((cb: ColorbarScene): SVGProps<SVGGElement> | undefined => {
    if (!cb.highlight) return undefined
    const { trace, zrange: [z0, z1] } = cb
    const [lo, hi] = [min(z0, z1), max(z0, z1)]
    const now = live?.trace === trace ? live.z : last.current.get(trace) ?? (lo + hi) / 2
    const set = (z: number) => {
      const v = min(max(z, lo), hi)
      last.current.set(trace, v)
      setActive({ trace, z: v })
    }
    const end = () => setActive(a => a?.trace === trace ? null : a)
    const at = (e: { clientX: number, clientY: number, currentTarget: Element }) => {
      const { x, y } = svgPoint(e)
      set(zAtPoint(cb, x, y))
    }
    // (up or right, toward the bar's top or right end: `zrange[1]`)
    const up = z1 >= z0 ? 1 : -1
    return {
      tabIndex: 0,
      role: 'slider',
      'aria-label': cb.title?.lines.join(' ') || 'Color scale',
      'aria-orientation': cb.orientation === 'h' ? 'horizontal' : 'vertical',
      'aria-valuemin': lo,
      'aria-valuemax': hi,
      'aria-valuenow': now,
      'aria-valuetext': label(now, trace),
      style: { outline: 'none' },
      // the mouse: over the bar; touch: a drag along it (captured) or a finger held still, ending when it lifts. (A
      // mouse press doesn't focus it: focus starts the keyboard's)
      onPointerDown: e => {
        if (e.pointerType === 'mouse') { e.preventDefault(); return }
        if (touch.current) clearTimeout(touch.current.hold)
        const { clientX, clientY, pointerId, currentTarget: el } = e
        const t: BarTouch = { id: pointerId, x: clientX, y: clientY, along: cb.orientation === 'h' ? 'x' : 'y', el, claimed: false }
        t.hold = setTimeout(() => {
          if (touch.current !== t || t.claimed) return
          t.claimed = true
          if (el.isConnected) el.setPointerCapture(pointerId)
          at({ clientX, clientY, currentTarget: el })
        }, COLORBAR_HOLD_MS)
        touch.current = t
      },
      onPointerMove: e => {
        if (e.pointerType === 'mouse') { at(e); return }
        if (touch.current?.id !== e.pointerId || !claim(e.clientX, e.clientY)) return
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
        at(e)
      },
      onPointerLeave: e => { if (e.pointerType === 'mouse') end() },
      onPointerUp: e => {
        if (e.pointerType === 'mouse') return
        if (touch.current) clearTimeout(touch.current.hold)
        touch.current = null
        end()
      },
      onPointerCancel: () => {
        if (touch.current) clearTimeout(touch.current.hold)
        touch.current = null
        end()
      },
      // the keyboard: focus picks the last value (or the middle); arrows step 5% (Shift: 1%), Home / End go to the
      // ends; Escape or leaving ends it
      onFocus: (e: FocusEvent<SVGGElement>) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        setFocused(trace)
        set(now)
      },
      onBlur: () => {
        setFocused(f => f === trace ? null : f)
        end()
      },
      onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
        const step = (e.shiftKey ? 0.01 : 0.05) * (hi - lo) * up
        const z = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? now + step
          : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? now - step
          : e.key === 'Home' ? lo
          : e.key === 'End' ? hi
          : null
        if (e.key === 'Escape') {
          if (live?.trace !== trace) return
          e.preventDefault()
          end()
          return
        }
        if (z === null) return
        e.preventDefault()
        set(z)
      },
    }
  }, [live, label, claim])

  return useMemo(() => ({ active: live, fadeOpacity, label, focused, props }), [live, fadeOpacity, label, focused, props])
}
