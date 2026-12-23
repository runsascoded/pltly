import type { RepelPoint, RepelOptions, RepelPlacement, RepelLayout } from './repel-types.js';
/** A label `repelLabels` places, as an annotation either backend takes. With `connectors`, a line runs from the
 *  text (`ax`, `ay`) to its point (`x`, `y`); without, the text is at `x`, `y`. */
export interface RepelAnnotation {
    x: number;
    y: number;
    ax?: number;
    ay?: number;
    xref: 'x';
    yref: 'y';
    axref?: 'x';
    ayref?: 'y';
    text: string;
    showarrow: boolean;
    arrowhead?: 0;
    arrowsize?: number;
    arrowcolor?: string;
    arrowwidth?: number;
    standoff?: number;
    xanchor: 'center';
    yanchor: 'middle';
    font: {
        size: number;
        color?: string;
    };
}
export declare function repelLabels(points: RepelPoint[], options: RepelOptions): {
    placements: RepelPlacement[];
    annotations: RepelAnnotation[];
    layout: RepelLayout;
};
/** Convert a RepelLayout + points directly to annotations (no solver) */
export declare function repelToAnnotations(points: RepelPoint[], layout: RepelLayout, options: Pick<RepelOptions, 'plotWidth' | 'plotHeight' | 'xRange' | 'yRange' | 'margin' | 'textColor' | 'connectors'>): RepelAnnotation[];
