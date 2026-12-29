/**
 * Which axes a drag, the wheel or a pinch could move (`dragmode`, `fixedrange`). Apart from `pan.ts` and `usePan.ts`
 * (the `pan` module, `pltly/svg/modules`), so `<SvgPlot>` can tell whether a plot asks for gestures without them.
 */
import { AXIS_IDS, type AxisId, type Layout } from './schema'

export const AXIS_KEYS = { x: 'xaxis', x2: 'xaxis2', y: 'yaxis', y2: 'yaxis2' } as const

/** What a drag on the plot area does: plotly's `dragmode`, `'zoom'` unless set (`'select'` / `'lasso'` do nothing). */
export function dragMode(layout: Layout): 'pan' | 'zoom' | null {
  const mode = layout.dragmode === undefined ? 'zoom' : layout.dragmode
  return mode === 'pan' || mode === 'zoom' ? mode : null
}

/** The axes a drag on the plot area pans or zooms: those the layout has, without `fixedrange`. */
export function dragAxes(layout: Layout): AxisId[] {
  return dragMode(layout) ? zoomAxes(layout) : []
}

/** The axes a wheel zooms (`config.scrollZoom`): those the layout has (`x` and `y` always), without `fixedrange`,
 *  whatever the `dragmode` (plotly attaches its wheel handler to every drag cover). */
export function zoomAxes(layout: Layout): AxisId[] {
  return AXIS_IDS.filter(id => {
    const ax = layout[AXIS_KEYS[id]]
    return (id === 'x' || id === 'y' || ax) && !ax?.fixedrange
  })
}

/** The gestures a plot asks for, on an axis they could move: an explicit `dragmode`, `scrollZoom`, `touch: 'drag'`
 *  or `'pan'` (what needs the `pan` module). plotly's default `'zoom'` asks for nothing. */
export function gestureAsks(layout: Layout, scrollZoom: boolean | undefined, touch: string): string[] {
  const drags = dragAxes(layout).length > 0
  return [
    layout.dragmode !== undefined && drags && 'layout.dragmode',
    scrollZoom && zoomAxes(layout).length > 0 && 'scrollZoom',
    touch === 'drag' && drags && "touch: 'drag'",
    touch === 'pan' && zoomAxes(layout).some(id => id[0] === 'x') && "touch: 'pan'",
  ].filter((a): a is string => !!a)
}
