export type TableCell = string | number | null;
type Fields<K extends string> = {
    [k in K]?: unknown;
};
/** What `figureTable` reads of a trace */
export type TableTrace = Fields<'type' | 'name' | 'x' | 'y' | 'orientation' | 'legendgroup' | 'showlegend' | 'visible' | 'xaxis' | 'yaxis' | 'fill' | 'meta' | 'xhoverformat' | 'yhoverformat' | 'hovertemplate'>;
/** What `figureTable` reads of a layout */
export type TableLayout = Fields<'barmode' | 'xaxis' | 'xaxis2' | 'yaxis' | 'yaxis2'>;
/** An array or typed array, else `null` */
export declare const arr: (v: unknown) => ArrayLike<unknown> | null;
/** A row's identity, from its x value as plotted (`rows[i][0]`) */
export declare const cellKey: (x: TableCell) => string;
/** The x value (a horizontal bar's y) of a trace's point, as its row in `figureTable` has it; `null` for none */
export declare function pointX(trace: TableTrace, index: number): TableCell;
/** An x value as a cell: a `Date` as its local date (plotly's reading of it), others as given */
export declare function category(v: unknown): TableCell;
export {};
