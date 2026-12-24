# `onError` on by default: one chart's failure never blanks the page

From the hbt session (`~/c/hccs/hbt`), after `b0cd4ae` (`onError`, opt-in). **Done**; as built, in [`svg-backend.md`]'s `onError` section. Where it differs from what's proposed below: see "As built".

## Why

`b0cd4ae` contains a plot's failure only when the app passes `onError`; without it the error throws, and an app with no error boundary of its own loses the whole React root. hbt hit this: a hand-edited `?gv=-1` on `/history` blanked the page (fixed in hbt by clamping, but the next bad input will do the same). Nearly every app wants the same thing here, so it should be the default, not a prop each app has to know to pass.

The opt-in rationale in `specs/svg-backend.md` ("a chart that quietly draws nothing would hide the gaps strict mode is there to surface") conflates containing an error with hiding it. The default can contain it and stay loud:

- **Logged**: the default `onError` is `console.error` (with the error's name and message; plus which plot, if there's a cheap handle such as `layout.title`). React logs caught errors only in dev; prod needs this. Apps' e2e suites that fail on console errors (hbt's `e2e/fixtures.ts` does) still fail on a strict-mode gap.
- **Shown**: the frame says what happened, instead of standing empty. A muted line, centered in the plot's box (same size as now, so nothing reflows), e.g. "This chart couldn't be drawn", with the error's message below it in smaller text. Theme-aware ink. Keep `data-pltly-error` for tests.

## API

- `onError?: ((error: Error) => void) | false`
  - omitted: contain, `console.error`, show the default frame
  - a function: contain, call it in place of `console.error`, show the frame
  - `false`: don't contain; throw, as today without `onError` (for an app with its own boundary, or a test asserting the throw)
- `errorFallback?: ReactNode | ((error: Error) => ReactNode)`: replaces the default frame's contents (still sized to the plot).
- Unchanged: the reset keys (draws again when `data` / `layout` / `config` / `strict` change) and `errorReporter`'s once-per-failure dedupe.
- Same defaults on `<SvgPlot>`, `<SvgBackend>` and `<Plot>`. Plotly backend: a rejected load or `Plotly.react` goes to `console.error` by default too, rather than unhandled.

This changes what an app without `onError` sees (a frame instead of a throw). hbt passes no `onError`, and wants exactly this.

## Tests

- `svg-on-error.spec.ts`: a fixture with no `onError` and a strict-mode gap. The page stays up, the frame shows the message, a sibling plot draws, and one `console.error` is logged (not one per render).
- `onError={false}`: the error reaches the app's boundary.
- `errorFallback`: replaces the frame's contents.

## hbt side, once a dist has this

Bump pltly. hbt's `Plot` wrapper (`www/src/components/Plot.tsx`) needs no props. Add an e2e test: a chart forced to fail (e.g. a test-only query param feeding it an unsupported attribute) leaves the rest of the page drawn and its frame showing the message.

## As built

- **Logged by React, not pltly (SVG)**: React logs an error its boundary catches in production builds too, not only in dev: React 18's `logCapturedError` and React 19's `defaultOnCaughtError` both `console.error` it (or a React 19 root's `onCaughtError` gets it). So pltly's default adds no `console.error` of its own there; it would log each failure twice. hbt's e2e still fails on a strict-mode gap (React's log). The plotly backend's default does `console.error` (`pltly: plotly.js failed to draw a plot:`), since a rejection has no React log.
- **The box**: "This chart couldn't be drawn", and below it `<name>: <message>` (e.g. `UnsupportedFeatureError: scatter.error_y`: the name says more than `scatter.error_y` alone), centered, muted (opacity), in `layout.font`'s color and family, else the page's. `errorFallback`'s content is centered in the box too; `errorFallback={null}` leaves it empty.
- **No plot title in a log**: the box on the page shows which plot failed, and React's dev log gives the component stack.
- **Tests**: `on-error-default` (no `onError`, beside a plot that draws; then `errorFallback` as content and as a function) and `on-error-throw` (`onError={false}`, the demo app's boundary) in `svg-on-error.spec.ts`, and `PlotErrorBoundary.test.tsx` (the box's markup). The console check: one React log per failure, none when only `errorFallback` changes (no retry).

[`svg-backend.md`]: ../svg-backend.md
