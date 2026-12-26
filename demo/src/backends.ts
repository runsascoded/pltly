// The demo pages' backend names (`?backend=`, `data-backend`) and the `<Plot backend>` each one means.
import { createElement } from 'react'
import type { PlotBackend } from 'pltly/react'
import { SvgBackend, type SvgBackendProps } from 'pltly/react/svg'
import { heatmap, histogram, images, pan, scaleanchor, scattergl } from 'pltly/svg/modules'

export type Backend = 'plotly' | 'svg'

/** Every module (the demo's figures use them all), or those `?modules=` names (comma-separated; empty: none). */
const ALL_MODULES = [heatmap, histogram, images, pan, scaleanchor, scattergl]
const only = new URLSearchParams(location.search).get('modules')
export const SVG_MODULES = only === null ? ALL_MODULES : ALL_MODULES.filter(m => only.split(',').includes(m.name))

/** `SvgBackend`, given every module (unless a page passes its own). */
function SvgBackendAll(props: SvgBackendProps) {
  return createElement(SvgBackend, { ...props, modules: props.modules ?? SVG_MODULES })
}

export const BACKENDS: Record<Backend, 'plotly' | PlotBackend> = { plotly: 'plotly', svg: SvgBackendAll }
