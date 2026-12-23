import { THEME_VARS } from './scene.js';
/** The class of `<SvgPlot>`'s outer `<div>`. */
export const SVG_PLOT_CLASS = 'pltly-svg-plot';
const figures = new WeakMap();
/** `<SvgPlot>` records what it draws. */
export function recordFigure(root, figure) {
    figures.set(root, figure);
}
/** The figure of the `<SvgPlot>` that `el` is in, or else the first one inside it (e.g. a chart's container). */
export function figureOf(el) {
    const root = el?.closest(`.${SVG_PLOT_CLASS}`) ?? el?.querySelector(`.${SVG_PLOT_CLASS}`);
    const figure = root && figures.get(root);
    if (!figure)
        return undefined;
    const css = getComputedStyle(root);
    const themeColors = {};
    for (const [name, cssVar] of Object.entries(THEME_VARS)) {
        const color = css.getPropertyValue(cssVar).trim();
        if (color)
            themeColors[name] = color;
    }
    return { ...figure, themeColors };
}
