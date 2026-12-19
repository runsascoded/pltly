const { max } = Math;
/** plotly: drawing/index.ts#dashStyle — a `line.dash` name (or explicit dash list) → `stroke-dasharray`. */
export function dashStyle(dash, lineWidth) {
    lineWidth = +lineWidth || 1;
    const dlw = max(lineWidth, 3);
    if (dash === 'solid')
        return '';
    if (dash === 'dot')
        return `${dlw}px,${dlw}px`;
    if (dash === 'dash')
        return `${3 * dlw}px,${3 * dlw}px`;
    if (dash === 'longdash')
        return `${5 * dlw}px,${5 * dlw}px`;
    if (dash === 'dashdot')
        return `${3 * dlw}px,${dlw}px,${dlw}px,${dlw}px`;
    if (dash === 'longdashdot')
        return `${5 * dlw}px,${2 * dlw}px,${dlw}px,${2 * dlw}px`;
    return dash;
}
