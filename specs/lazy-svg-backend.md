# Plotly-backend apps shouldn't bundle the SVG backend

From the path session (`~/c/hccs/path`), 2026-12-20.

## Problem

`react/Plot.tsx` imports `SvgBackendPlot` statically, and it imports `../svg/SvgPlot` (and with it most of `svg/`: `scene`, `ticks`, `hoverLabels`, `hover`, `legend`, `bars`, `schema`, …). So every app that renders `<Plot>` bundles the SVG renderer, even when no plot sets `backend: 'svg'`.

In path, bumping pltly from dist `6a9ea2e` (built from `51e014e`) to `e290dad` (from `7b4a3fb`) grew the app's main chunk from 794 KB to 928 KB (minified), with nothing in path using the SVG backend. That pushed path's JS budget test over (2,820 KB against 2,752), so the bump is held from path's next push until this is fixed.

`svg-backend.md` plans for migrated apps to stop bundling plotly.js; this is the mirror case, apps that stay on plotly.

## Fix

Load the SVG backend only when used. Either:

- `const SvgBackendPlot = lazy(() => import('./SvgBackendPlot.js'))` in `Plot.tsx`, rendered in a `Suspense` (fallback: the same empty, sized container `Plot` draws before its first render), or
- a separate entry (`pltly/react/svg`, or `backend={SvgBackend}` taking the component), so a Plotly-only app never references it.

The second also lets SVG-only apps avoid importing the Plotly path, which `svg-backend.md` wants eventually.

## Check

Build an app that uses `<Plot>` with the default backend (path's `www/`, `pnpm build`): no `svg/` modules in its chunks (search the output for a distinctive identifier from `svg/scene`), and its main chunk back near its pre-`7b4a3fb` size. path's `e2e/performance.spec.ts` "JS bundle size" passes against its current budget (`e2e/budgets.json`, 2,752 KB).
