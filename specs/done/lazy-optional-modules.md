# Optional features out of the first load

From path, on adopting dist `2edec41`: path's first-load JS grew from 292 to 306 KB gzipped (`b912be1` → `2edec41`), past its 300 KB budget. path raised the budget to 310 KB for now.

## The growth

The biggest gzipped additions between the two dist trees:

| file | KB |
|---|---|
| `svg/legend` | +5.1 |
| `SvgPlot` | +4.2 |
| `react/HoverDock` | +3.5 |
| `react/Plot` | +3.2 |
| `LegendLayer` | +2.3 |
| `useColorbarHighlight` | +2.3 |
| `colorbarHighlight` | +0.9 |
| `plotly/hover-defaults` | +1.8 |
| `legend-targets` | +1.7 |

path uses neither `hover: 'dock'` nor heatmap colorbars, yet both load up front: about 6.7 KB gzipped together.

## The ask

Load optional, rarely used features only when a plot uses them. Ryan prefers dynamic `import()` for these, so the first load stays small. A chunk that never loads doesn't count against path's first-load budget. path's total-JS test does count it, but has room (1911 of 2000 KB).

Candidates:
- the hover dock (`hover: 'dock'` / `'auto'`);
- the colorbar highlight (`colorbar.highlight`: the hook, its helpers, the colorbar's drawing);
- the pinch (already in the `pan` module);
- legend `placement: 'x'` (the strip: `stripTiers` and the poles).

## Notes

- The colorbar layout (`layoutColorbar`) is already in the `heatmap` module (`pltly/svg/modules`). The highlight hook, its helpers and `ColorbarLayer` could go there too: a colorbar needs a heatmap, so every app that draws one passes `heatmap` already. `<SvgPlot>` would then read the hook from the module once, when it mounts, as it reads `usePan` from `pan`.
- `modules` is a static import by the app. path asks for dynamic imports inside pltly. Each fits different cases:
  - A module (an app imports it, and a figure that needs it but wasn't given it throws, naming the import) keeps pltly free of runtime loading, and works in Workers and in `sceneToSvg`.
  - A dynamic `import()` needs nothing from the app, but the feature shows up a moment after the plot.
- The hover dock is a hook (`useHoverDock`) whose state `SvgBackend` and `<Plot>` read during render, so lazy-loading it means restructuring: e.g. a lazy component that owns the dock's state and hands its handlers back.
- Measure before and after: path's first-load gzipped size, from its build.

## Progress

Measured with `pnpm consumer-size ~/c/hccs/path/www <scratch>` (new: builds path twice, on its pin and on this checkout's build, into a scratch dir, and compares first loads as path's test counts them). On path's pin (`2edec41`): 305.6 KB.

1. Before this work (with `legendButtons` and the horizontal colorbar since `2edec41`): 309.3 KB.
2. **The colorbar highlight and the heatmap's drawing are the `heatmap` module's**: 306.3 KB (−3.0). `HeatmapLayers.tsx` (the cells, on a canvas or as rects; the colorbar; a highlight's mark and fade) and `useColorbarHighlight` (with `colorbarHighlight.ts`) moved out of `SvgPlot.tsx`'s graph; `check-dist` keeps them out (13 optional files). `<SvgPlot>` reads the hook from the module when it mounts, as it reads `usePan`, and passes the drawing to `<SceneSvg heatmap>`. `sceneToSvg` takes `modules`, as `toImage` does (a scene with heatmaps and no `heatmap` throws, naming the import).

3. **The table and the hover dock's readout load with `import()`** when a chart first shows one (`react/lazy.tsx`): 301.5 KB (−4.8; −4.1 under the pin). They're 3 chunks path never loads: `core/table` (2.4 KB), `PlotDataTable` (2.3), `DockPanel` (1.9).
   - A bundler keeps a module in the first load when an entry the app imports reaches it statically, however else it's imported: a `lazy()` of `PlotDataTable` saved nothing while `pltly/react/svg` re-exported it (measured). So what charts load lazily has entries of its own, and no other entry reaches it (`check-dist` checks, 3 files):
     - `pltly/core/table`: `figureTable`, `toCsv`, `csvFileName`, `formatCell` (`pltly/core` keeps the types, and `pointX` / `cellKey`, now in `core/table-row.ts`, which the dock's hook reads events with).
     - `pltly/react/datatable`: `<PlotDataTable>`, `useDataTable` (`pltly/react`, `pltly/react/svg` keep `dataTableOptions` and the types, in `data-table-options.ts`).
   - The dock's hook (state, handlers) stays in `HoverDock.tsx`; its readout is `DockPanel.tsx`, loaded into the dock's box (its height fixed, so nothing moves while it loads).
   - **Adopting:** an app that imports `useDataTable` / `PlotDataTable` (crashes: 5 plots) imports them from `pltly/react/datatable`; `figureTable` etc. from `pltly/core/table`.
4. **The strip's tiers are a module** (`strip`, `pltly/svg/modules`): 300.4 KB (−1.1; −5.2 under the pin). `stripTiers` and its helpers move to `svg/strip.ts`; `layoutScene` asks for the module when `legend.placement` is `'x'` (strict: an error naming the import; `strict: false`, a warning and a row). The placing (poles, flips, the strip's box) stays in `layoutLegend`, which takes the module as it takes the items' x's.
   - **Adopting:** a plot with `legend.placement: 'x'` (crashes' /days) passes `strip` in `modules`, beside `heatmap`.

## Done

path's first load, as its test counts it: **300.4 KB** gzipped, from 309.3 before this work and 305.6 on its pin (`2edec41`). Every candidate is out of it:

| Candidate | Now | How |
|---|---|---|
| The hover dock | its readout, `DockPanel` (1.9 KB), loads with `import()` when a chart first docks | `react/lazy.tsx` |
| The data table | `PlotDataTable` (2.3 KB) and `core/table` (2.4 KB) load with `import()` when a chart first shows one | `react/lazy.tsx`; entries `pltly/react/datatable`, `pltly/core/table` |
| The colorbar highlight, and the heatmap's drawing | in the `heatmap` module, which every app that draws a colorbar passes already | `pltly/svg/modules` |
| The pinch | in the `pan` module already | `pltly/svg/modules` |
| The strip (`legend.placement: 'x'`) | its tiers in the `strip` module | `pltly/svg/modules` |

`check-dist` keeps each out: 14 files only `pltly/svg/modules` reaches, and 3 that only their own entries reach.

Left in: `legendButtons` (0.5 KB gzipped, its rendering woven through `LegendLayer`), and the hover defaults and legend targets that every plot uses.

A module fits where an app names what a figure needs (a trace type, a legend placement): a Worker or `sceneToSvg` then draws the same plot, with no runtime loading. `import()` fits a component a chart shows on demand (the dock, the table), which the app doesn't name.

**Adopting:**
- path: nothing to change.
- crashes:
  - `useDataTable` comes from `pltly/react/datatable` (5 plots);
  - `/days` (`DaysHeatmap`, `placement: "x"`) passes `strip` beside `heatmap` and `pan`. Without it, the plot fails, naming the import.
