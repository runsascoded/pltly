import type { HoverText } from './hoverLabels.js';
/** The contents of a `<text>` at `(x, y)`: `lines` from `splitLines`, bold and styled runs as `<tspan>`s. */
export declare function TextLines({ lines, x, y }: {
    lines: string[];
    x: number;
    y: number;
}): import("react/jsx-runtime").JSX.Element;
/** A `<text>` with its position, font and lines. */
export declare function TextAt({ t, className }: {
    t: HoverText;
    className?: string;
}): import("react/jsx-runtime").JSX.Element;
