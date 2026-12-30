import { parseColor, textShadow } from '../core/color.js';
import { dashStyle } from './dash.js';
import { legendTargets, togglesTraces } from '../interaction/legend-targets.js';
import { patternScene } from './pattern.js';
import { LINE_SPACING, measureLine, pointTextOffset, splitLines } from './text.js';
const { abs, ceil, floor, max, min } = Math;
// plotly: components/legend/constants.ts, attributes.ts, style.ts
const ITEM_GAP = 5;
const ITEM_WIDTH = 30;
/** `placement: 'x'`: the symbols' slot (a flag on its pole, not a sample of the trace's line) */
const STRIP_ITEM_WIDTH = 16;
/** px between an item's buttons (`legendButtons`) */
export const LEGEND_BUTTON_GAP = 4;
/** plotly: legend/style.ts — the bar square's side, and the bound on a marker's size. */
const BAR_SQUARE = 12;
const MAX_MARKER_SIZE = 16;
const TRACE_GROUP_GAP = 10;
/** `legend.overflow: 'shrink'` takes the font down to this (or the legend's own size, if smaller). */
export const LEGEND_SHRINK_MIN_FONT = 9;
const TITLE_PAD = 2;
const SCROLLBAR_WIDTH = 6;
const SCROLLBAR_MARGIN = 4;
const SCROLLBAR_MIN_HEIGHT = 20;
const MAX_LINE_WIDTH = 10;
const MAX_MARKER_LINE_WIDTH = 5;
// plotly: constants/alignment.ts
const FROM_TL = { left: 0, center: 0.5, right: 1, top: 0, middle: 0.5, bottom: 1 };
const FROM_BR = { left: 1, center: 0.5, right: 0, top: 1, middle: 0.5, bottom: 0 };
export function legendEntry(t) {
    const scatter = t.kind === 'scatter';
    const colors = {
        ...scatter && t.fill && { fill: t.fill },
        ...scatter && t.hasLines && { line: t.lineColor },
        ...!scatter && { bar: t.barColor },
        ...scatter && t.hasMarkers && { marker: t.markerColor },
    };
    const kinds = [
        ...colors.fill ? ['fill'] : [],
        ...colors.line ? ['line'] : [],
        ...colors.bar ? ['bar'] : [],
        ...colors.marker ? ['marker'] : [],
        ...scatter && t.textSample && !colors.fill && !colors.line && !colors.marker ? ['text'] : [],
    ];
    return {
        trace: t.index,
        name: t.name,
        legendgroup: t.legendgroup,
        kinds,
        color: colors.bar ?? colors.line ?? colors.marker ?? colors.fill ?? t.textSample?.color ?? t.lineColor,
        colors,
        dash: colors.line && t.dash && t.dash !== 'solid' ? t.dash : null,
        opacity: t.opacity,
        hidden: t.visible === 'legendonly',
    };
}
/** plotly: plots.ts `supplyDataDefaults` — unnamed traces are called `trace <index>`. */
export function traceName(name, index) {
    return name ?? `trace ${index}`;
}
/** Whether plotly draws a legend (defaults.ts#groupDefaults: `legend.visible`, and the `showlegend` default). */
export function showsLegend(data, layout) {
    if (layout.legend?.visible === false)
        return false;
    if (layout.showlegend !== undefined)
        return layout.showlegend;
    let count = 0;
    let reallyHasATrace = false;
    for (const t of data) {
        // (heatmaps' `showlegend` defaults to false)
        if (t.visible === false || !(t.showlegend ?? t.type !== 'heatmap'))
            continue;
        count++;
        reallyHasATrace = true;
        if (t.showlegend === true)
            count++;
    }
    // (a shape's item: its `showlegend` is always explicit)
    for (const s of layout.shapes ?? []) {
        if (!s.showlegend || s.visible === false)
            continue;
        count += 2;
        reallyHasATrace = true;
    }
    return reallyHasATrace && count > 1;
}
const isRightAnchor = (a, x) => a === 'right' || (a === 'auto' && x >= 2 / 3);
const isCenterAnchor = (a, x) => a === 'center' || (a === 'auto' && x > 1 / 3 && x < 2 / 3);
const isBottomAnchor = (a, y) => a === 'bottom' || (a === 'auto' && y <= 1 / 3);
const isMiddleAnchor = (a, y) => a === 'middle' || (a === 'auto' && y > 1 / 3 && y < 2 / 3);
/** plotly: defaults.ts#groupDefaults — `traceorder`, defaulting to `reversed` for stacked bars and
 *  `grouped` with any legendgroup. */
export function legendTraceorder(inputs, legend, barmode) {
    let reversedDflt = false;
    let groupedDflt = false;
    for (const t of inputs) {
        if ((t.kind === 'bar' && barmode === 'stack') || t.fillsToNext)
            reversedDflt = true;
        if (t.legendgroup !== '')
            groupedDflt = true;
    }
    return legend.traceorder ?? ([reversedDflt && 'reversed', groupedDflt && 'grouped'].filter(Boolean).join('+') || 'normal');
}
/**
 * plotly: get_legend_data.ts — entries grouped by legendgroup (when `grouped`), groups sorted by
 * their min `legendrank`, entries by `legendrank`; `reversed` reverses each group's entries, not the groups' order
 * (all entries, when they make one group: not `grouped`, or no legendgroups).
 */
