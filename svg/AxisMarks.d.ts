import type { AxisScene, Segment, TickLabel } from './scene.js';
export declare function SegmentLine({ s, stroke, width, dasharray }: {
    s: Segment;
    stroke: string;
    width: number;
    dasharray?: string;
}): import("react/jsx-runtime").JSX.Element;
export declare function Label({ label, font }: {
    label: TickLabel;
    font: NonNullable<AxisScene['font']>;
}): import("react/jsx-runtime").JSX.Element;
