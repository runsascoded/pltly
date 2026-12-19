import type { PlotProps } from './Plot';
/** `<Plot>` props with no SVG-backend implementation yet (any value throws). */
export declare const SVG_UNSUPPORTED_PROPS: readonly ["highlight", "brush", "onBrushChange", "linkedTraces", "onClickAnnotation", "onHoverAnnotation", "onUnhoverAnnotation", "onRelayout", "onDoubleClick", "onTraceReorder", "onLegendClick", "onLegendDoubleClick", "onInitialized", "onUpdate", "onAfterPlot"];
/** Throw `UnsupportedFeatureError` for props the SVG backend can't honor. */
export declare function checkSvgProps(props: PlotProps, provider?: {
    legendLetterSpacing?: number | 'auto';
}): void;
export declare function SvgBackendPlot(props: PlotProps): import("react/jsx-runtime").JSX.Element;
