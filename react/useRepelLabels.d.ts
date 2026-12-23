import { type RepelAnnotation } from '../plotly/repel.js';
import type { RepelPoint, RepelOptions, RepelLayout } from '../plotly/repel-types.js';
export declare function useRepelLabels(points: RepelPoint[], options: RepelOptions): {
    annotations: RepelAnnotation[];
    layout: RepelLayout;
};
