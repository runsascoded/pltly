/**
 * A stack's legend, and its unified hover box (which takes the legend's order), top-first, as it's drawn:
 * `'reversed'`, where plotly's default would be `'grouped+reversed'` but no legendgroup has more than one legend item
 * (e.g. a `legendgroup` per stacked series, so its parts fade or hide together). plotly reverses within each group,
 * not the groups' order, so one-item groups list a stack bottom-first. `undefined` (plotly's default stands) when the
 * layout sets `legend.traceorder`, nothing stacks (bars under `barmode: 'stack'`, a `stackgroup`, a `tonext*` fill),
 * no legend item has a group, or one group has several.
 */
export function stackTraceorder(data, layout) {
    if (layout?.legend?.traceorder !== undefined)
        return undefined;
    const items = data.filter(t => t.showlegend !== false && t.visible !== false);
    const stacked = (t) => ((t.type === 'bar' || t.type === 'histogram') && layout?.barmode === 'stack') || !!t.stackgroup || t.fill === 'tonextx' || t.fill === 'tonexty';
    if (!items.some(stacked))
        return undefined;
    const counts = new Map();
    for (const { legendgroup } of items)
        if (legendgroup)
            counts.set(legendgroup, (counts.get(legendgroup) ?? 0) + 1);
    return counts.size && [...counts.values()].every(n => n === 1) ? 'reversed' : undefined;
}
/** A layout with `stackTraceorder`'s order, if any, as its `legend.traceorder` */
export function withStackTraceorder(layout, traceorder) {
    if (!traceorder)
        return layout;
    const { legend } = layout;
    return { ...layout, legend: { ...legend, traceorder } };
}
