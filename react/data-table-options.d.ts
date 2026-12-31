/** `datatable`'s options (both backends' `<Plot>`), apart from `<PlotDataTable>`, which the backends load when a chart
 *  has one. */
import type { CSSProperties } from 'react';
import type { DataTable, FigureTableOpts, TableLayout, TableTrace } from '../core/table.js';
export interface DataTableOptions extends FigureTableOpts {
    /** What the chart shows (e.g. its title and filters): the CSV's file name, as a slug (`csvFileName`), and the
     *  table's label for screen readers. Default: `data.csv` */
    name?: string;
    /** A table of its own, where the traces don't map to columns one to one. Default: the figure's (`figureTable`) */
    table?: DataTable;
    /** Show the table at first (default: only the buttons) */
    defaultOpen?: boolean;
    /** Whether the table shows, when the app keeps it: the "Table" toggle asks for a change (`onOpenChange`), and the
     *  table shows what the app passes. Without it, the table keeps its own (from `defaultOpen`), and `onOpenChange`
     *  follows it */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** The CSV's numbers: as plotted (`'raw'`, the default), or as the table shows them, without thousands separators
     *  (`'rounded'`: `toCsv(table, { rounded: true })`) */
    csv?: 'raw' | 'rounded';
    /** The buttons as icons (with a tooltip; their text is their accessible name), as text, or as both. Default: `'both'`
     *  in their own row (`<PlotDataTable>`), `'icons'` in a row of the page's (`useDataTable`) */
    labels?: DataTableLabels;
    className?: string;
    style?: CSSProperties;
}
export type DataTableLabels = 'icons' | 'text' | 'both';
export interface PlotDataTableProps extends DataTableOptions {
    /** The chart's traces, as passed to `<Plot>` */
    data?: readonly TableTrace[];
    /** The chart's layout (`barmode`, the axes' titles and formats) */
    layout?: TableLayout;
}
/** `datatable` (`<Plot>`'s, `<SvgBackend>`'s) as `<PlotDataTable>`'s options, or `undefined` for none */
export declare const dataTableOptions: (datatable: boolean | DataTableOptions | undefined) => DataTableOptions | undefined;