export function legendGroups(entries, traceorder) {
    const grouped = traceorder.includes('grouped');
    const reversed = traceorder.includes('reversed');
    const lgroups = [];
    const byGroup = new Map();
    let hasOneNonBlankGroup = false;
    let unique = 0;
    for (const t of entries) {
        if (t.legendgroup === '' || !grouped) {
            const key = `~~i${unique++}`;
            lgroups.push(key);
            byGroup.set(key, [t]);
        }
        else if (!byGroup.has(t.legendgroup)) {
            lgroups.push(t.legendgroup);
            hasOneNonBlankGroup = true;
            byGroup.set(t.legendgroup, [t]);
        }
        else {
            byGroup.get(t.legendgroup).push(t);
        }
    }
    let groups = lgroups.map(g => byGroup.get(g));
    if (!hasOneNonBlankGroup || !grouped)
        groups = groups.length ? [groups.map(g => g[0])] : [];
    const minRank = (g) => min(...g.map(t => t.legendrank));
    groups = groups.map((g, k) => ({ g, k })).sort((a, b) => (minRank(a.g) - minRank(b.g)) || (a.k - b.k)).map(({ g }) => g);
    return groups.map(g => {
        const sorted = g.map((t, k) => ({ t, k })).sort((a, b) => (a.t.legendrank - b.t.legendrank) || (a.k - b.k)).map(({ t }) => t);
        return reversed ? sorted.reverse() : sorted;
    });
}
/** plotly: defaults.ts#groupDefaults + get_legend_data.ts. */
export function resolveLegend(inputs, legend, opts) {
    const traceorder = legendTraceorder(inputs, legend, opts.barmode);
    const grouped = traceorder.includes('grouped') && legend.placement !== 'x';
    const placement = legend.placement ?? 'box';
    // (a strip: a row's anchors, not a column's)
    const orientation = placement === 'x' ? 'h' : legend.orientation ?? 'v';
    const isH = orientation === 'h';
    // paper-referenced defaults (xref/yref other than 'paper' are rejected by the schema)
    const x = legend.x ?? (isH ? 0 : 1.02);
    const y = legend.y ?? (isH ? -0.1 : 1);
    const xanchorIn = legend.xanchor ?? 'left';
    const yanchorIn = legend.yanchor ?? (isH ? 'top' : 'auto');
    const xanchor = isRightAnchor(xanchorIn, x) ? 'right' : isCenterAnchor(xanchorIn, x) ? 'center' : 'left';
    const yanchor = isBottomAnchor(yanchorIn, y) ? 'bottom' : isMiddleAnchor(yanchorIn, y) ? 'middle' : 'top';
    // get_legend_data.ts: one entry per `showlegend` trace
    const entries = inputs.filter(t => t.showlegend);
    const groups = legendGroups(entries, traceorder);
    // `showall`: "Hide all" / "Show all", last (a group of its own in a grouped legend)
    if (legend.showall && (togglesTraces(legendTargets(legend)) || !!opts.buttons?.toggles) && groups.length) {
        const all = showAllInput(entries.every(t => t.visible === 'legendonly'));
        if (grouped && groups.length > 1)
            groups.push([all]);
        else
            groups[groups.length - 1].push(all);
    }
    const font = {
        family: legend.font?.family ?? opts.font.family,
        size: legend.font?.size ?? opts.font.size,
        color: legend.font?.color ?? opts.font.color,
    };
    return {
        placement,
        poles: legend.poles ?? 'straight',
        minlanes: legend.minlanes ?? 0,
        orientation,
        x,
        y,
        xref: legend.xref ?? 'paper',
        yref: legend.yref ?? 'paper',
        xanchor,
        yanchor,
        grouped,
        font,
        bgcolor: legend.bgcolor ?? opts.paperBg,
        bordercolor: legend.bordercolor ?? opts.borderDefault,
        borderwidth: legend.borderwidth ?? 0,
        maxheight: legend.maxheight,
        overflow: legend.overflow ?? 'scroll',
        scrollstart: legend.scrollstart ?? 'start',
        entrywidth: legend.entrywidth,
        entrywidthmode: legend.entrywidthmode ?? 'pixels',
        itemwidth: legend.itemwidth ?? (placement === 'x' ? STRIP_ITEM_WIDTH : ITEM_WIDTH),
        buttons: opts.buttons?.count ? opts.buttons : null,
        itemtextgap: legend.itemtextgap,
        rows: legend.rows,
        tracegroupgap: legend.tracegroupgap ?? TRACE_GROUP_GAP,
        groups,
    };
}
/** plotly: lib/index.ts#constrain — with the bounds swapped (a legend bigger than the figure), `v`
 *  still lands between them. */
function constrain(v, lo, hi) {
    return lo > hi ? max(hi, min(lo, v)) : max(lo, min(hi, v));
}
/**
 * Lay the legend out against plot size `gs` (plotly draws it with the margins current at draw time;
 * see `layoutWithLegend`).
 */
