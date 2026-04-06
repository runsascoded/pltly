# Legend spacing: auto-reserve for bold + letter-spacing

## Problem

When pltly bolds the active legend item (`applyLegendBold`), the increased font-weight widens the text, pushing adjacent items in horizontal legends. Even with `boldWeight: 600` (semi-bold), the shift is visible on plots with long legend names or tight spacing (e.g. "Car crash deaths" on the Homicides plot).

## Proposed fixes

### 1. `letter-spacing` on non-bold items to pre-reserve width

When bold is active, apply a small positive `letter-spacing` to non-bold items so they occupy roughly the same width as they would when bold. On the active (bold) item, reset `letter-spacing` to normal.

This is a CSS-only trick that avoids layout shift without requiring Plotly's `entrywidth`.

**Implementation** in `applyLegendBold`:

```ts
const applyLegendBold = useCallback(() => {
  const plotDiv = ref.current
  if (!plotDiv) return
  const legendTexts = plotDiv.querySelectorAll('.legend .traces .legendtext')
  const weight = boldWeight === 'normal' ? '' : String(boldWeight)

  // Measure width delta between bold and normal for each item,
  // then distribute as letter-spacing on non-bold items
  legendTexts.forEach(el => {
    const svgEl = el as SVGElement
    const name = el.textContent?.trim() ?? ''
    const active = name === activeTrace || name === previewTrace
    svgEl.style.fontWeight = active ? weight : ''
    // letterSpacing compensates: bold items are wider, so non-bold items
    // get a small positive spacing to reserve the same width
    svgEl.style.letterSpacing = active ? 'normal' : `${letterSpacingPx}px`
  })
}, [activeTrace, previewTrace, ref, boldWeight, letterSpacingPx])
```

**Measuring approach** (more precise but heavier):
```ts
// On first render, measure each item's normal vs bold width
// Store the delta per item, then apply proportional letter-spacing
// letterSpacing = widthDelta / (text.length - 1)
```

**Simple approach** (lighter, good enough):
Use a fixed `letterSpacingPx` value derived from `boldWeight`:
- `boldWeight >= 700` (bold): `0.4px`
- `boldWeight >= 600` (semi-bold): `0.25px`
- `boldWeight < 600`: `0.15px`

### 2. New prop: `legendLetterSpacing`

```ts
/** Letter-spacing (px) applied to non-bold legend items to reserve width.
 *  Set to 0 to disable. 'auto' derives from boldWeight. Default: 'auto' */
legendLetterSpacing?: number | 'auto'
```

Also configurable via `PlotlyProvider`.

### 3. Expose `entrywidth` helper

For users who want precise control, provide a utility that measures legend text and sets `entrywidth` with headroom:

```ts
/** Compute entrywidth values that accommodate bold text without layout shift */
export function computeEntryWidths(
  traceNames: string[],
  opts?: { boldWeight?: number; font?: string; headroom?: number }
): number
```

This would render text offscreen in both normal and bold weights, return the max width + headroom. Consumers pass the result as `layout.legend.entrywidth`.

This is a "power user" escape hatch — the letter-spacing approach should handle most cases.

## Implementation plan

### Phase 1: letter-spacing (in `applyLegendBold`)
1. Add `legendLetterSpacing` prop to `PlotProps` and `PlotlyProvider`
2. In `applyLegendBold`, apply `letter-spacing` to non-bold items
3. Default to `'auto'` which derives spacing from `boldWeight`

### Phase 2: (optional) measurement-based approach
1. After first Plotly render, measure each legend text element's width at normal and bold weights
2. Compute per-item `letter-spacing = (boldWidth - normalWidth) / (textLength - 1)`
3. Cache measurements, invalidate when trace names change

## Files to change

| File | Change |
|------|--------|
| `src/react/Plot.tsx` | Update `applyLegendBold` to apply `letter-spacing`, add prop |
| `src/react/PlotlyProvider.tsx` | Add `legendLetterSpacing` to provider config |
