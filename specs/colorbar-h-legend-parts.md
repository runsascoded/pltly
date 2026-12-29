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
