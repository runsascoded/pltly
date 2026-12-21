# Plotly-backend apps shouldn't bundle the SVG backend

From the path session (`~/c/hccs/path`), 2026-12-20.

## Problem

`react/Plot.tsx` imports `SvgBackendPlot` statically, and it imports `../svg/SvgPlot` (and with it most of `svg/`: `scene`, `ticks`, `hoverLabels`, `hover`, `legend`, `bars`, `schema`, …). So every app that renders `<Plot>` bundles the SVG renderer, even when no plot sets `backend: 'svg'`.

In path, bumping pltly from dist `6a9ea2e` (built from `51e014e`) to `e290dad` (from `7b4a3fb`) grew the app's main chunk from 794 KB to 928 KB (minified), with nothing in path using the SVG backend. That pushed path's JS budget test over (2,820 KB against 2,752), so the bump is held from path's next push until this is fixed.

`svg-backend.md` plans for migrated apps to stop bundling plotly.js; this is the mirror case, apps that stay on plotly.

## Fix

Done 2026-12-20, the second option: `<Plot>` takes the backend component, and nothing in `pltly/react` imports it. A `lazy()` import wouldn't have been enough: path's budget test sums every `.js` file in `dist/assets`, so a split-off SVG chunk still counts.

- `backend?: 'plotly' | PlotBackend`, where `PlotBackend = ComponentType<PlotProps>`. `<Plot>` renders `PlotlyPlot` for `'plotly'` (the default), or the component it's given. A name other than `'plotly'` (e.g. a stale `backend="svg"`) throws, saying what to pass.
- `SvgBackend` (formerly `SvgBackendPlot`, unexported) comes from a new entry, `pltly/react/svg`, with `checkSvgProps` and `SVG_UNSUPPORTED_PROPS`. `<Plot backend={SvgBackend}>` moves one chart. `<SvgBackend>` with the same props renders without `<Plot>`, so an SVG-only app doesn't bundle the plotly `<Plot>` either. Its `UnsupportedFeatureError`s now read `<SvgBackend> <prop>`.
- `pnpm check-dist` (run in CI) walks each entry's static imports in `dist/` and fails if an entry without `svg` in its name reaches `dist/svg/`, or one with it reaches `dist/react/Plot.js`, printing the chain. Before the fix: `pltly statically imports svg/SvgPlot.js: index.js → react/Plot.js → react/SvgBackendPlot.js → svg/SvgPlot.js`.
- Breaking for `backend="svg"` callers: cdf's `Explorer.tsx` (pinned to `c7b7a5b`, which keeps working) changes to `backend={SvgBackend}` with `import { SvgBackend } from 'pltly/react/svg'` when it next bumps. crashes' `svg-backend` prototype branch passes `backend` through `lib/plot-wrapper.tsx` the same way.

## Check

path's `www` at `ff1ad4b` (a copy, `vite build` only; `files-manifest.mjs` and `tsc` don't change the chunks), measured as its "JS bundle size" test does:

| pltly | JS in `dist/assets` | main chunk | SVG-only strings (`pltly-hover`, `UnsupportedFeatureError`) |
|---|---|---|---|
| dist `e290dad` (from `7b4a3fb`) | 2,819 KB (budget 2,752) | 927 KB | in the main chunk |
| this change | 2,706 KB | 798 KB | none |

(`pltly-legend-item` stays: `react/LegendItem` and the outside-dismiss selector use it on both backends.) Unit tests, `check-dist`, and the e2e suite against stock plotly (608) pass; the demo's parity pages render both backends.
