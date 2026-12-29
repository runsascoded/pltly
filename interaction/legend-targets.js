/**
 * A legend item's two targets, the swatch and the label, each with its own hover and click action
 * (`specs/done/legend-targets.md`). Renderer-agnostic: both backends' legends route events through here.
 */
import { traceActivity } from './fade.js';
/** Each target's actions: its own, else `itemclick`'s (`'toggleothers'` is pin), and hover highlights the trace */
export function legendTargets(legend) {
    const itemclick = legend?.itemclick;
    const click = itemclick === false ? false : itemclick === 'toggle' ? 'toggle' : 'pin';
    const target = (own) => ({
        click: own?.click !== undefined ? own.click : click,
        hover: own?.hover !== undefined ? own.hover : 'trace',
        tip: own?.tip ?? null,
    });
    return { swatch: target(legend?.swatch), label: target(legend?.label) };
}
/** Whether the swatch and the label act (or tip) differently, so a legend needs a hit region for each */
export const splitTargets = (t) => t.swatch.click !== t.label.click || t.swatch.hover !== t.label.hover || t.swatch.tip !== t.label.tip;
/** A part's tip for an item (`%{name}`: its name), if it has one */
export const legendTip = (t, target, name) => t[target].tip === null ? null : t[target].tip.split('%{name}').join(name);
/** Whether either part has a tip */
export const hasTips = (t) => t.swatch.tip !== null || t.label.tip !== null;
/** A part's tip: `fn`'s (`legendTip`), else the layout's */
export const partTip = (fn, t, target, item) => fn ? fn(item, target) ?? null : legendTip(t, target, item.trace);
/** Whether either target toggles, so the legend can offer "Hide all" / "Show all" */
export const togglesTraces = (t) => t.swatch.click === 'toggle' || t.label.click === 'toggle';
/** `hidden` with `name` toggled */
export function toggleHidden(hidden, name) {
    const next = new Set(hidden);
    if (next.has(name))
        next.delete(name);
    else
        next.add(name);
    return next;
}
/** The traces with the hidden ones (and their `showlegend: false` shadows, by the fade contract) at
 *  `visible: 'legendonly'`; `traces` itself when none is hidden */
export function withHidden(traces, hidden) {
    if (!hidden.size)
        return traces;
    const off = new Array(traces.length).fill(false);
    for (const name of hidden) {
        traceActivity(traces, name).forEach((a, i) => { if (a === 'active')
            off[i] = true; });
    }
    return traces.map((t, i) => off[i] && t.visible !== false ? { ...t, visible: 'legendonly' } : t);
}
/** A shape with a legend item (not `visible: false`) */
const shapeItem = (s) => !!s.showlegend && s.visible !== false;
/** A shape's item's name (plotly's: its `name`, else `shape <i>`) */
export const shapeItemName = (s, i) => s.name ?? `shape ${i}`;
/** The legend's items' names (in the legend, not `visible: false`; traces named): its traces', then its shapes', for
 *  "Hide all" */
export const legendNames = (traces, shapes = []) => [
    ...traces.filter(t => t.showlegend !== false && t.visible !== false && t.name).map(t => t.name),
    ...shapes.flatMap((s, i) => shapeItem(s) ? [shapeItemName(s, i)] : []),
];
/** The legend item named `name`, as `onLegendItem` reports it: a trace's (the first so named), else a shape's */
export function legendItemOf(traces, shapes, name) {
    const i = traces.findIndex(t => t.name === name);
    if (i >= 0)
        return { curveNumber: i, legendgroup: traces[i].legendgroup };
    const k = shapes?.findIndex((s, k) => !!s.showlegend && shapeItemName(s, k) === name) ?? -1;
    return k >= 0 ? { curveNumber: -1, shape: k, legendgroup: shapes[k].legendgroup } : null;
}
/**
 * The shapes with the hidden ones at `visible: 'legendonly'`: an item whose name is hidden, and a shape without an
 * item (`showlegend` unset or `false`) whose `legendgroup`'s items (traces' and shapes') are all hidden. `shapes`
 * itself when none is.
 */
export function withHiddenShapes(shapes, hidden, traces = []) {
    if (!shapes?.length || !hidden.size)
        return shapes;
    // each group's items: whether any shows
    const shown = new Map();
    const item = (group, name) => {
        if (group)
            shown.set(group, (shown.get(group) ?? false) || !hidden.has(name));
    };
    for (const t of traces)
        if (t.showlegend !== false && t.visible !== false && t.name)
            item(t.legendgroup, t.name);
    shapes.forEach((s, i) => { if (shapeItem(s))
        item(s.legendgroup, shapeItemName(s, i)); });
    let changed = false;
    const out = shapes.map((s, i) => {
        if (s.visible === false || s.visible === 'legendonly')
            return s;
        const off = shapeItem(s) ? hidden.has(shapeItemName(s, i)) : !!s.legendgroup && shown.get(s.legendgroup) === false;
        if (!off)
            return s;
        changed = true;
        return { ...s, visible: 'legendonly' };
    });
    return changed ? out : shapes;
}
