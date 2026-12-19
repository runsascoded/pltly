import type { Scene } from './scene';
import type { MeasureText } from './legend';
import type { Trace } from './schema';
import { type PlacedEventPoint } from './hover';
/** plotly `plotly_hover` / `plotly_unhover` event data (the fields consumers read). */
export interface HoverEvent {
    points: PlacedEventPoint[];
    event?: Event;
    /** Pointer position in data space (linear; ms on date axes), plotly `xvals` / `yvals`. */
    xvals?: number[];
    yvals?: number[];
}
export interface HoverLayerProps {
    scene: Scene;
    /** The caller's traces (`points[i].data` refers to these, not to styled copies). */
    data: readonly Trace[];
    measureText?: MeasureText;
    onHover?: (e: HoverEvent) => void;
    onUnhover?: (e: HoverEvent) => void;
    /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
    onClick?: (e: HoverEvent) => void;
    /** Keep the hover through outside taps and drags (`<Plot disableHoverDismiss>`). */
    disableDismiss?: boolean;
}
export declare function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss }: HoverLayerProps): import("react/jsx-runtime").JSX.Element;
