export interface BreakpointConfig {
    /** Width below which `narrow` is true (default 600) */
    narrow?: number;
    /** [show, hide] thresholds for `wide` with hysteresis (default [800, 750]) */
    side?: [number, number];
}
export interface Breakpoints {
    /** Below narrow threshold */
    narrow: boolean;
    /** Above side[0], stays true until below side[1] */
    wide: boolean;
}
export declare function useBreakpoints(width: number, config?: BreakpointConfig): Breakpoints;
//# sourceMappingURL=useBreakpoints.d.ts.map