export function layoutLegend(L, gs, size, autoexpand, measure, itemSize, 
/** `placement: 'x'`: an item's x, in px (absolute); `null`, none; `'off'`, off its axis's range (it's left out) */
at, 
/** `placement: 'x'`: the last layout's tiers and flips (`scene.legend.strip`), kept while they still work */
prior, 
/** `placement: 'x'`: the strip's height so far (`<SvgPlot>`'s), held: at least this many tiers tall, and
 *  (`poles: 'bent'`) its rows and band at least `minTiers` rows and `minBand` px tall, the band taking what the rows
 *  don't (the plot doesn't move) */
minTiers = 1, minBand = 0, 
/** `placement: 'x'`: the `strip` module's tiers; without it, a row */
strip) {
    const isVertical = L.orientation !== 'h';
    const isFraction = L.entrywidthmode === 'fraction';
    const bw = L.borderwidth;
    const bw2 = 2 * bw;
    const itemGap = ITEM_GAP;
    // (`legendButtons`: in the symbol's place, as wide as they are; not on custom items, nor on "Hide all")
    const B = itemSize ? null : L.buttons;
    const iw = B ? B.count * B.size + (B.count - 1) * LEGEND_BUTTON_GAP : L.itemwidth;
    const hasButtons = (t) => !!B && t.index !== SHOW_ALL_TRACE;
    const extent = (t) => hasButtons(t) ? itemGap + iw : symbolExtent(t, iw);
    /** An item's buttons, the first's left edge at `x0`, centered on `oy` */
    const buttonsAt = (t, x0, oy) => B && {
        xs: Array.from({ length: B.count }, (_, k) => x0 + k * (B.size + LEGEND_BUTTON_GAP)),
        y: oy - B.size / 2,
        size: B.size,
        color: poleGeometry(t, null, L.itemwidth).color,
    };
    /** Where an item's pole meets it: its first button's middle (flipped, its last's), from the buttons' foot */
    const poleOf = (t, custom) => B && !custom && hasButtons(t)
        ? { at: itemGap + B.size / 2, drawn: itemGap, end: itemGap + iw, top: B.size / 2, color: poleGeometry(t, null, L.itemwidth).color }
        : poleGeometry(t, custom, iw);
    // plotly's text position; with `itemtextgap`, each entry's text sits that far past its drawn symbol, and in
    // columns (vertical or grouped legends) at the farthest of them
    const textGap = iw + itemGap * 2;
    // (custom items: their box is the whole item)
    // ("Hide all" has no symbol: its text starts where symbols do, except in a column)
    const ownTextX = (t) => itemSize ? 0 : t.index === SHOW_ALL_TRACE ? itemGap : L.itemtextgap === undefined ? textGap : extent(t) + L.itemtextgap;
    const columnTextX = max(0, ...L.groups.flat().map(ownTextX));
    const textX = (t) => isVertical || L.grouped ? columnTextX : ownTextX(t);
    const endPad = 2 * (bw + itemGap);
    const isBelow = L.y < 0 || (L.y === 0 && L.yanchor === 'top');
    const isAbove = L.y > 1 || (L.y === 1 && L.yanchor === 'bottom');
    const useFullLayoutHeight = isBelow || isAbove || !isVertical;
    const maxheight = L.maxheight || (useFullLayoutHeight ? 0.5 : 1);
    const maxHeight = max(maxheight > 1 ? maxheight : maxheight * (useFullLayoutHeight ? size.height : gs.h), 30);
    // computeTextDimensions: a row is its text's height, plus the space plotly leaves (to at least 16px, + 3)
    const rowsIn = (font) => L.groups.map(g => g.map(t => {
        // ("Hide all" is text, in custom legends too)
        if (itemSize && t.index !== SHOW_ALL_TRACE) {
            const entry = legendEntry(t);
            const box = itemSize(entry);
            return { t, entry, lines: [], width: box.width, text: box.height, space: 0 };
        }
        const lines = splitLines(t.name);
        const width = max(0, ...lines.map(l => measureLine(l, font, measure).width));
        const text = font.size * LINE_SPACING * lines.length;
        // (buttons taller than the text make the row as tall)
        return { t, entry: null, lines, width, text, space: max(text, 16, B ? B.size : 0) + 3 - text };
    }));
    let font = L.font;
    let rowsAt = rowsIn(font);
    // `overflow: 'shrink'` (pltly's): a vertical legend taller than `maxheight` loses its rows' space, then its font
    // (not custom items': their size is theirs)
    let spacing = 1;
    if (L.overflow === 'shrink' && isVertical && !itemSize) {
        const all = rowsAt.flat();
        const gaps = L.grouped ? (rowsAt.length - 1) * L.tracegroupgap : 0;
        const room = floor(maxHeight) - endPad - gaps;
        // (less a hair, so the `ceil` below stays within it)
        const avail = room - 1e-6;
        const text = all.reduce((s, r) => s + r.text, 0);
        const space = all.reduce((s, r) => s + r.space, 0);
        if (text + space > room) {
            if (text <= avail)
                spacing = (avail - text) / space;
            else {
                spacing = 0;
                font = { ...L.font, size: max(min(L.font.size, LEGEND_SHRINK_MIN_FONT), L.font.size * avail / text) };
                rowsAt = rowsIn(font);
            }
        }
    }
    const fs = font.size;
    const lineHeight = fs * LINE_SPACING;
    const rows = rowsAt.map(g => g.map(({ space, text, ...r }) => ({ ...r, height: text + spacing * space })));
    const traceWidth = (r) => {
        const entry = L.entrywidth;
        if (isFraction)
            return legendMaxWidth * (entry ?? 0);
        return textX(r.t) + (entry || r.width);
    };
    const isLeftOf = L.x < 0 || (L.x === 0 && L.xanchor === 'right');
    const isRightOf = L.x > 1 || (L.x === 1 && L.xanchor === 'left');
    const hw = size.width / 2;
    // (pltly's `rows`, on a container-referenced legend: as far as the figure's edge from its anchor)
    const containerWidth = L.xanchor === 'left' ? size.width * (1 - L.x) : L.xanchor === 'right' ? size.width * L.x : 2 * size.width * min(L.x, 1 - L.x);
    const legendMaxWidth = max(L.rows && L.xref === 'container' ? containerWidth
        : isLeftOf ? ((isBelow || isAbove) && L.xanchor === 'left' ? gs.l + gs.w : hw)
            : isRightOf ? ((isBelow || isAbove) && L.xanchor === 'right' ? gs.r + gs.w : hw)
                : gs.w, 2 * textGap);
    /** An item at origin `(ox, oy)` (its left edge, its row's middle), its hit region `hitW` wide */
    const itemAt = (r, ox, oy, hitW) => {
        const t = r.t;
        return {
            trace: t.index,
            name: t.name,
            x: ox,
            y: oy,
            height: r.height,
            opacity: t.visible === 'legendonly' ? 0.5 : 1,
            symbolOpacity: t.opacity,
            text: { x: ox + textX(t), y: oy - lineHeight * ((r.lines.length - 1) / 2 - 0.3), lines: r.lines },
            ...r.entry || hasButtons(t) ? NO_SYMBOL : legendSymbol(t, ox, oy, undefined, iw),
            hit: { x: ox, y: oy - r.height / 2, width: hitW, height: r.height },
            custom: r.entry && { entry: r.entry, x: ox, y: oy - r.height / 2, width: r.width, height: r.height },
            pole: null,
            flipped: null,
            buttons: !r.entry && hasButtons(t) ? buttonsAt(t, ox + itemGap, oy) : null,
        };
    };
    /** The same, mirrored: its text from `ox`, its symbol at the right end (drawn where its unflipped one would be,
     *  mirrored) */
    const flippedAt = (r, ox, oy, w) => {
        const item = itemAt(r, ox, oy, w);
        if (r.entry)
            return { ...item, flipped: { edge: ox + w / 2 } };
        const t = r.t;
        const g = poleOf(t, null);
        const sx = ox + w - (g.drawn + extent(t));
        // (buttons mirrored too: the first at the end, on the pole)
        const b = hasButtons(t) && buttonsAt(t, sx + itemGap, oy);
        const symbol = b ? { buttons: { ...b, xs: [...b.xs].reverse() } } : legendSymbol(t, sx, oy, undefined, iw);
        return { ...item, ...symbol, text: { ...item.text, x: ox }, flipped: { edge: (ox + r.width + sx + g.drawn) / 2 } };
    };
    if (L.placement === 'x' && strip) {
        // (an item whose x is off the range, zoomed in, is left out: anywhere else, it would seem to stand over an x it
        // doesn't)
        const xOf = new Map(rows.flat().map(r => [r, r.t.index === SHOW_ALL_TRACE ? null : at?.(r.t) ?? null]));
        const all = rows.flat().filter(r => xOf.get(r) !== 'off');
        // (by name; items of one name in order)
        const unused = [...prior ?? []];
        const priorOf = all.map(r => {
            const k = unused.findIndex(p => p.name === r.t.name);
            return k < 0 ? undefined : unused.splice(k, 1)[0];
        });
        const stripItems = all.map(r => ({
            width: traceWidth(r),
            x: xOf.get(r),
            pole: poleOf(r.t, r.entry ? { width: r.width, height: r.height } : null),
        }));
        const bounds = {
            lo: bw,
            hi: size.width - bw,
            gap: 2 * itemGap,
            start: L.xref === 'paper' ? gs.l + gs.w * L.x : size.width * L.x,
            fromRight: L.xanchor === 'right',
        };
        const rowH = max(0, ...rows.flat().map(r => r.height));
        const held = minTiers * rowH + minBand;
        const bent = L.poles === 'bent' ? strip.stripBent(stripItems, bounds, rowH, prior && priorOf, held, L.minlanes) : null;
        const placed = bent?.slots ?? strip.stripTiers(stripItems, bounds, prior && priorOf);
        const rowsUsed = max(1, ...placed.map(s => s.tier + 1));
        // (`poles: 'bent'`: the band their runs go across in, between the rows and the plot: as tall as they need, and
        // the held height's rows, or the band, are as many as fit with that)
        const tall = bent ? max(held, rowsUsed * rowH + bent.band) : 0;
        const tiers = bent ? max(rowsUsed, min(minTiers, floor((tall - bent.band) / rowH + 1e-6))) : max(minTiers, rowsUsed);
        const band = bent ? tall - tiers * rowH : 0;
        const height = ceil(tiers * rowH + 2 * bw + itemGap + band + POLE_PAD);
        const ly = gs.t - height;
        const bandTop = gs.t - POLE_PAD - band;
        // (in the order of the x's they stand over, however they flip: the keys step through them so; one with none, by
        // where it starts; over one x, the legend's order, not their tiers, which hold over from earlier layouts)
        const items = placed.map((s, i) => ({ s, r: all[i] }))
            .sort((a, b) => (a.s.bend?.to ?? a.s.pole ?? a.s.left) - (b.s.bend?.to ?? b.s.pole ?? b.s.left))
            .map(({ s, r }) => {
            const oy = ly + bw + itemGap + (tiers - 1 - s.tier + 0.5) * rowH;
            const item = (s.flip ? flippedAt : itemAt)(r, s.left, oy, s.right - s.left);
            const bend = s.bend && { x: s.bend.to, y: bandTop + s.bend.y };
            return s.pole === null ? item : { ...item, pole: { x: s.pole, y1: oy + s.poleTop, y2: gs.t, color: s.poleColor, ...bend && { bend } } };
        });
        const lx = placed.length ? min(...placed.map(s => s.left)) - bw - itemGap : gs.l;
        const width = placed.length ? max(...placed.map(s => s.right)) + bw + itemGap - lx : 0;
        const scene = {
            x: lx,
            y: ly,
            width,
            height,
            bg: { x: lx + bw / 2, y: ly + bw / 2, width: width - bw, height: height - POLE_PAD - band - bw, fill: L.bgcolor, stroke: L.bordercolor, strokeWidth: bw },
            font,
            items,
            scroll: null,
            strip: placed.flatMap((s, i) => s.pole === null ? [] : [{ name: all[i].t.name, tier: s.tier, flip: s.flip }]),
            tiers,
            ...bent && { band },
        };
        return { scene, push: autoexpand ? { x: 0.5, y: 1, l: 0, r: 0, t: height, b: 0 } : null, reserved: null };
    }
    // Item translates, relative to the legend origin (group translate folded in)
    const pos = new Map();
    let width = 0;
    let height = 0;
    let toggleRectWidth = 0;
    const groupWidths = new Map();
    /** With `rows`: each item's hit width, to the next item in its row. */
    const rowHits = new Map();
    if (isVertical) {
        rows.forEach((g, gi) => {
            const gy = L.grouped ? gi * L.tracegroupgap : 0;
            for (const r of g) {
                pos.set(r, [bw, gy + bw + height + r.height / 2 + itemGap]);
                height += r.height;
                width = max(width, r.width);
            }
        });
        toggleRectWidth = columnTextX + width;
        width += itemGap + columnTextX + bw2;
        height += endPad;
        if (L.grouped)
            height += (rows.length - 1) * L.tracegroupgap;
    }
    else if (L.grouped) {
        let maxRowWidth = 0;
        let maxGroupHeightInRow = 0;
        let groupOffsetX = 0;
        let groupOffsetY = 0;
        for (const g of rows) {
            let maxWidthInGroup = 0;
            let offsetY = 0;
            const local = [];
            for (const r of g) {
                local.push([r, bw + itemGap + r.height / 2 + offsetY]);
                offsetY += r.height;
                maxWidthInGroup = max(maxWidthInGroup, traceWidth(r));
                groupWidths.set(r.t.legendgroup, maxWidthInGroup);
            }
            const next = maxWidthInGroup + itemGap;
            if (groupOffsetX > 0 && next + bw + groupOffsetX > legendMaxWidth) {
                maxRowWidth = max(maxRowWidth, groupOffsetX);
                groupOffsetX = 0;
                groupOffsetY += maxGroupHeightInRow + L.tracegroupgap;
                maxGroupHeightInRow = offsetY;
            }
            else {
                maxGroupHeightInRow = max(maxGroupHeightInRow, offsetY);
            }
            for (const [r, ly] of local)
                pos.set(r, [groupOffsetX, groupOffsetY + ly]);
            groupOffsetX += next;
        }
        width = max(maxRowWidth, groupOffsetX) + bw;
        height = groupOffsetY + maxGroupHeightInRow + endPad;
    }
    else if (L.rows && !isFraction) {
        // pltly's `rows`: plotly's count per row (fixed `maxItemWidth + itemGap` columns, or one row when all fit),
        // spread evenly over the rows; `'fill'` justifies each row to the legend's width
        const all = rows.flat();
        const widths = all.map(traceWidth);
        const maxItemWidth = max(0, ...widths);
        const pitch = maxItemWidth + itemGap;
        const combined = widths.reduce((a, b) => a + b, 0);
        const oneRow = combined + bw2 + (all.length - 1) * itemGap < legendMaxWidth;
        let perRow = all.length;
        if (!oneRow) {
            perRow = 1;
            while ((perRow + 1) * pitch + bw - itemGap < legendMaxWidth)
                perRow++;
        }
        const nRows = ceil(all.length / perRow);
        const counts = Array.from({ length: nRows }, (_, k) => floor(all.length / nRows) + (k < all.length % nRows ? 1 : 0));
        const fill = L.rows === 'fill';
        const innerWidth = legendMaxWidth - bw2 - itemGap;
        let start = 0;
        let maxRowWidth = 0;
        for (const count of counts) {
            const row = all.slice(start, start + count);
            const rowWidths = widths.slice(start, start + count);
            start += count;
            const gap = fill && count > 1 ? (innerWidth - rowWidths.reduce((a, b) => a + b, 0)) / (count - 1) : itemGap;
            let x = 0;
            row.forEach((r, j) => {
                pos.set(r, [bw + x, bw + height + r.height / 2 + itemGap]);
                const next = fill || oneRow ? rowWidths[j] + gap : pitch;
                // (to the next item; the last, `itemGap` past its own width)
                rowHits.set(r, j < count - 1 ? next : rowWidths[j] + itemGap);
                if (j === count - 1)
                    maxRowWidth = max(maxRowWidth, x + rowWidths[j] + itemGap);
                x += next;
            });
            height += max(0, ...row.map(r => r.height));
        }
        width = fill ? legendMaxWidth : maxRowWidth + bw2;
        height += endPad;
    }
    else {
        const all = rows.flat();
        let maxItemWidth = 0;
        let combined = 0;
        for (const r of all) {
            const w = traceWidth(r);
            maxItemWidth = max(maxItemWidth, w);
            combined += w;
        }
        const oneRow = combined + bw2 + (all.length - 1) * itemGap < legendMaxWidth;
        let maxItemHeightInRow = 0;
        let offsetX = 0;
        let offsetY = 0;
        let rowWidth = 0;
        let maxRowWidth = 0;
        for (const r of all) {
            const w = traceWidth(r);
            let next = oneRow ? w : maxItemWidth;
            if (!isFraction)
                next += itemGap;
            if (next + bw + offsetX - itemGap >= legendMaxWidth) {
                maxRowWidth = max(maxRowWidth, rowWidth);
                offsetX = 0;
                offsetY += maxItemHeightInRow;
                height += maxItemHeightInRow;
                maxItemHeightInRow = 0;
            }
            pos.set(r, [bw + offsetX, bw + offsetY + r.height / 2 + itemGap]);
            rowWidth = offsetX + w + itemGap;
            offsetX += next;
            maxItemHeightInRow = max(maxItemHeightInRow, r.height);
        }
        if (oneRow) {
            width = offsetX + bw2;
            height = maxItemHeightInRow + endPad;
        }
        else {
            width = max(maxRowWidth, rowWidth) + bw2;
            height += maxItemHeightInRow + endPad;
        }
    }
    width = ceil(max(width, 2 * (bw + TITLE_PAD)));
    height = ceil(max(height, 2 * (bw + itemGap)));
    const effHeight = min(height, maxHeight);
    // drawOne: anchoring (paper or container x/y), the autoexpand constraint (paper refs only)
    const paperX = L.xref === 'paper';
    const paperY = L.yref === 'paper';
    let lx = (paperX ? gs.l + gs.w * L.x : size.width * L.x) - FROM_TL[L.xanchor] * width;
    let ly = (paperY ? gs.t + gs.h * (1 - L.y) : size.height * (1 - L.y)) - FROM_TL[L.yanchor] * effHeight;
    // (expandMargin reserves from the unconstrained position)
    const reservable = { r: size.width - lx, l: lx + width, b: size.height - ly, t: ly + effHeight };
    if (autoexpand) {
        if (paperX)
            lx = constrain(lx, 0, size.width - width);
        if (paperY)
            ly = constrain(ly, 0, size.height - effHeight);
    }
    // setupTraceToggle / computeLegendDimensions toggle rects
    const items = [];
    for (const g of rows) {
        for (const r of g) {
            const [px, py] = pos.get(r);
            const t = r.t;
            let hitW = rowHits.get(r) ?? (toggleRectWidth || (L.grouped && t.legendgroup !== '' && groupWidths.has(t.legendgroup) ? groupWidths.get(t.legendgroup) : traceWidth(r)));
            if (!isVertical && !isFraction && !rowHits.has(r))
                hitW += itemGap;
            items.push(itemAt(r, lx + px, ly + py, hitW));
        }
    }
    const scene = {
        x: lx,
        y: ly,
        width,
        height: effHeight,
        bg: { x: lx + bw / 2, y: ly + bw / 2, width: width - bw, height: effHeight - bw, fill: L.bgcolor, stroke: L.bordercolor, strokeWidth: bw },
        font,
        items,
        scroll: null,
    };
    if (height > maxHeight) {
        // (the scrollbar is drawn past the legend's width, which the margins don't make room for)
        scene.bg.width = width - bw2 + SCROLLBAR_WIDTH + SCROLLBAR_MARGIN;
        const barHeight = max(SCROLLBAR_MIN_HEIGHT, effHeight * effHeight / height);
        scene.scroll = {
            max: height - effHeight,
            clip: { x: lx + bw, y: ly + bw, width: scene.bg.width, height: effHeight - bw2 },
            bar: { x: lx + width, y: ly + SCROLLBAR_MARGIN, width: SCROLLBAR_WIDTH, height: barHeight },
            barMax: effHeight - barHeight - 2 * SCROLLBAR_MARGIN,
            startAtEnd: L.scrollstart === 'end',
        };
    }
    // expandMargin: paper x and y push; otherwise the legend reserves one side, by its container-referenced position
    if (paperX && paperY) {
        const push = {
            x: L.x,
            y: L.y,
            l: width * FROM_TL[L.xanchor],
            r: width * FROM_BR[L.xanchor],
            b: effHeight * FROM_BR[L.yanchor],
            t: effHeight * FROM_TL[L.yanchor],
        };
        return { scene, push, reserved: null };
    }
    const sideY = L.y < 0.5 ? 'b' : 't';
    const sideX = L.x < 0.5 ? 'l' : 'r';
    const side = paperX ? sideY : paperY ? sideX : isVertical ? sideX : sideY;
    return { scene, push: null, reserved: { [side]: reservable[side] } };
}
/** `placement: 'x'`: px below the strip's lowest tier, for the poles; a custom item's pole, from its left edge */
const POLE_PAD = 6;
const POLE_INSET = 8;
export function poleGeometry(t, custom, iw) {
    const color = t.lineColor || t.markerColor || t.barColor;
    if (custom) {
        const at = min(POLE_INSET, custom.width / 2);
        return { at, drawn: 0, end: at, top: custom.height / 2, color };
    }
    const s = legendSymbol(t, 0, 0, undefined, iw);
    const end = symbolExtent(t, iw);
    if (s.line)
        return { at: s.line.x1, drawn: min(s.line.x1, s.fill?.x ?? s.line.x1), end, top: s.line.y, color: s.line.color };
    if (s.fill)
        return { at: s.fill.x, drawn: s.fill.x, end, top: s.fill.y + s.fill.height, color: s.fill.color };
    if (s.marker) {
        const { x, r, color: fill, lineColor, lineWidth } = s.marker;
        const clear = (parseColor(fill)?.a ?? 1) === 0;
        return { at: x, drawn: x - r - lineWidth / 2, end, top: r + lineWidth / 2, color: clear && lineWidth ? lineColor : fill };
    }
    if (s.bar)
        return { at: s.bar.x + s.bar.width / 2, drawn: s.bar.x, end, top: s.bar.y + s.bar.height, color: s.bar.fill };
    if (s.sample)
        return { at: s.sample.x, drawn: s.sample.x - TEXT_SAMPLE_SIZE / 2, end, top: TEXT_SAMPLE_SIZE / 2, color: s.sample.font.color };
    return { at: ITEM_GAP, drawn: ITEM_GAP, end, top: 0, color };
}
/**
 * A legend item's symbol, at item origin `(ox, oy)` (the row's left edge, vertical center).
 * plotly: legend/style.ts — line `M5,0h30` (width capped at 10), fill `M5,0h30v6h-30z` under it (both raised 2px
 * without markers, the fill 3px without a line too), marker at `(itemwidth + textgap) / 2` (size clamped to 2–16,
 * opacity at least 0.2), bar square `M6,6H-6V-6H6Z` (outline capped at 5). `barColor` overrides the bar fill (unified
 * hover uses the hovered bar's color).
 */
