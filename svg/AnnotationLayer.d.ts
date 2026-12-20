import { type AnnotationScene } from './annotations.js';
import type { AnnotationLayout } from './schema.js';
/** plotly `plotly_clickannotation` / `plotly_hoverannotation` / `plotly_unhoverannotation` data. */
export interface AnnotationEvent {
    /** Index in `layout.annotations`. */
    index: number;
    annotation: AnnotationLayout;
    /** `annotation`, with plotly's defaults for what it leaves unset. */
    fullAnnotation: AnnotationLayout;
    event?: Event;
}
/** Events of annotations with `captureevents` (on by default with `hovertext`). */
export interface AnnotationHandlers {
    onClickAnnotation?: (e: AnnotationEvent) => void;
    onHoverAnnotation?: (e: AnnotationEvent) => void;
    onUnhoverAnnotation?: (e: AnnotationEvent) => void;
}
export interface AnnotationLayerProps {
    annotations: readonly AnnotationScene[];
    /** The caller's `layout.annotations`, for events. */
    inputs?: readonly AnnotationLayout[];
    handlers?: AnnotationHandlers;
}
export declare function AnnotationLayer({ annotations, inputs, handlers }: AnnotationLayerProps): import("react/jsx-runtime").JSX.Element;
