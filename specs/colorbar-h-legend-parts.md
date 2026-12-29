# A horizontal colorbar; legend items with several buttons

From crashes (its /days heatmap, Ryan's phone review), after `specs/heatmap-cell-focus.md`.

## 1. `colorbar.orientation: 'h'`

plotly's attribute. The bar goes under the plot (or over it), along the plot's width, so a heatmap can take the full width on a phone. Today the vertical bar and its ticks take about 45px of a 393px phone.

- It keeps everything the vertical bar does:
  - `highlight: 'near' | 'above' | 'below'`;
  - `onColorbarHover`, including a drag along the bar;
  - `colorbarLabel`;
  - ratio `tickvals` / `ticktext`;
  - `thickness` and `len`.
- It reserves its height in the margin, so nothing overlaps it.
- crashes would use it when the page is narrow (under 700px).

**Done.** `colorbar.orientation: 'h'`, with plotly's defaults: `x` 0.5 centered, `len` the plot's width, `thickness` 30, the title past the bar's right end (`title.side: 'right'`; `'top'` / `'bottom'` too); over the plot by default (`y` 1.02, `yanchor: 'bottom'`), pushing the top margin.
- **Under the plot** is `yref: 'container'`, `y: 0`, `yanchor: 'bottom'`: along the figure's foot. A colorbar on the figure (`xref` / `yref: 'container'`, now for vertical bars too) adds its side's margin past the requested margin and the axes' pushes. plotly's rule for container-referenced legends counts the requested margin as room for them, but the x axis's labels sit there, so the bar overlapped them; `autoMargins`' new `added` list stacks it under them instead.
- The highlight, `onColorbarHover` (a hover, or a drag along the bar), `colorbarLabel` and the keys work as on a vertical bar: the slider is `aria-orientation="horizontal"`, Right / Up step up, Left / Down down. The marker is a line across the bar, its label on the plot's side (over a bar under the plot, under a bar over it).
- crashes' /days config: `{ orientation: 'h', yref: 'container', y: 0, yanchor: 'bottom', thickness: 10, outlinewidth: 0 }`. On a 393px phone the heatmap then runs to the figure's right margin.
- Tests: `e2e/colorbar-h.spec.ts` (the demo's `colorbar-h` fixture: under, over, short with ratio ticks, and /days on a Pixel 7), `heatmap.test.ts` and `margins.test.ts` units, and the gallery's `colorbar-h-under` / `colorbar-h-over`.

## 2. Legend items with several buttons

For shape items placed by `legendx` (`placement: 'x'`), Ryan wants each holiday to read as two actions: "show its marks" and "line the rows up on it".
- An eye icon toggles the marks, struck through when they're off.
- An align icon is pressed while the rows line up on that holiday.
- Each icon is its own hit region, with its own tip and click.
- The label can do the same as the align icon, or nothing.

Today swatch = marks toggle (`swatch: { click: 'toggle' }`) and label = align (a label click handler), which he found unclear.

Possible shapes:
- `legend.parts: [{ key, icon(state) => svg, tip(state), onClick }]` per item;
- or a `legendItem` renderer that can return several hit regions.

Either way:
- It works for shapes, not just traces.
- Each part is a button (`aria-pressed`).
