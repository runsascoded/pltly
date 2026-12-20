import type { LegendScene } from './legend.js';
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
export declare function LegendLayer({ legend, opts }: {
    legend: LegendScene;
    opts?: LegendRenderOpts;
}): import("react/jsx-runtime").JSX.Element;
