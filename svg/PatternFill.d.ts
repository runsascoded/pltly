import type { LegendItemScene } from './legend';
import type { PatternScene } from './pattern';
export declare function PatternDef({ id, pattern: { width, height, x, y, scale, bg, color, opacity, mark } }: {
    id: string;
    pattern: PatternScene;
}): import("react/jsx-runtime").JSX.Element;
/** A legend item's (or unified hover row's) bar symbol. */
export declare function BarSwatch({ bar }: {
    bar: NonNullable<LegendItemScene['bar']>;
}): import("react/jsx-runtime").JSX.Element;
