# Flush legend hover targets

## Problem

When pltly renders custom legends (icon legends, inline trace labels), gaps between legend items create dead zones where hovering briefly triggers "no active trace" → all traces un-fade → flash. This is jarring when sweeping the cursor across legend items.

The fix is always the same: remove `gap` from the legend container, use `padding` on each item instead, so hover targets are contiguous.

## Current state

pltly doesn't provide default legend layout styles. Each consumer (crashes, awair, etc.) rolls its own CSS and independently discovers the gap/flash problem.

## Proposal

pltly should provide:

1. **Default CSS** (or a CSS module) for legend containers that uses padding-on-items rather than gap-on-container:

```css
.legendContainer {
  display: inline-flex;
  align-items: center;
  /* No gap — items are flush */
}
.legendItem {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;           /* internal icon-to-label gap */
  padding: 0 0.4em;      /* external spacing via padding = flush hover targets */
  cursor: pointer;
  user-select: none;
}
```

2. **Optional `className` exports** from pltly so consumers can use them directly or compose with their own styles.

3. **Documentation** in the `useTraceHighlight` / custom legend example showing the flush-hover pattern as the recommended approach.

## Context

- Crashes project: fixed in `www/src/njsp/plot.module.scss` (`.iconLegend` / `.iconLegendItem`)
- Awair project: had the same fix applied independently
- The pattern is universal for any horizontal legend with hover-to-highlight behavior
