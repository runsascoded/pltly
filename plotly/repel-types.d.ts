export interface RepelPoint {
    x: number;
    y: number;
    markerSize: number;
    text: string;
    group?: string;
}
/** A circle obstacle in data coordinates */
export interface RepelObstacle {
    x: number;
    y: number;
    size: number;
}
/** A line segment obstacle in data coordinates */
export interface RepelLineObstacle {
    /** Endpoints in data coordinates */
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    /** Buffer distance in pixels (labels should stay this far from the line). Default: 4 */
    buffer?: number;
}
/** A rectangle obstacle in data coordinates */
export interface RepelRectObstacle {
    /** Bounding box in data coordinates */
    x: number;
    y: number;
    width: number;
    height: number;
    /** Buffer distance in pixels. Default: 4 */
    buffer?: number;
}
export interface RepelOptions {
    plotWidth: number;
    plotHeight: number;
    xRange: [number, number];
    yRange: [number, number];
    margin: {
        t: number;
        r: number;
        b: number;
        l: number;
    };
    fontSize?: number;
    standoff?: number;
    maxIter?: number;
    pinned?: RepelLayout;
    textColor?: string | Record<string, string>;
    connectors?: boolean | {
        color?: string;
        width?: number;
        dash?: string;
    };
    /** Additional circles (e.g. large bubbles with inside text) to avoid when placing labels */
    obstacles?: RepelObstacle[];
    /** Line segment obstacles to avoid */
    lineObstacles?: RepelLineObstacle[];
    /** Rectangle obstacles to avoid */
    rectObstacles?: RepelRectObstacle[];
    /** Distance ring multipliers for candidate positions. Default: [1, 1.8, 2.8] */
    distanceFactors?: number[];
    /** Penalty per unit of distance factor above 1 (higher = prefer closer). Default: 15 */
    distancePenalty?: number;
    /** Number of angular candidates per distance ring. Default: 16 */
    numCandidates?: number;
}
/** Polar offset: angle (degrees, 0=right, 90=up) and distance from marker edge */
export interface RepelOffset {
    angle: number;
    distance: number;
}
export interface RepelPlacement {
    index: number;
    text: string;
    px: number;
    py: number;
    x: number;
    y: number;
    offset: RepelOffset;
    hasOverlap: boolean;
}
/** Serializable layout: point key → polar offset */
export type RepelLayout = Record<string, RepelOffset>;
//# sourceMappingURL=repel-types.d.ts.map