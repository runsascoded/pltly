/**
 * A legend item's two targets, the swatch and the label, each with its own hover and click action
 * (`specs/done/legend-targets.md`). Renderer-agnostic: both backends' legends route events through here.
 */
import { type FadeTrace } from './fade.js';
/** A legend item's part: its symbol, or its text */
export type LegendTarget = 'swatch' | 'label';
/** What a click does: `'pin'` pins the trace (the rest faded, or hidden with `soloMode: 'hide'`; a second click
 *  unpins), `'toggle'` hides or shows it (its swatch hollow while hidden), `false` nothing */
export type LegendClickAction = 'pin' | 'toggle' | false;
/** What hovering highlights: the trace, every trace in its `legendgroup`, or nothing */
export type LegendHoverAction = 'trace' | 'group' | false;
export interface LegendTargetConfig {
    click?: LegendClickAction;
    hover?: LegendHoverAction;
}
/** `layout.legend`'s keys for the targets */
export interface LegendTargetsLayout {
    /** plotly's: `'toggleothers'` (pltly's default: pin), `'toggle'`, or `false`; the default for both targets' click */
    itemclick?: 'toggleothers' | 'toggle' | false;
    /** pltly's: the swatch's actions, over `itemclick` */
    swatch?: LegendTargetConfig;
    /** pltly's: the label's actions, over `itemclick` */
    label?: LegendTargetConfig;
    /** pltly's: a last item, "Hide all" (or "Show all" when every trace is hidden), when a target toggles */
    showall?: boolean;
}
export type LegendTargets = Record<LegendTarget, Required<LegendTargetConfig>>;
/** Each target's actions: its own, else `itemclick`'s (`'toggleothers'` is pin), and hover highlights the trace */
export declare function legendTargets(legend?: LegendTargetsLayout | null): LegendTargets;
/** Whether the swatch and the label act differently, so a legend needs a hit region for each */
export declare const splitTargets: (t: LegendTargets) => boolean;
/** Whether either target toggles, so the legend can offer "Hide all" / "Show all" */
export declare const togglesTraces: (t: LegendTargets) => boolean;
/** A legend item event, as `onLegendItem` gets it */
export interface LegendItemEvent {
    /** The trace's name */
    trace: string;
    /** Its index in the data */
    curveNumber: number;
    legendgroup?: string;
    target: LegendTarget;
    kind: 'click' | 'hover' | 'unhover';
}
/** Called on every legend item event; `false` skips the built-in action (a click's pin or toggle, a hover's
 *  highlight) */
export type OnLegendItem = (e: LegendItemEvent) => boolean | void;
/** `hidden` with `name` toggled */
export declare function toggleHidden(hidden: ReadonlySet<string>, name: string): Set<string>;
/** The traces with the hidden ones (and their `showlegend: false` shadows, by the fade contract) at
 *  `visible: 'legendonly'`; `traces` itself when none is hidden */
export declare function withHidden<T extends FadeTrace & {
    visible?: unknown;
}>(traces: readonly T[], hidden: ReadonlySet<string>): readonly T[];
/** The legend's traces' names (in the legend, named, not `visible: false`), for "Hide all" */
export declare const legendNames: (traces: readonly FadeTrace[]) => string[];
