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
    });
    return { swatch: target(legend?.swatch), label: target(legend?.label) };
}
/** Whether the swatch and the label act differently, so a legend needs a hit region for each */
export const splitTargets = (t) => t.swatch.click !== t.label.click || t.swatch.hover !== t.label.hover;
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
/** The legend's traces' names (in the legend, named, not `visible: false`), for "Hide all" */
export const legendNames = (traces) => traces.filter(t => t.showlegend !== false && t.visible !== false && t.name).map(t => t.name);
