import { jsx as _jsx } from "react/jsx-runtime";
import { meanWindow } from '../core/means.js';
import { LabelIcon, SeriesIcon } from './SeriesIcon.js';
export const MODE_TEXT = { stack: 'Stacked', group: 'Grouped', lines: 'Lines' };
export const MODE_TIPS = { stack: 'Stacked bars', group: 'Grouped bars', lines: 'Lines' };
/** Stacked / grouped bars or lines: an icon each, for the modes a view allows. */
export function modeToggleOptions(modes) {
    return modes.map(m => ({ value: m, label: MODE_TEXT[m], icon: _jsx(SeriesIcon, { mode: m, show: "all" }), tip: MODE_TIPS[m] }));
}
/** Counts or percents; `pctOf` names what percents are of, for the tip ("each year's total"). */
export function valueToggleOptions({ pctOf, pctLabel = '%' }) {
    return [
        { value: 'n', label: '#', tip: 'Counts' },
        { value: 'pct', label: pctLabel, tip: `Percent of ${pctOf}` },
    ];
}
export const LABEL_TEXT = { off: 'No labels', in: 'Inside', out: 'Above' };
export const LABEL_TIPS = {
    off: 'No value labels',
    in: 'Values inside bars (where they fit)',
    out: 'Values above bars (stacked: each total)',
};
/** Why a label option is off. */
export const LABEL_OFF = {
    lines: 'lines have no value labels',
    total: 'every stack is 100%',
    narrow: 'the bars are too narrow here',
};
/** Value labels: none, inside, above, from `seriesTraces(…).labelOptions` (or `labelOptions`): all three, those the
 *  plot can't draw disabled, their tips saying why. */
export function labelToggleOptions(options) {
    return options.map(({ mode, off }) => ({
        value: mode,
        label: LABEL_TEXT[mode],
        icon: _jsx(LabelIcon, { mode: mode }),
        tip: off ? `${LABEL_TIPS[mode]}: ${LABEL_OFF[off]}` : LABEL_TIPS[mode],
        ...off && { disabled: true },
    }));
}
export const LABEL_COVERAGE_TEXT = { none: 'None', highs: 'Highs', all: 'All' };
export const LABEL_COVERAGE_TIPS = {
    none: 'No value labels',
    highs: "Each x's highest bar: its value, and which series",
    all: "Every bar's value, where it fits",
};
/** Why a label coverage option is off. */
export const LABEL_COVERAGE_OFF = {
    lines: 'lines have no value labels',
    stack: "a stack's bars don't stand side by side",
};
/** Which bars get value labels: none, highs, all, from `labelCoverageOptions`: all three, those the plot can't draw
 *  disabled, their tips saying why. */
export function labelCoverageToggleOptions(options) {
    return options.map(({ coverage, off }) => ({
        value: coverage,
        label: LABEL_COVERAGE_TEXT[coverage],
        tip: off ? `${LABEL_COVERAGE_TIPS[coverage]}: ${LABEL_COVERAGE_OFF[off]}` : LABEL_COVERAGE_TIPS[coverage],
        ...off && { disabled: true },
    }));
}
export const LEGEND_TEXT = { solo: 'Solo', highlight: 'Highlight' };
export const LEGEND_TIPS = {
    solo: 'Solo: clicking a legend item hides the others',
    highlight: 'Highlight: clicking a legend item fades the others',
};
/** What a legend click does, SOLO or HIGHLIGHT, each icon drawn in the plot's mode. */
export function legendModeToggleOptions(plotMode, colors) {
    return ['solo', 'highlight'].map(m => ({
        value: m, label: LEGEND_TEXT[m], icon: _jsx(SeriesIcon, { mode: plotMode, show: m, colors: colors }), tip: LEGEND_TIPS[m],
    }));
}
/** Each position's mean over every series, a trailing window, or none (`MEAN_MODES`, or those a plot allows): "All
 *  yrs" / "5 yr" / "Off", tips saying what each averages. */
export function meanToggleOptions(modes, { series = 'year', unit = 'yr', position = 'month' } = {}) {
    return modes.map(m => {
        const window = meanWindow(m);
        if (m === 'off')
            return { value: m, label: 'Off', tip: 'No means' };
        if (window === undefined)
            return { value: m, label: `All ${unit}s`, tip: `Each ${position}'s mean over the ${series}s shown` };
        const before = window - 1;
        return { value: m, label: `${window} ${unit}`, tip: `Each ${series}'s mean with the ${before === 1 ? series : `${before} ${series}s`} before it` };
    });
}
