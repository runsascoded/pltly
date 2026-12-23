import type { LegendItemScene, LegendScene } from './legend.js';
import { type MarkerSymbol } from './symbols.js';
/** Legend item event hooks (interaction lives in `<SvgPlot>`; `SceneSvg` only forwards). */
export interface LegendItemHandlers {
    onMouseOver?: (trace: number) => void;
    onMouseOut?: (trace: number) => void;
    onClick?: (trace: number) => void;
    onDoubleClick?: (trace: number) => void;
}
export interface LegendRenderOpts {
    handlers?: LegendItemHandlers;
    /** Font weight per trace index (e.g. the pinned trace bold). */
    fontWeight?: (trace: number) => string | number | undefined;
}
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
/** A legend item's symbol, drawn as plotly layers it: fill, line, bar, marker, "Aa" (also in the unified hover box). */
export declare function SymbolShapes({ symbol: { fill, line, marker, bar, sample } }: {
    symbol: Pick<LegendItemScene, 'fill' | 'line' | 'marker' | 'bar' | 'sample'>;
}): import("react/jsx-runtime").JSX.Element;
export declare function LegendLayer({ legend, opts }: {
    legend: LegendScene;
    opts?: LegendRenderOpts;
}): import("react/jsx-runtime").JSX.Element;