const NO_SYMBOL = { fill: null, line: null, marker: null, bar: null, sample: null };
/** plotly: legend/style.ts#stylePoints — the "Aa" sample's font size. */
const TEXT_SAMPLE_SIZE = 10;
export function legendSymbol(t, ox, oy, barColor, iw = ITEM_WIDTH) {
    const centerX = (iw + ITEM_GAP * 2) / 2;
    const lw = min(t.lineWidth, MAX_LINE_WIDTH);
    const barLw = t.barLineWidth > 0 ? min(t.barLineWidth, MAX_MARKER_LINE_WIDTH) : 0;
    const scatterFill = t.kind === 'scatter' ? t.fill : null;
    const y0 = oy + (t.hasMarkers || !scatterFill ? 0 : t.hasLines ? -2 : -3);
    const side = barSide(iw);
    return {
        fill: scatterFill ? { x: ox + 5, y: y0, width: iw, height: 6, color: scatterFill } : null,
        line: t.kind === 'scatter' && t.hasLines
            ? { x1: ox + 5, x2: ox + 5 + iw, y: y0, color: t.lineColor, width: lw, dasharray: dashStyle(t.dash, lw) }
            : null,
        marker: t.kind === 'scatter' && t.hasMarkers
            ? { x: ox + centerX, y: oy, r: markerRadius(t, iw), symbol: t.markerSymbol, color: t.markerColor, opacity: max(t.markerOpacity, 0.2), lineColor: t.markerLineColor, lineWidth: min(t.markerLineWidth, MAX_MARKER_LINE_WIDTH) }
            : null,
        bar: t.kind === 'bar'
            ? { x: ox + centerX - side / 2, y: oy - side / 2, width: side, height: side, fill: barColor ?? t.barColor, pattern: t.barPattern && { ...t.barPattern, x: ox + centerX, y: oy }, stroke: barLw ? t.barLineColor : null, strokeWidth: barLw }
            : null,
        sample: t.kind === 'scatter' && t.textSample && !t.hasMarkers && !t.hasLines && !scatterFill ? textSample(t.textSample, ox + centerX, oy) : null,
    };
}
/** plotly's bar square (12px), narrowed to fit a narrower slot. */
const barSide = (iw) => min(BAR_SQUARE, iw);
/** plotly: the marker's size bounded to 2–16 (and here to the slot), halved. */
const markerRadius = (t, iw) => max(min(max(t.markerSize, 2), MAX_MARKER_SIZE, iw) / 2, 1);
/** How far right of the item's origin its symbol is drawn: a line or fill's slot end, else a marker or bar square's
 *  right edge (its outline included). */
