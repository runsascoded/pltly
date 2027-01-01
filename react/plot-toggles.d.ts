/** The plot kit's toggles, as options for a row of buttons with exactly one on, in the shape `tk-toggle`'s `Toggle`
 *  takes (`{ value, label, icon?, tip?, disabled? }`): an app renders them with its own `Toggle`, so pltly needn't
 *  depend on tk. Text and tips are hbt's. A toggle keeps its options: one that doesn't apply is disabled, with a tip
 *  saying why, so the row keeps its width and the buttons don't move under the pointer (`specs/done/plot-kit.md`). */
import type { ReactNode } from 'react';
import { type MeanMode } from '../core/means.js';
import type { IconColors } from '../core/series-icons.js';
import type { LabelCoverage, LabelCoverageOff, LabelCoverageOption, LabelMode, LabelOff, LabelOption, LegendMode, PlotMode, ValueMode } from '../core/plot-modes.js';
export interface ToggleOption<V extends string> {
    value: V;
    /** Its name: shown as text, or naming its icon for screen readers. */
    label: string;
    icon?: ReactNode;
    tip?: string;
    disabled?: boolean;
}
export declare const MODE_TEXT: Record<PlotMode, string>;
export declare const MODE_TIPS: Record<PlotMode, string>;
/** Stacked / grouped bars or lines: an icon each, for the modes a view allows. */
export declare function modeToggleOptions(modes: readonly PlotMode[]): ToggleOption<PlotMode>[];
/** Counts or percents; `pctOf` names what percents are of, for the tip ("each year's total"). */
export declare function valueToggleOptions({ pctOf, pctLabel }: {
    pctOf: string;
    pctLabel?: string;
}): ToggleOption<ValueMode>[];
export declare const LABEL_TEXT: Record<LabelMode, string>;
export declare const LABEL_TIPS: Record<LabelMode, string>;
/** Why a label option is off. */
export declare const LABEL_OFF: Record<LabelOff, string>;
/** Value labels: none, inside, above, from `seriesTraces(…).labelOptions` (or `labelOptions`): all three, those the
 *  plot can't draw disabled, their tips saying why. */
export declare function labelToggleOptions(options: readonly LabelOption[]): ToggleOption<LabelMode>[];
export declare const LABEL_COVERAGE_TEXT: Record<LabelCoverage, string>;
export declare const LABEL_COVERAGE_TIPS: Record<LabelCoverage, string>;
/** Why a label coverage option is off. */
export declare const LABEL_COVERAGE_OFF: Record<LabelCoverageOff, string>;
/** Which bars get value labels: none, highs, all, from `labelCoverageOptions`: all three, those the plot can't draw
 *  disabled, their tips saying why. */
export declare function labelCoverageToggleOptions(options: readonly LabelCoverageOption[]): ToggleOption<LabelCoverage>[];
export declare const LEGEND_TEXT: Record<LegendMode, string>;
export declare const LEGEND_TIPS: Record<LegendMode, string>;
/** What a legend click does, SOLO or HIGHLIGHT, each icon drawn in the plot's mode. */
export declare function legendModeToggleOptions(plotMode: PlotMode, colors?: IconColors): ToggleOption<LegendMode>[];
/** The words a mean toggle uses: what a trace is (`series`, `'year'`; `unit`, its short form, `'yr'`), and a point's
 *  position (`'month'`). */
export interface MeanToggleWords {
    series?: string;
    unit?: string;
    position?: string;
}
/** Each position's mean over every series, a trailing window, or none (`MEAN_MODES`, or those a plot allows): "All
 *  yrs" / "5 yr" / "Off", tips saying what each averages. */
export declare function meanToggleOptions(modes: readonly MeanMode[], { series, unit, position }?: MeanToggleWords): ToggleOption<MeanMode>[];
