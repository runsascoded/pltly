/**
 * `<PlotDataTable>`: under a chart, a "Table" toggle that shows the numbers it plots (`figureTable`: a row per x
 * value, a column per series), and a "CSV" button that downloads them. Both backends' `datatable` prop renders it.
 * `useDataTable` gives the buttons and the table apart, for the buttons to go on a row the page already has (a chart's
 * controls, its subtitle), at its right end.
 *
 * Inline styles, with class names to find the parts by (`pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-tip`,
 * `-scroll`) and custom properties an app sets on any ancestor to theme them: `--pltly-datatable-border`,
 * `--pltly-datatable-head-bg` (the sticky header's; default: the page's, behind the table, else `useTheme`'s `bg`),
 * `--pltly-datatable-stripe` (every other row), `--pltly-datatable-pressed` (the Table button's, while the table
 * shows), `--pltly-datatable-tip-bg` / `-tip-fg` (an icon's tooltip) and `--pltly-datatable-max-height` (where the
 * table scrolls; default: the header and 15 rows).
 */
import { type CSSProperties, type ReactNode } from 'react';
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
export interface DataTableParts {
    /** The "Table" and "CSV" buttons (`.pltly-datatable-buttons`), for a row of the page's: they sit at its right end
     *  (`margin-left: auto`), and in a row that wraps (`flex-wrap: wrap`), at the right end of the next line when the
     *  row is full. `null` with nothing to show */
    buttons: ReactNode;
    /** The table (`.pltly-datatable`), while it shows; else `null`. For under the chart */
    panel: ReactNode;
    open: boolean;
    setOpen: (open: boolean) => void;
    /** What the table shows, and the CSV holds */
    table: DataTable;
}
/**
 * A chart's "Table" and "CSV" buttons, and its table, apart: the buttons for a row the page already has, the table
 * for under the chart.
 *
 * ```tsx
 * const { buttons, panel } = useDataTable({ data, layout, name: 'NJ crashes, by severity' })
 * <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5em' }}>{modeButtons}{buttons}</div>
 * <Plot data={data} layout={layout} />
 * {panel}
 * ```
 */
export declare const useDataTable: (props: PlotDataTableProps) => DataTableParts;
/** The buttons in a row of their own (right-aligned), and the table under them while it shows */
export declare function PlotDataTable({ labels, className, style, ...props }: PlotDataTableProps): import("react/jsx-runtime").JSX.Element | null;
