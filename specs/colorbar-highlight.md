# Colorbar highlight: hover a heatmap's colorbar to pick out its cells by value

## Context

crashes' /days heatmap colors each day by a count (sequential, `zmax` at a percentile, so values above it are clamped) or by a log2 ratio (diverging, `zmid` 0). Hovering the colorbar at a value v should fade the cells that don't match it, so the days near v, at or above it, or at or below it stand out. The app wants an event, so it can say e.g. "312 days ≥ 1,200 crashes", and its own text for the value ("1.5×" for a ratio).

SVG backend only (the `heatmap` module). Colorbars are vertical only.

## API

- **`trace.colorbar.highlight`** (pltly's): which cells a value v picks:
  - `'near'` (default): within `highlightband` of v;
  - `'above'`: at or above v;
  - `'below'`: at or below v;
  - `false`: off.
- **`trace.colorbar.highlightband`**: the `'near'` window's half-width, as a fraction of the color range (default 0.05: v ± 5%).
- Cells match by their color's value: z clamped to the color range, so a cell past `zmax` matches as `zmax`, as it's colored.
- **`onColorbarHover?: (e: ColorbarHoverEvent | null) => void`** (SVG backend props): `{ curveNumber, z, range: [lo, hi], cells }`, where `cells` counts the matching cells (not gaps). It fires as v changes, and with `null` when the highlight ends.
- **`colorbarLabel?: (z, curveNumber) => string`**: the marker's text. The default is the colorbar's tick format, with more digits (as plotly's hover adds).

## What it looks like

- Cells that don't match fade to `fadeOpacity` (0.3 by default), as a highlighted trace's others do.
- The colorbar fades the same way outside `[lo, hi]`. A line crosses the bar at v, and a label beside it, on the plot's side, shows `colorbarLabel(v)`.

## Interaction

- **Mouse:** hovering anywhere over the colorbar (its background box: bar, ticks, title) picks v by the pointer's height, clamped to the bar. Leaving ends it.
- **Touch:** a drag along the colorbar, with `touch-action: none` there so the page doesn't scroll. Lifting the finger ends it.
- **Keyboard:** the colorbar is a tab stop, `role="slider"`, with `aria-valuemin` / `max` / `now` / `valuetext` (the label).
  - Focus picks the middle of the range, or the last v.
  - ↑ / ↓ step by 5% of the range (Shift: 1%); Home / End go to the ends.
  - Escape or blur ends it.

## Implementation

- `HeatmapCell.z` (the cell's value, clamped); `HeatmapMark.zrange`; `ColorbarScene.zrange` and `highlight` (the mode and band). Pixel y maps to z by the bar's box.
- `SvgPlot`'s state is `{ trace, z } | null`. `HeatmapNode` redraws its canvas (or rects) with the non-matching cells' alpha faded, and `ColorbarLayer` draws the fade, the line and the label. Its hit region and handlers sit on the colorbar's group.

## Tests

- Unit: matching (clamping, each mode, the band), the count, and z from a pixel y.
- Gallery: a heatmap with its colorbar highlighted at a value (`SceneSvg` takes the state).
- e2e, on a heatmap fixture:
  - hovering the bar fades exactly the cells off the range (read back from the canvas's pixels, or from the rects without one), draws the line and the label, and fires the event with the count;
  - leaving clears it;
  - `'above'` / `'below'`;
  - a touch drag;
  - the keyboard: arrows, Home / End, and Escape;
  - `colorbarLabel`.
