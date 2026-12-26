/** A short label for a count: "405k", "17k", "9.6k", "1.5M"; whole below 1000. */
export declare function fmtNum(v: number): string;
/** A short label for a fraction: "40%", "4.5%"; "<0.1%" for one that rounds to 0 but isn't. */
export declare function fmtPct(f: number): string;
