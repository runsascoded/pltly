/**
 * Stack totals (pltly's `layout.stacktotals`; plotly has none): each stack of bars' sum over its drawn segments, as
 * text past its end; and, with `soletext: 'hide'`, the segment whose label the total stands in for (a stack's only
 * nonzero one, whose label would read the same number).
 *
 * Pure: a group of bars' stacks (`barStacks`), and where a total's text goes (`stackTotalBox`); `layoutScene` draws
 * them as `scene.stackTotals`.
 */
import type { BarDatum } from './bars.js';
import type { HoverFont, HoverText } from './hoverLabels.js';
import type { TextBox } from './text.js';
import type { XAxisId, YAxisId } from './schema.js';
/** One bar trace of a group (a pair of axes, one orientation), drawn or not. */
export interface StackTrace {
    /** Its index in the figure's data. */
    trace: number;
    /** Positions (calc units) and values (data units, before `barnorm`), by point. */
    pos: readonly (number | undefined)[];
    size: readonly (number | undefined)[];
    /** Its bars as laid out (`barCrossTraceCalc`); `null` if it isn't drawn (`legendonly`). */
    bars: readonly BarDatum[] | null;
}
/** The drawn bars at one position. */
export interface BarStack {
    /** Its index in the group's order (positions as they first appear over its traces, drawn or not): what
     *  `stacktotals`' per-stack arrays follow. */
    k: number;
    /** The span of its bars along the position axis (calc units). */
    p0: number;
    p1: number;
    /** The sum of its drawn segments' values. */
    total: number;
    /** Its far end along the value axis, as laid out: the highest of its bars' ends. */
    end: number;
    /** Its one nonzero drawn segment (trace, and point), if it has only one. */
    sole: {
        trace: number;
        i: number;
    } | null;
}
/** A group of bars' stacks, by position, in the group's order; none where no drawn bar is. Values that are missing
 *  or zero aren't segments. */
export declare function barStacks(traces: readonly StackTrace[]): BarStack[];
/** A stack total as drawn. */
export interface StackTotalScene {
    /** Its group's axes, and its stack's index in the group's order. */
    xaxis: XAxisId;
    yaxis: YAxisId;
    k: number;
    total: number;
    /** The `<text>`: its first line's baseline, centered on the stack. */
    text: HoverText;
    /** Where it shows (pixels), for `annotationoverlap: 'hide'`. */
    box: {
        left: number;
        right: number;
        top: number;
        bottom: number;
    };
}
/**
 * Where a total's text goes: `pad` pixels past the stack's end (`end`, pixels, along the value axis), centered on the
 * stack (`center`, along the position axis). `dir`: which way values grow, in pixels (+1: right / down, -1: left /
 * up).
 */
export declare function stackTotalBox(args: {
    box: TextBox;
    font: HoverFont;
    horizontal: boolean;
    center: number;
    end: number;
    dir: 1 | -1;
    pad: number;
}): Pick<StackTotalScene, 'text' | 'box'>;
