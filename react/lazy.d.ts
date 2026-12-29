import type { PlotDataTableProps } from './data-table-options.js';
import type { DockPanelProps } from './DockPanel.js';
/** `datatable`'s buttons and table (`<PlotDataTable>`), loaded with the first chart that has one */
export declare const LazyDataTable: (props: PlotDataTableProps) => import("react/jsx-runtime").JSX.Element;
/** The hover dock's readout, loaded with the first chart that docks; its box (empty) until then */
export declare const LazyDockPanel: (props: DockPanelProps) => import("react/jsx-runtime").JSX.Element;
