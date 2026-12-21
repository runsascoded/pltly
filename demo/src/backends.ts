// The demo pages' backend names (`?backend=`, `data-backend`) and the `<Plot backend>` each one means.
import type { PlotBackend } from 'pltly/react'
import { SvgBackend } from 'pltly/react/svg'

export type Backend = 'plotly' | 'svg'

export const BACKENDS: Record<Backend, 'plotly' | PlotBackend> = { plotly: 'plotly', svg: SvgBackend }
