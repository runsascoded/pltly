# What crashes needs from `<Plot backend="svg">`

**Done 2026-12-19:** both bugs and every feature below. Details and limits per feature are in [svg-backend.md], "crashes features" parts 1–7. Two things for crashes to know when flipping a chart:

- The `MutationObserver` in `FatalitiesPerYearPlot` becomes `<Plot unifiedHoverY={24}>`. It works on the plotly backend too, so it can go before the flip.
- YTD's `overflow: visible` CSS isn't needed on SVG.

*(2026-12-17, from the crashes session. Plan on that side: `~/c/hccs/crashes/specs/plotly-to-svg.md`; prototype on crashes branch `svg-backend`, worktree `~/c/hccs/crashes/wt/svg-backend`, linked to this worktree with `pds l pltly`.)*

crashes is ready to move its charts onto the SVG backend one at a time, starting now: its Harmonization stacked-bar chart already runs on `backend="svg"` and matches the plotly render, and a dev-only `?svg` flag renders all its home charts non-strict. Every attribute below was checked against `src/svg/schema.ts` and `react/SvgBackendPlot.tsx#checkSvgProps` at `2b68493`.

## 0. Publish a build

**Done 2026-12-19:** merged to `main`, rebased (so `2b68493` is now only in local clones' history; the branch is the same commits minus a worktree-port one). First dist build with `pltly/svg`: `85ae37d`. `04f0a01` adds §2 through `yaxis2`; every push to `main` builds another, so anything from the commit that moved this file to `done/` has all of it.

`svg` is local-only (no `r/svg`), so there's no `dist` commit for crashes to pin; it can only `pds l`. Push `svg` (or merge to `main`) so npm-dist builds one. Nothing crashes imports is missing on `svg`, and `svg` is not behind `main`.

## 1. Bugs

**Both fixed 2026-12-19.** `useCustomHover` works via `onHover` / `onUnhover` and via `<Plot customHover>`, including tap-to-toggle; see `customHover` in [svg-backend.md]. `activeStyle` takes dot-path and nested keys alike on both backends.

- **`useCustomHover` never shows on SVG.** It positions from `points[0].xaxis`/`yaxis` (`d2l`/`l2p`/`_offset`) or a `.plotly` ancestor of `event.target`; SVG hover events have neither (`svg/HoverLayer.tsx` `toEvent`), so `position` stays null. The touch-outside check also looks for `.js-plotly-plot`. crashes' `YtdDeathsPlot` uses it in every mode since `e8b71ab9e3` (plotly's "x unified" box outgrew a 450px plot at 25 traces and clipped its header). Suggest SVG events carry pixel coordinates (e.g. `bbox` / `xpx`, `ypx` per point, as plotly's do), and the hook uses them.
- **`activeStyle` dotted keys.** `interaction/fade.ts#applyStyle` doesn't split `'line.width'`, so the literal key reaches the schema and throws as `scatter.line.width`, a misleading path. Split dots, as plotly's restyle does. (`{ line: { width } }` also works on the plotly path: pltly flattens it to `line.width` before `Plotly.restyle`, so the color survives.)

## 2. Features, by how many crashes charts each blocks (of 9)

| Feature | Charts | Spec phase |
|---|---|---|
| ~~Bar text~~ **done 2026-12-19**: `text`, `texttemplate`, `textposition` (`inside`/`outside`/`auto`), `textfont` (incl. per-bar color arrays), `textangle`, `constraintext`, `cliponaxis` | 4 | Phase 1 |
| ~~`layout.shapes`~~ **done 2026-12-19**: `line` and `rect`, `xref` / `yref` on the axes or `'paper'`, `layer` `'above'` / `'below'`, `opacity`, `line.dash` | 4 | Phase 2 |
| ~~`<b>…</b>`~~ **done 2026-12-19**: in `hovertemplate`, bar `text`, and every other text (tick labels, titles, legend) | 4 | unscheduled; a bold `tspan` |
| ~~`layout.annotations`~~ **done 2026-12-19**: text boxes as used here, plus `hovertext`, and lines to points with `arrowhead: 0` (hbt, `useRepelLabels`) | 3 | Phase 2 |
| ~~`onClickAnnotation` / `onHoverAnnotation` / `onUnhoverAnnotation`~~ **done 2026-12-19**. On the plotly backend, a tap used to call `onClickAnnotation` twice, so a toggle closed again at once; also fixed | 2 | Phase 2 |
| ~~`layout.yaxis2`~~ **done 2026-12-19**: `overlaying: 'y'`, either `side`, every attribute `yaxis` takes, + `trace.yaxis: 'y2'`, `yref: 'y2'` on shapes and annotations, hover and spikes, and `fadeInactiveAxis`. `overlaying` is required: a second axis beside or below the first throws | 2 | Phase 2 |
| ~~`zorder`~~ **done 2026-12-19** (bar and scatter; painting and hover order) | 2 | Phase 2 |
| ~~A legend taller than the plot~~ **done 2026-12-19**: `legend.maxheight` (crashes' `2000` draws all 26 YTD entries, past the bottom; no CSS needed), and otherwise a scrollbar, by wheel, swipe or drag (FBM) | 2 | unscheduled |
| ~~Unified hover box pinned to a fixed y~~ **done 2026-12-19**: `<Plot unifiedHoverY={24}>`, on both backends (crashes rewrites plotly's `.hoverlayer` transform with a `MutationObserver` to do this) | 1 | unscheduled |
| ~~`bar.marker.pattern`~~ **done 2026-12-19**: all shapes and options, also in legend and unified-hover swatches | 1 | not in `plotly-usage-inventory.md` |
| ~~`scatter.line.shape: 'hvh'`~~ **done 2026-12-19**, with `'hv'`, `'vh'`, `'vhv'` | 1 | slice-1 "not covered" |
| ~~`layout.xaxis.domain`, `yaxis.title.standoff`~~ **done 2026-12-19** (`domain` on `yaxis` too, `standoff` on every axis) | 1 each | |
| ~~`scatter.marker.opacity`~~ **done 2026-12-19** (one value per trace) | 1 | crashes has a substitute |
| ~~`layout.revision`~~ **done 2026-12-19**: in `IGNORED`, like `datarevision` | 1 | trivial |

## 3. Corrections to `plotly-usage-inventory.md`'s crashes section

Folded into the inventory 2026-12-19.

- crashes uses `barnorm: 'percent'` (CrashPlot's percent mode), contrary to §c. Probably redundant (y is already normalized per period), but not provably: a stack mode that leaves rows out of every trace sums below 100. **Supported since 2026-12-19.**
- Missing: `marker.pattern` (FatalitiesPerYear projected bars); FatalitiesPerYear's By-Month mode (date `M3`/`M6`/`M12`) and its Pop line on `yaxis2` in both modes; YTD's trailing-365 default mode, `hovermode: 'x'` + `hoverdistance: -1`, `hoverinfo: 'none'` + `useCustomHover`; Homicides' `xaxis.domain`, `title.standoff` and inline active-trace text/width/`zorder`; CrashPlot's `layout.revision` and annotation events; `<b>` in hovertemplates (4 charts).
- New consumers since: Harmonization has a second chart (three-way stacked bars), and `/njdot/portal` has two (`line.shape: 'hvh'`, a legend above the plot).
- `fadeInactiveAxis` in Homicides is a no-op (no native legend, no active trace passed); crashes will drop it.
- Line numbers have moved throughout (FatalitiesPerYear 998 → 1036 lines, CrashPlot 1119 → 1219).

[svg-backend.md]: ../svg-backend.md
