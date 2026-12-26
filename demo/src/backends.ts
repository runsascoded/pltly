// The demo pages' backend names (`?backend=`, `data-backend`) and the `<Plot backend>` each one means.
import { createElement } from 'react'
import type { PlotBackend } from 'pltly/react'
import { SvgBackend, type SvgBackendProps } from 'pltly/react/svg'
import { heatmap, histogram, images, scaleanchor, scattergl } from 'pltly/svg/modules'

export type Backend = 'plotly' | 'svg'

/** Every module: the demo's figures use them all. */
export const SVG_MODULES = [heatmap, histogram, images, scaleanchor, scattergl]

/** `SvgBackend`, given every module (unless a page passes its own). */
function SvgBackendAll(props: SvgBackendProps) {
  return createElement(SvgBackend, { ...props, modules: props.modules ?? SVG_MODULES })
}

export const BACKENDS: Record<Backend, 'plotly' | PlotBackend> = { plotly: 'plotly', svg: SvgBackendAll }
