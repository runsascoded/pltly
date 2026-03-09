export interface RepelPoint {
    x: number;
    y: number;
    markerSize: number;
    text: string;
    group?: string;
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