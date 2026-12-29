export type TableCell = string | number | null;
export interface DataTable {
    columns: string[];
    /** Raw values: numbers as plotted, x values as given (a `Date` as its local date string) */
    rows: TableCell[][];
    /** How a cell shows in a table (a CSV keeps `rows` as they are). Default: `formatCell` */
    format?: (cell: TableCell, col: number) => string;
    /** How a cell reads in a rounded CSV (`toCsv(table, { rounded: true })`): as the table shows it, without thousands
     *  separators, a currency symbol or an SI prefix. Default: `roundCell` */
    csvFormat?: (cell: TableCell, col: number) => string;
    /** Each column's traces after the first (indices in the figure's `data`), a Total's none: their colors, say */
    columnTraces?: number[][];
}
type Fields<K extends string> = {
    [k in K]?: unknown;
};
/** What `figureTable` reads of a trace */
export type TableTrace = Fields<'type' | 'name' | 'x' | 'y' | 'orientation' | 'legendgroup' | 'showlegend' | 'visible' | 'xaxis' | 'yaxis' | 'fill' | 'meta' | 'xhoverformat' | 'yhoverformat' | 'hovertemplate'>;
/** What `figureTable` reads of a layout */
export type TableLayout = Fields<'barmode' | 'xaxis' | 'xaxis2' | 'yaxis' | 'yaxis2'>;
export interface FigureTableOpts {
    /** The first column's header. Default: the category axis' title; else, from the values, `'Year'` (whole numbers
     *  1800–2200, or `'2024'`), `'Month'` (`'2024-05'` / `'2024-05-01'`, or month names), `'Date'` (other dates); else
     *  `'x'` (`'y'` for horizontal bars) */
    xLabel?: string;
    /** Each x value as the table and CSV show it (after rows are sorted by the raw value), e.g. a date as "Dec 28" */
    formatX?: (x: TableCell) => TableCell;
    /** Include `visible: 'legendonly'` traces (default: only those drawn) */
    legendonly?: boolean;
    /** A "Total" column: the sum of the bar columns (of every column, without bars). Default: with `barmode`
     *  `'stack'` or `'relative'` and more than one bar column */
    total?: boolean;
}
/** A row's identity, from its x value as plotted (`rows[i][0]`) */
export declare const cellKey: (x: TableCell) => string;
/** The x value (a horizontal bar's y) of a trace's point, as its row in `figureTable` has it; `null` for none */
export declare function pointX(trace: TableTrace, index: number): TableCell;
/** A number with thousands separators, to 2 decimals unless whole; `null` as nothing */
export declare function formatCell(cell: TableCell, col: number): string;
/** A cell in a rounded CSV, as `formatCell` shows it without thousands separators: whole numbers as they are, others
 *  to 2 decimals; `null` as nothing */
export declare function roundCell(cell: TableCell, col: number): string;
/**
 * A figure's plotted numbers: one row per x value (a horizontal bar's y), one column per series.
 *
 * - **Series:** bar and scatter traces with a `name`, drawn (`visible` unset or `true`; also `'legendonly'` with
 *   `legendonly`). Left out: `meta: { table: false }`, `fill: 'toself'` (a shape's outline, not values per x), and
 *   `showlegend: false` helpers. A `showlegend: false` trace with the name (and `legendgroup`) of a shown one is a
 *   part of it, e.g. a stacked bar's second segment.
 * - **Columns:** one per name (and `legendgroup`, where names repeat across groups). Bars of one column sum (a
 *   stack's parts); scatters give their first value at each x (a line's outline or shadow doesn't count twice). A
 *   header carries its value axis' `tickprefix` / `ticksuffix` (`Ratio (×)`). A cell with no number from any of its
 *   column's traces (each `null`, or no point at that x) is blank, not 0.
 * - **Parts:** a trace with `meta: { table: { part: 'estimated' } }` still counts toward its series' column, and its
 *   own values follow it in a column of their own, "Homicides (estimated)" (`meta.table.column` names it otherwise).
 *   A Total leaves parts out (their series has them).
 * - **Rows:** sorted when every x is a number, or every x a date string (`2024`, `2024-05`, `2024-05-01 …`) on an
 *   axis that isn't `type: 'category'`; otherwise in the order the traces give them.
 * - **`format`:** each column's numbers as its hover shows them (`yhoverformat`, a `%{y:…}` in `hovertemplate`,
 *   or the axis' `hoverformat`; `x…` for horizontal bars), else `formatCell`.
 */
export declare function figureTable(data: readonly TableTrace[], layout?: TableLayout, opts?: FigureTableOpts): DataTable;
export interface CsvOpts {
    /** Numbers as the table shows them, without thousands separators (`csvFormat`, else `roundCell`). Default: as
     *  plotted */
    rounded?: boolean;
}
/** A table as CSV: a header row, then `rows` (`null` as an empty cell), quoted per RFC 4180: as plotted, or rounded */
export declare function toCsv(table: Pick<DataTable, 'columns' | 'rows' | 'csvFormat'>, { rounded }?: CsvOpts): string;
/** A CSV's file name for a chart's name: "NJ Crash Data: People, by Victim Type" →
 *  "nj-crash-data-people-by-victim-type.csv"; `"data.csv"` for no name */
export declare function csvFileName(name?: string): string;
export {};
