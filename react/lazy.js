import { jsx as _jsx } from "react/jsx-runtime";
/** What both backends' `<Plot>` load only when a chart uses it: its own chunk in an app's build, so the first load
 *  leaves it out. Never re-export these modules from an entry: a bundler keeps a module an app imports statically in
 *  the first load, however it's imported elsewhere (`pnpm consumer-size` shows what an app's first load holds). */
import { lazy, Suspense } from 'react';
const DataTable = lazy(() => import('./PlotDataTable.js').then(m => ({ default: m.PlotDataTable })));
/** `datatable`'s buttons and table (`<PlotDataTable>`), loaded with the first chart that has one */
export const LazyDataTable = (props) => _jsx(Suspense, { fallback: null, children: _jsx(DataTable, { ...props }) });
const DockPanel = lazy(() => import('./DockPanel.js'));
/** The hover dock's readout, loaded with the first chart that docks; its box (empty) until then */
export const LazyDockPanel = (props) => (_jsx(Suspense, { fallback: props.floating ? null : _jsx("div", { className: "pltly-dock-loading", "aria-busy": true, style: props.box }), children: _jsx(DockPanel, { ...props }) }));
