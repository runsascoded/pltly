export type PatternShape = '' | '/' | '\\' | 'x' | '-' | '|' | '+' | '.';
export interface PatternLayout {
    /** `''` (default): a plain fill. An array sets each bar's. */
    shape?: PatternShape | PatternShape[];
    /** Tile size, px (default 8). */
    size?: number | number[];
    /** Share of the area the marks cover (default 0.3). */
    solidity?: number | number[];
    /** `'replace'` (default): marks in `marker.color`, on nothing. `'overlay'`: marks over a
     *  `marker.color` fill. */
    fillmode?: 'replace' | 'overlay';
    /** Marks. Default: `marker.color`, or with `'overlay'` white or `#444`, by contrast. */
    fgcolor?: string | string[];
    /** Behind the marks. Default: nothing, or with `'overlay'` `marker.color`. */
    bgcolor?: string | string[];
    /** Default 1, or 0.5 with `'overlay'`. */
    fgopacity?: number;
}
export interface PatternScene {
    /** Tile size, before `scale`. */
    width: number;
    height: number;
    /** A tile corner, px. */
    x: number;
    y: number;
    scale: number;
    bg: string | null;
    color: string;
    opacity: number;
    mark: {
        d: string;
        strokeWidth: number;
    } | {
        cx: number;
        cy: number;
        r: number;
    };
}
/**
 * Bar `i`'s pattern, or `null` for a plain fill. `origin` is where plotly's tiles start: the plot
 * area's corner for bars, the swatch's center for the legend (`legend: true`: capped size, 80% scale).
 */
export declare function patternScene(p: PatternLayout | undefined, i: number, color: string | string[], origin: {
    x: number;
    y: number;
}, { legend }?: {
    legend?: boolean;
}): PatternScene | null;
