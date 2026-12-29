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
- **`colorbarLabel?: (z, curveNumber) => string`**: the marker's text, and the slider's `aria-valuetext`. The default is the value to the digits a pixel of the bar tells apart, in the bar's tick format (571 on a 200–650 bar, 18.5 on 0–50, 12.3k on 0–20,000).

## What it looks like

- Cells that don't match fade to `fadeOpacity` (0.3 by default), as a highlighted trace's others do.
- The colorbar fades the same way outside `[lo, hi]`. A line crosses the bar at v, and a label beside it, on the plot's side, shows `colorbarLabel(v)`.

## Interaction

- **Mouse:** hovering anywhere over the colorbar (its background box: bar, ticks, title) picks v by the pointer's height, clamped to the bar. Leaving ends it.
- **Touch:** a drag along the colorbar (pointer capture), and the page doesn't scroll meanwhile. Lifting the finger ends it.
- **Keyboard:** the colorbar is a tab stop, `role="slider"`, with `aria-valuemin` / `max` / `now` / `valuetext` (the label).
  - Focus (keyboard focus, `:focus-visible`, with a ring) picks the middle of the range, or the last v. A mouse press doesn't focus it.
  - ↑ / ↓ (and → / ←) step by 5% of the range (Shift: 1%); Home / End go to the ends.
  - Escape or blur ends it.

## Implementation

- `HeatmapCell.z` (the cell's own value; matching clamps it); `HeatmapMark.zrange`; `ColorbarScene.zrange` and `highlight` (the mode and band). Pixel y maps to z by the bar's box.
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

## Done

- `src/svg/colorbarHighlight.ts`: the pure part, outside the `heatmap` module: `colorbarHighlight` (a trace's `highlight` / `highlightband`, resolved), `highlightRange`, `highlightMatch` (z clamped to the color range), `highlightCount`, `zAtY` / `yOfZ`; `ColorbarHoverEvent`.
- `src/svg/useColorbarHighlight.ts`: `<SvgPlot>`'s state (`{ trace, z }`), the bar's handlers and ARIA attributes, and the event (deduped: it fires as the value or the count changes, and `null` once when it ends). `defaultColorbarLabel`.
- `schema.ts`: `ColorBar.highlight` / `highlightband` (strict mode checks them). `ColorbarScene.zrange` / `highlight` / `axis` (its tick state, for the label); `HeatmapMark.zrange`; `HeatmapCell.z`.
- Rendering (`SvgPlot.tsx`):
  - While highlighted, a heatmap drawn as an image (the default, `'fast'` or per cell) draws instead on a live `<canvas>` in a `<foreignObject>`, repainted as the value moves (each cell's alpha; no PNG re-encode per move). Rects (no canvas, e.g. `sceneToSvg`, the gallery) take `fillOpacity`.
  - The bar: its fill faded to `fadeOpacity`, a clipped copy at full strength over `[lo, hi]`, a line at v, and the label on the plot's side, haloed in the paper's color.
- Props: `onColorbarHover`, `colorbarLabel` on `<SvgPlot>`, `SvgBackendProps` and `<Plot>`'s `PlotProps` (SVG backend only, as `modules`). `fadeOpacity` sets the fade.
- Touch: `touch-action: none` on the bar's SVG `<g>` didn't stop Chrome scrolling (a `pointercancel` ended the drag after a move); a non-passive `touchmove` on the plot's container, cancelled while a touch drags the bar, does.
- Demo: `?fixture=colorbar-highlight&backend=svg` (12 × 5, z 0–59, `zmax` 50; "next" cycles `'near'` → `'above'` → `'below'` → off, then with `colorbarLabel`), and the /days fixture (`legend-at-x`); both log `onColorbarHover` (`colorbarEvents`).
- Tests:
  - unit (`colorbarHighlight.test.ts`): modes, the band, clamping, the count, pixel ↔ value, the scene's fields, the default label's digits;
  - gallery: `colorbar-highlight-near` (450 on a 200–600 bar) and `colorbar-highlight-above` (520; months past `zmax` match);
  - e2e (`e2e/colorbar-highlight.spec.ts`, 6): hover (the canvas's alpha per cell, the bar's fade and range, the event; a click doesn't focus; leaving restores the `<image>`), past `zmax`, `'above'` / `'below'` / off, the keyboard (ARIA, arrows, Shift, Home / End, Escape, resuming), `colorbarLabel`, a touch drag (the page stays put).
