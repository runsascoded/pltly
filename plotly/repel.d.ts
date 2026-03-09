import type { Annotations } from 'plotly.js';
import type { RepelPoint, RepelOptions, RepelPlacement, RepelLayout } from './repel-types';
export declare function repelLabels(points: RepelPoint[], options: RepelOptions): {
    placements: RepelPlacement[];
    annotations: Partial<Annotations>[];
    layout: RepelLayout;
};
/** Convert a RepelLayout + points directly to annotations (no solver) */
export declare function repelToAnnotations(points: RepelPoint[], layout: RepelLayout, options: Pick<RepelOptions, 'plotWidth' | 'plotHeight' | 'xRange' | 'yRange' | 'margin' | 'textColor' | 'connectors'>): Partial<Annotations>[];
//# sourceMappingURL=repel.d.ts.map