function symbolExtent(t, iw) {
    const slotEnd = 5 + iw;
    const centerX = (iw + ITEM_GAP * 2) / 2;
    if (t.kind === 'bar')
        return centerX + barSide(iw) / 2 + (t.barLineWidth > 0 ? min(t.barLineWidth, MAX_MARKER_LINE_WIDTH) / 2 : 0);
    if (t.hasLines || t.fill || !t.hasMarkers)
        return slotEnd;
    return centerX + markerRadius(t, iw) + min(t.markerLineWidth, MAX_MARKER_LINE_WIDTH) / 2;
}
function textSample({ position, color, family, shadow }, x, y) {
    const { dx, dy, anchor } = pointTextOffset(position, TEXT_SAMPLE_SIZE, 0, 1);
    const s = textShadow(shadow, color);
    return { x: x + dx, y: y + dy, anchor, lines: ['Aa'], font: s ? { family, size: TEXT_SAMPLE_SIZE, color, shadow: s } : { family, size: TEXT_SAMPLE_SIZE, color } };
}
/** The `trace` of the legend's "Hide all" / "Show all" entry (`legend.showall`) */
export const SHOW_ALL_TRACE = -1;
/** A shape's legend item's `trace` (`layout.shapes[i].showlegend`): below `SHOW_ALL_TRACE`, so never a trace's */
export const shapeItemTrace = (i) => -2 - i;
/** The shape an item is (its index in `layout.shapes`), if it's a shape's */
export const itemShape = (trace) => trace <= -2 ? -2 - trace : null;
/** A shape's legend item (plotly's): a line shape's line, else a square in its fill, outlined in its line (plotly
 *  draws a path's as a hexagon) */
