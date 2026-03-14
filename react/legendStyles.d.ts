import type { CSSProperties } from 'react';
/**
 * Recommended styles for custom legend containers to avoid hover dead zones.
 *
 * Uses padding on items instead of gap on container, so hover targets are
 * contiguous (no flash when sweeping the cursor across legend items).
 */
export declare const legendContainerStyle: CSSProperties;
/**
 * Recommended styles for individual legend items. Padding replaces gap
 * so the hover target covers the full inter-item space.
 */
export declare const legendItemStyle: CSSProperties;
/**
 * CSS string for injection via `<style>` or a CSS-in-JS solution.
 * Equivalent to the style objects above but as a raw CSS string.
 */
export declare const legendCSS = ".pltly-legend {\n  display: inline-flex;\n  align-items: center;\n  flex-wrap: wrap;\n}\n.pltly-legend-item {\n  display: inline-flex;\n  align-items: center;\n  gap: 0.25em;\n  padding: 0 0.4em;\n  cursor: pointer;\n  user-select: none;\n  -webkit-user-select: none;\n}\n";
/** CSS class names for consumers who prefer className-based styling */
export declare const legendClassNames: {
    readonly container: "pltly-legend";
    readonly item: "pltly-legend-item";
};
//# sourceMappingURL=legendStyles.d.ts.map