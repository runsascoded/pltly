/** Renders the legend, and scrolls it when it's taller than `maxheight`. */
import { type ReactNode } from 'react';
import { type LegendEntry, type LegendItemScene, type LegendItemSize, type LegendScene } from './legend.js';
import type { LegendTarget } from '../interaction/legend-targets.js';
import type { LegendButtonState } from './legendButtons.js';
import { type MarkerSymbol } from './symbols.js';
/** Legend item event hooks (interaction lives in `<SvgPlot>`; `SceneSvg` only forwards). `target`: the part under
 *  the pointer, with `split` (else `'label'`, for the whole item); "Hide all" (`SHOW_ALL_TRACE`) is a label. A
 *  button (`legendButtons`) is a `'swatch'`, and `button` its index. */
export interface LegendItemHandlers {
    onMouseOver?: (trace: number, target: LegendTarget, button?: number) => void;
    onMouseOut?: (trace: number, target: LegendTarget, button?: number) => void;
    onClick?: (trace: number, target: LegendTarget, button?: number) => void;
    onDoubleClick?: (trace: number) => void;
}
/** `legendButtons`, drawn: each item's buttons (`LegendItemScene.buttons`), by their index */
export interface LegendButtonsRender {
    /** Its key (`data-button`) */
    key: (k: number) => string;
    icon: (trace: number, k: number, state: LegendButtonState) => ReactNode;
    /** `aria-pressed`, and the icon's state */
    pressed: (trace: number, k: number) => boolean;
    /** `aria-label` */
    label: (trace: number, k: number) => string;
    /** `aria-description` (its tip) */
    description?: (trace: number, k: number) => string | undefined;
}
/** A custom legend item's interaction state. */
export interface LegendItemState {
    /** The pointer is over the item. */
    hovered: boolean;
    /** Clicked (pinned / soloed). */
    pinned: boolean;
    /** The plot's active trace (pinned, else hovered, else another plot's), so it's highlighted. */
    active: boolean;
    /** Another trace is active, so this one is faded. */
    dimmed: boolean;
}
/** Custom legend items: `size` gives each entry's box (layout reserves it, in place of plotly's symbol and text),
 *  and `render` draws it, with `(0, 0)` the box's top-left. pltly keeps the item's hover, click / pin and drag. */
export interface LegendItemRenderer {
    size: LegendItemSize;
    render: (entry: LegendEntry, state: LegendItemState) => ReactNode;
}
export interface LegendRenderOpts {
    handlers?: LegendItemHandlers;
    /** Font weight per trace index (e.g. the pinned trace bold). */
    fontWeight?: (trace: number) => string | number | undefined;
    /** Whether a trace's item is pinned: its `<g>` gets `pltly-legend-item--pinned`, and (`pinBox`) a box behind it. */
    pinned?: (trace: number) => boolean;
    /** A pinned item (not a custom one, which draws its own) gets a box behind it, `pltly-legend-pin`: its hit area,
     *  tinted with the legend's text color. */
    pinBox?: boolean;
    /** Draws custom items (`LegendItemScene.custom`); without it, they're left empty. */
    renderItem?: LegendItemRenderer['render'];
    /** Each custom item's state, by trace index. */
    itemState?: (trace: number) => LegendItemState;
    /** A hit region for the swatch and one for the label (`.pltly-legend-swatch-hit`, `.pltly-legend-label-hit`), in
     *  place of the item's one, so handlers get the part (`legend.swatch` / `legend.label`). Custom items keep one. */
    split?: boolean;
    /** Whether a trace's swatch is drawn hollow (toggled off, `legend.swatch.click: 'toggle'`) */
    hollow?: (trace: number) => boolean;
    /** What an item's button says (the keyboard's): `pressed` (`aria-pressed`), and `hidden` when that doesn't say so
     *  (its name then ends ", hidden"). Default: pressed when pinned */
    aria?: (trace: number) => {
        pressed?: boolean;
        hidden?: boolean;
    };
    /** An item's `aria-description` (its parts' tips) */
    description?: (trace: number) => string | undefined;
    /** Whether a click on a part does something (built in, or a button's): with the pointer over it (a finger: while it's
     *  down), its hit region is tinted, the legend's text color at 0.14, so it shows which part a click would hit.
     *  Custom items show their own. Any hovered region has `pltly-legend-hit--hover`, for an app's own style. */
    clickable?: (trace: number, target: LegendTarget, button?: number) => boolean;
    /** `legendButtons`: each a part with its own hit region (`.pltly-legend-button-hit`), and focus stop, in place of the
     *  swatch's; the item a group of them */
    buttons?: LegendButtonsRender;
}
/** A hit region's least height on a touch screen (a coarse pointer), px */
export declare const TOUCH_HIT = 24;
/** A marker: a `<circle>`, or the symbol's path (`symbolPath`) at the point. */
export declare function MarkerShape({ symbol, x, y, r, fill, opacity, stroke, strokeWidth, className }: {
    symbol: MarkerSymbol;
    x: number;
    y: number;
    r: number;
    fill: string;
    opacity: number;
    stroke: string;
    strokeWidth: number;
    className?: string;
}): import("react/jsx-runtime").JSX.Element;
/** A legend item's symbol, drawn as plotly layers it: fill, line, bar, marker, "Aa" (also in the unified hover box).
 *  `hollow` (a trace toggled off): outlines in its colors, a line dotted. */
export declare function SymbolShapes({ symbol, hollow }: {
    symbol: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>;
    hollow?: boolean;
}): import("react/jsx-runtime").JSX.Element;
export declare function LegendLayer({ legend, opts }: {
    legend: LegendScene;
    opts?: LegendRenderOpts;
}): import("react/jsx-runtime").JSX.Element;
