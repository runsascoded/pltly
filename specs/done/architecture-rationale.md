# pltly Architecture Rationale

## What pltly is

pltly is a React plotting library built on a [fork of plotly.js][plotly-fork]. It replaces [react-plotly.js][] (which is ~unmaintained) and adds interaction hooks, custom legend support, and other features that upstream Plotly doesn't provide or makes hard to customize.

## Why fork plotly.js

Upstream plotly.js has low velocity, especially for the kinds of changes we need. A [z-order fix PR][z-pr] has been sitting unreviewed for months. The fork is maintained via periodic rebases on upstream; this has been done once already and the delta is manageable.

Current fork changes:
- Flush legend hit targets (no gaps between items) — enables debounce-free hover
- Trace z-order fix (raise active trace's SVG group on highlight)
- Other minor fixes as needed

The fork delta is intentionally small. Upstream plotly.js does the heavy lifting (axes, gridlines, tick formatting, bar stacking, responsive layout, etc.); the fork fixes interaction/rendering details.

## Why not switch to another library

Considered alternatives:

| Library | Pros | Cons |
|---|---|---|
| **visx** (Airbnb) | Full React control, D3 primitives, legends are just components | Must rebuild all "boring" stuff: axes, ticks, bar stacking, responsive margins |
| **Recharts / Nivo / Victory** | React-native, better integration than Plotly | Less feature-rich, still opinionated about legends/hover |
| **D3 directly** | Maximum flexibility | Build everything from scratch |
| **Observable Plot** | Good for exploration | Less customizable for production UIs |

Plotly provides ~90% of what's needed declaratively (chart types, axis formatting, layout, stacking modes). The remaining 10% (legend interaction, hover behavior, custom legends, trace highlighting) is exactly what pltly addresses. Rebuilding the 90% to get cleaner access to the 10% is a bad tradeoff, especially since the fork makes the 10% tractable.

## pltly's role

pltly is the React layer that makes the plotly.js fork usable in modern React apps:

1. **`<Plot>` component**: replaces react-plotly.js; handles Plotly lifecycle, layout merging, theme integration
2. **Legend hooks**: `useLegendHover`, `useTraceLegend`, `usePinnedLegend` — for Plotly's built-in legend; `useTraceHighlight` — for custom legends
3. **Custom hover**: `useCustomHover` + `HoverBox` — touch-aware, date-axis-aware tooltip positioning
4. **Layout utilities**: `alignDualAxes`, `repelLabels`, `themedLayout`, `mobileSafeConfig`
5. **Legend drag reorder**: `useLegendDragReorder`

## Custom legends (LogoLegend pattern)

Some consumers (e.g. hudson-transit) need legends that go beyond what Plotly's built-in legend can do:
- Y-aligned to data points (legend items positioned at their last data value)
- Agency/mode icons with overlay compositing
- SVG connector lines from data points to legend items
- Cluster/repel layout to avoid overlapping items

These are implemented as custom React components that use `useTraceHighlight` for hover/pin/fade state. The pattern is:
- Consumer renders its own legend component adjacent to the `<Plot>`
- Legend items call `highlight.setHoverTrace()` / `highlight.togglePin()` on mouse events
- Plot traces are styled via `highlight.fadeTraces(data)`

This "data-anchored legend" pattern could be generalized into a reusable pltly component in the future, since the y-alignment, clustering, and connector-line logic is not domain-specific.

## Design principles

- **Plotly for rendering, pltly for interaction**: don't fight Plotly's layout/rendering; extend it at the React/interaction layer
- **Hooks over components**: interaction logic lives in hooks, not opinionated components. Consumers compose them with their own UI.
- **Custom legends are first-class**: `useTraceHighlight` gives custom legends the same hover/pin/fade capabilities as Plotly's built-in legend via `usePinnedLegend`
- **Fork delta stays small**: only fork what can't be achieved via wrappers. Prefer pltly hooks/components over plotly.js patches.

[plotly-fork]: https://github.com/nickolay/plotly.js
[react-plotly.js]: https://github.com/plotly/react-plotly.js
[z-pr]: https://github.com/plotly/plotly.js/pull/XXXX