export function shapeLegendInput(s, i, dfltLineColor) {
    if (!s.showlegend || s.visible === false)
        return null;
    const color = s.line?.color ?? dfltLineColor;
    const width = s.line?.width ?? 2;
    const own = { name: s.name ?? `shape ${i}`, visible: s.visible, showlegend: true, legendgroup: s.legendgroup, legendrank: s.legendrank, opacity: s.opacity };
    const input = legendInput(own, shapeItemTrace(i), (s.type ?? (s.path ? 'path' : 'rect')) === 'line'
        ? { kind: 'scatter', hasLines: true, lineColor: color, lineWidth: width, dash: s.line?.dash ?? 'solid' }
        : { kind: 'scatter', hasMarkers: true, markerColor: s.fillcolor ?? 'rgba(0,0,0,0)', markerSize: 12, markerLineColor: color, markerLineWidth: width, markerSymbol: 'square' });
    return input && { ...input, at: s.legendx === undefined || s.legendx === null ? null : { axis: s.xref ?? 'x', x: s.legendx } };
}
/** The legend items of `layout.shapes` */
export const shapeLegendInputs = (shapes, dfltLineColor) => (shapes ?? []).flatMap((s, i) => shapeLegendInput(s, i, dfltLineColor) ?? []);
/** "Show all" when every trace is hidden, else "Hide all": text, no symbol */
function showAllInput(allHidden) {
    return {
        index: SHOW_ALL_TRACE, name: allHidden ? 'Show all' : 'Hide all', visible: true, showlegend: true, legendgroup: '', legendrank: Infinity,
        opacity: 1, kind: 'scatter', hasLines: false, hasMarkers: false, lineColor: '', lineWidth: 0, dash: 'solid', markerColor: '', markerSize: 0,
        markerOpacity: 1, markerLineColor: '', markerLineWidth: 0, markerSymbol: 'circle', textSample: null, fill: null, fillsToNext: false,
        barColor: '', barPattern: null, barLineColor: '', barLineWidth: 0, at: null,
    };
}
/** The legend symbol/visibility inputs for a trace (plotly `supplyDefaults` subset). */
export function legendInput(t, index, r) {
    if (t.visible === false)
        return null;
    const firstColor = (c) => (Array.isArray(c) ? c[0] : c) ?? '';
    return {
        index,
        name: traceName(t.name, index),
        visible: t.visible === 'legendonly' ? 'legendonly' : true,
        showlegend: t.showlegend ?? true,
        legendgroup: t.legendgroup ?? '',
        legendrank: t.legendrank ?? 1000,
        opacity: t.opacity ?? 1,
        kind: r.kind,
        hasLines: !!r.hasLines,
        hasMarkers: !!r.hasMarkers,
        lineColor: r.lineColor ?? '',
        lineWidth: r.lineWidth ?? 0,
        dash: r.dash ?? 'solid',
        markerColor: r.markerColor ?? '',
        markerSize: r.markerSize ?? 6,
        markerOpacity: r.markerOpacity ?? 1,
        markerLineColor: r.markerLineColor ?? '',
        markerLineWidth: r.markerLineWidth ?? 0,
        markerSymbol: r.markerSymbol ?? 'circle',
        textSample: r.textSample ?? null,
        fill: r.fill ?? null,
        fillsToNext: !!r.fillsToNext,
        barColor: firstColor(r.color),
        barPattern: patternScene(r.pattern, 0, r.color ?? '', { x: 0, y: 0 }, { legend: true }),
        barLineColor: r.barLineColor ?? '',
        barLineWidth: r.barLineWidth ?? 0,
        at: t.legendx === undefined || t.legendx === null ? null : { axis: t.xaxis ?? 'x', x: t.legendx },
    };
}
