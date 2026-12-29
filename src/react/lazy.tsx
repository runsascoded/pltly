/** What both backends' `<Plot>` load only when a chart uses it: its own chunk in an app's build, so the first load
 *  leaves it out. Never re-export these modules from an entry: a bundler keeps a module an app imports statically in
 *  the first load, however it's imported elsewhere (`pnpm consumer-size` shows what an app's first load holds). */
import { lazy, Suspense } from 'react'
import type { PlotDataTableProps } from './data-table-options'
import type { DockPanelProps } from './DockPanel'

const DataTable = lazy(() => import('./PlotDataTable').then(m => ({ default: m.PlotDataTable })))

/** `datatable`'s buttons and table (`<PlotDataTable>`), loaded with the first chart that has one */
export const LazyDataTable = (props: PlotDataTableProps) => <Suspense fallback={null}><DataTable {...props} /></Suspense>

const DockPanel = lazy(() => import('./DockPanel'))

/** The hover dock's readout, loaded with the first chart that docks; its box (empty) until then */
export const LazyDockPanel = (props: DockPanelProps) => (
  <Suspense fallback={props.floating ? null : <div className="pltly-dock-loading" aria-busy style={props.box} />}>
    <DockPanel {...props} />
  </Suspense>
)
