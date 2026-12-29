import { useCallback, useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import { fitValue, fitXTicks, xAxisFit, type FitTicksAxis, type FitTicksTrace } from '../plotly/fit-ticks'
import { usePlotAreaWidth } from './usePlotAreaWidth'

const { abs, max } = Math

/** Plot area width changes under this keep the ticks: a last label overhanging into an automargin can move the plot
 *  area by a few px, which mustn't flip the ticks back and forth at a step's threshold. */
const HYSTERESIS = 6
/** plotly's default left and right margins. */
const MARGIN = 80

/** The layout fields `useFittedTicks` reads (plotly's or the SVG schema's). */
export interface FittedTicksLayout {
  xaxis?: FitTicksAxis & { domain?: readonly number[], uirevision?: unknown }
  margin?: { l?: number, r?: number }
  uirevision?: unknown
}

export interface UseFittedTicksReturn {
  /** Sets the fitted ticks on `layout.xaxis`, where the app hasn't set them. `layout` as is if there are none. */
  apply<L extends { xaxis?: object }>(layout: L): L
  /** Call with each `plotly_relayout` update: a zoom or pan re-fits the ticks to the range shown. */
  onRelayout(update: Readonly<Record<string, unknown>>): void
}

/**
 * `<Plot>`'s default x ticks, on both backends: on a year axis (integer x values in 1800–2200) or a date axis of two
 * months or more whose ticks the app hasn't set, as many labels as fit the plot area, unrotated, and dates' hover
 * format (`xAxisFit`, `fitXTicks`). Fields the app set on the axis (`tickangle`, `hoverformat`) stay. The width is the
 * plot area inside `container`, guessed from the container's width less the margins before the plot first draws. A
 * zoom or pan re-fits them to the range shown (zoomed to under two months, the dates' own ticks, by day or week): the
 * axis gets a `uirevision` (unless the app set one) so plotly keeps the range when the new ticks redraw it.
 */
export function useFittedTicks(
  enabled: boolean,
  data: readonly FitTicksTrace[],
  layout: FittedTicksLayout | undefined,
  container: RefObject<HTMLElement | null>,
): UseFittedTicksReturn {
  const xaxis = layout?.xaxis
  const fit = useMemo(() => enabled ? xAxisFit(data, xaxis) : null, [enabled, data, xaxis])

  // before the plot area is drawn: the container less the margins, across the axis' domain
  const [guess, setGuess] = useState(0)
  const { l = MARGIN, r = MARGIN } = layout?.margin ?? {}
  const [d0, d1] = xaxis?.domain ?? [0, 1]
  const fitting = !!fit
  useLayoutEffect(() => {
    if (!fitting) return
    const w = container.current?.getBoundingClientRect().width ?? 0
    setGuess(max(0, (w - l - r) * (d1 - d0)))
  }, [fitting, container, l, r, d0, d1])
  const measured = usePlotAreaWidth(fitting ? container : null, 0)
  const raw = measured || guess
  const [width, setWidth] = useState(raw)
  if (raw !== width && (!width || !raw || abs(raw - width) >= HYSTERESIS)) setWidth(raw)

  const [zoom, setZoom] = useState<{ key: string, range: [number, number] } | null>(null)
  const range = zoom && fit && zoom.key === fit.key ? zoom.range : null
  const ticks = useMemo(() => fit && fitXTicks(fit, width, range), [fit, width, range])
  // the same ticks (as the width changes by a few px) keep the layout, so the plot doesn't redraw
  const json = JSON.stringify(ticks)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => ticks, [json])
  const key = fit?.key
  const appRevision = layout?.uirevision !== undefined || xaxis?.uirevision !== undefined

  const hoverformat = fit?.hoverformat
  const apply = useCallback(<L extends { xaxis?: object }>(l: L): L => {
    if (key === undefined) return l
    const axis: Record<string, unknown> = { ...l.xaxis }
    const set = (k: string, v: unknown) => { if (axis[k] === undefined) axis[k] = v }
    // (without fitted ticks too, zoomed under two months: the hover format and the zoom stay)
    for (const [k, v] of Object.entries(stable ?? {})) set(k, v)
    if (hoverformat) set('hoverformat', hoverformat)
    if (!appRevision) set('uirevision', key)
    return { ...l, xaxis: axis }
  }, [stable, hoverformat, appRevision, key])

  const onRelayout = useCallback((u: Readonly<Record<string, unknown>>) => {
    if (!fit) return
    const whole = u['xaxis.range']
    const [a, b] = Array.isArray(whole) ? whole : [u['xaxis.range[0]'], u['xaxis.range[1]']]
    if (a === undefined && b === undefined) {
      if (u['xaxis.autorange'] === true) setZoom(null)
      return
    }
    setZoom(z => {
      const [lo, hi] = z?.key === fit.key ? z.range : [fit.lo, fit.hi]
      return { key: fit.key, range: [a === undefined ? lo : fitValue(fit, a), b === undefined ? hi : fitValue(fit, b)] }
    })
  }, [fit])

  return useMemo(() => ({ apply, onRelayout }), [apply, onRelayout])
}
