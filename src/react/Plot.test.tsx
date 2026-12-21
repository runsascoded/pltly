import { describe, it, expect } from 'vitest'
import type { ReactElement } from 'react'
import { Plot, PlotlyPlot, type PlotProps } from './Plot'
import { SvgBackend } from './SvgBackend'

/** What `<Plot>` renders for `backend` (it dispatches before any hook, so it can be called directly). */
const rendered = (backend: unknown) => {
  try { return (Plot({ data: [], backend } as PlotProps) as ReactElement).type } catch (e) { return `${(e as Error).message}` }
}

describe('<Plot backend>', () => {
  it('renders plotly by default, or the component it gets', () => {
    expect([rendered(undefined), rendered('plotly'), rendered(SvgBackend)]).toEqual([PlotlyPlot, PlotlyPlot, SvgBackend])
  })

  it('throws for a backend named rather than passed', () => {
    expect(rendered('svg')).toBe(`<Plot backend="svg">: pass the backend component, e.g. \`backend={SvgBackend}\` from 'pltly/react/svg'`)
  })
})
