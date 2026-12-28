/**
 * `<PlotDataTable>`: under a chart, a "Table" toggle that shows the numbers it plots (`figureTable`: a row per x
 * value, a column per series), and a "CSV" button that downloads them. Both backends' `datatable` prop renders it.
 *
 * Inline styles, with class names to find the parts by (`pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-scroll`)
 * and custom properties an app sets on any ancestor to theme them: `--pltly-datatable-border`,
 * `--pltly-datatable-head-bg` (the sticky header's; default: the page's, behind the table, else `useTheme`'s `bg`), `--pltly-datatable-stripe` (every
 * other row) and `--pltly-datatable-max-height` (where the table scrolls; default: the header and 15 rows).
 */
import { type CSSProperties } from 'react';
import { type DataTable, type FigureTableOpts, type TableLayout, type TableTrace } from '../core/table.js';
export interface DataTableOptions extends FigureTableOpts {
    /** What the chart shows (e.g. its title and filters): the CSV's file name, as a slug (`csvFileName`), and the
     *  table's label for screen readers. Default: `data.csv` */
    name?: string;
    /** A table of its own, where the traces don't map to columns one to one. Default: the figure's (`figureTable`) */
    table?: DataTable;
    /** Show the table at first (default: only the buttons) */
    defaultOpen?: boolean;
    /** The CSV's numbers: as plotted (`'raw'`, the default), or as the table shows them, without thousands separators
     *  (`'rounded'`: `toCsv(table, { rounded: true })`) */
    csv?: 'raw' | 'rounded';
    className?: string;
    style?: CSSProperties;
}
export interface PlotDataTableProps extends DataTableOptions {
    /** The chart's traces, as passed to `<Plot>` */
    data?: readonly TableTrace[];
    /** The chart's layout (`barmode`, the axes' titles and formats) */
    layout?: TableLayout;
}
/** `datatable` (`<Plot>`'s, `<SvgBackend>`'s) as `<PlotDataTable>`'s options, or `undefined` for none */
export declare const dataTableOptions: (datatable: boolean | DataTableOptions | undefined) => DataTableOptions | undefined;
export declare function PlotDataTable({ data, layout, table: given, name, defaultOpen, csv, className, style, xLabel, formatX, legendonly, total }: PlotDataTableProps): import("react/jsx-runtime").JSX.Element | null;
