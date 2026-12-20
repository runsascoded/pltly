/**
 * `<SvgPlot>`: renders a `Scene` (see `scene.ts`) as plain SVG, with pltly's legend interactions
 * (hover highlight, click to pin/solo, outside-click dismiss) from the shared interaction core
 * (`src/interaction/`), the same state machine `<Plot>` runs over plotly. Fade/solo styling is
 * declarative: `fadeTargets` overrides are merged into the data before layout, so every state
 * change is one React render (one paint), with no imperative restyles.
 *
 * Size comes from `width`/`height` props, else `layout.width`/`layout.height`, else the container
 * (`ResizeObserver`; height falls back to plotly's default 450 if the container has none).
 *
 * Theming: colors the layout leaves unset render as `var(--pltly-*, <plotly default>)` (see
 * `THEME_VARS`), so e.g. `.dark { --pltly-text: #ddd; --pltly-grid: #333 }` re-themes without a
 * relayout.
 */
import { type CSSProperties, type ReactNode } from 'react';
import { type AxisId, type Layout, type Trace } from './schema';
import { type Scene } from './scene';
import type { MeasureText } from './legend';
import { type StyleFn } from '../interaction/fade';
import { type AnnotationHandlers, type AnnotationLayerProps } from './AnnotationLayer';
import { type HoverEvent } from './HoverLayer';
/** Legend interaction props, with `<Plot>`'s semantics (see `PlotProps`). */
export interface SvgInteractionProps {
    /** Disable legend hover highlight. */
    disableLegendHover?: boolean;
    /** Disable click-to-pin/solo. */
    disableSoloTrace?: boolean;
    /** Disable outside-click/tap dismiss of the pin (`[data-pltly-keep-pin]` opts regions out). */
    disableSoloDismiss?: boolean;
    /** `'fade'` (default): restyle inactive traces; `'hide'`: `visible: 'legendonly'` + y autorange. */
    soloMode?: 'fade' | 'hide';
    /** Trace names that take part in legend interaction (default: every named trace). */
    traceNames?: string[];
    /** Controlled pin; pair with `onSoloTraceChange`. */
    soloTrace?: string | null;
    onSoloTraceChange?: (name: string | null) => void;
    /** Another plot's active trace; fills in when there's no local hover/pin. */
    externalActiveTrace?: string | null;
    /** The local active trace (`pinned ?? hovered`) changed. */
    onActiveTraceChange?: (name: string | null) => void;
    onHoverTraceChange?: (name: string | null) => void;
    /** Pin reset by outside click / legend double-click. */
    onResetSolo?: () => void;
    /** Inactive-trace opacity when `inactiveStyle` is absent (default 0.3). */
    fadeOpacity?: number;
    /** Overrides for the active trace (nested plotly attrs, e.g. `{ line: { width: 5 } }`). */
    activeStyle?: StyleFn;
    /** Overrides for inactive traces while one is active (default `{ opacity: fadeOpacity ?? 0.3 }`). */
    inactiveStyle?: StyleFn;
    /** Font weight of the pinned trace's legend text (default 600; `'normal'` disables). */
    boldWeight?: number | 'bold' | 'normal';
    /** With two y axes, fade the labels, title and gridlines of the one the active trace isn't on. */
    fadeInactiveAxis?: boolean;
}
export interface SvgPlotProps extends SvgInteractionProps, AnnotationHandlers {
    data: readonly Trace[];
    layout?: Layout;
    width?: number;
    height?: number;
    /** Default `true`: unsupported attributes throw `UnsupportedFeatureError`. `false`: warn + ignore. */
    strict?: boolean;
    className?: string;
    style?: CSSProperties;
    /** Legend text measurement (default: canvas `measureText`). */
    measureText?: MeasureText;
    /** Receives each laid-out `Scene` after it renders (debugging / tests). */
    onScene?: (scene: Scene) => void;
    /** plotly `plotly_hover`: the hovered points changed (`points[i].curveNumber/pointNumber/x/y/data/customdata`). */
    onHover?: (e: HoverEvent) => void;
    /** plotly `plotly_unhover`: the previously hovered points. */
    onUnhover?: (e: HoverEvent) => void;
    /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
    onClick?: (e: HoverEvent) => void;
    /** Keep hover labels through outside taps/clicks and drags. */
    disableHoverDismiss?: boolean;
}
export declare function SvgPlot({ data, layout, width, height, strict, className, style, measureText, onScene, onHover, onUnhover, onClick, onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation, disableHoverDismiss, disableLegendHover, disableSoloTrace, disableSoloDismiss, soloMode, traceNames, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onActiveTraceChange, onHoverTraceChange, onResetSolo, fadeOpacity, activeStyle, inactiveStyle, boldWeight, fadeInactiveAxis, }: SvgPlotProps): import("react/jsx-runtime").JSX.Element;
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
/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks).
 */
export declare const SceneSvg: import("react").NamedExoticComponent<{
    scene: Scene;
    legend?: LegendRenderOpts;
    fadedAxis?: AxisId | null;
    annotations?: Omit<AnnotationLayerProps, "annotations">;
    overlay?: ReactNode;
}>;
