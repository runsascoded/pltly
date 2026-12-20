# `pltly/svg` outside a browser: font measurement and standalone SVG

**Status (2026-12-20): done.** From the ctbk.dev session, 2026-12-20.

## Context

ctbk.dev draws its homepage chart's link-preview card (`/og.png`) in a Cloudflare Worker, with no browser. It feeds the page's own plotly-schema `data`/`layout` to `layoutScene`, renders the `Scene` to SVG, and rasterizes with [resvg-wasm]. A cold card takes ~0.5s (data ~0.27s, layout ~18ms, raster ~0.18s), versus 5–8s for a headless-browser screenshot. It did so with three shims in ctbk's [`www/server/chart-card.ts`]: text measured from font files with opentype.js, theme hooks resolved by regex, and an outer `<svg xmlns=…>`. pltly now does all three, for any app's static cards: ctbk, and disky-style dynamic OG images for crashes, hhvs, awair.

## 1. `fontMeasureText`: a `MeasureText` from font files

[`fontMeasure.ts`], exported from `pltly/svg`:

```ts
const measureText = fontMeasureText([
  { family: 'Inter', weight: 400, data: regularTtf },   // ArrayBuffer | Uint8Array; weight defaults to 400
  { family: 'Inter', weight: 600, data: semiboldTtf },
])
layoutScene(data, { ...layout, font: { family: 'Inter' } }, { width, height, measureText })
```

- **Face choice**: the first family in `font.family`'s CSS stack with a file, else the first file's; then the weight CSS would match, as rasterizers do. For normal text, 400–500, then lighter, then heavier; for bold (700), heavier, then lighter. (The request had bold as the heaviest face ≥ 600; with 400 and 600 it's the same, but with a 900 too, resvg would draw the 700.)
- **Width**: advance widths plus kerning. No ligatures or other substitutions.
- **Ascent / descent**: `hhea`'s × size / unitsPerEm, or `OS/2`'s typographic ones if the font sets `USE_TYPO_METRICS` (Inter does, but its two are the same). Chrome honors that flag on Linux and Android, and ignores it on macOS. Unrounded: Chrome's canvas rounds them to whole px, and on Linux then moves 1px from the ascent to a descent that was rounded down.
- **Missing glyphs** are as wide as `.notdef`. resvg falls back to another loaded face, so cards should load faces that cover their text.
- **Parsing**: a built-in reader, [`sfnt.ts`] (~190 lines, 4KB minified with the measurer, against opentype.js's ~240KB): `cmap` formats 4 and 12, `hhea`, `OS/2`, `hmtx`, GPOS pair adjustment (formats 1 and 2, and extension lookups) for Latin, else the `kern` table's format 0. WOFF and WOFF2 are rejected.

**Checked against Chrome's canvas**, with 3,000 random ASCII strings and 15 labels per font, at 100px: no difference over 0.1px in Arial, Verdana, Times New Roman and Georgia. In Inter, 5–8% of the random strings differ, all in its contextual alternates (`=>` becomes an arrow, `*` between letters moves), and no labels. In Trebuchet MS, Chrome doesn't kern across spaces (≤ 6px at 100px). opentype.js misses the `kern` table of fonts that have a GPOS without kerning (Verdana, Times, Trebuchet: "AVATAR" is 45px too wide at 100px), and some of Inter's pairs (`'J`). The values from ctbk's tests come out the same:

| text | size | face | width | ascent | descent |
|---|---|---|---|---|---|
| `Rides` | 12 | 400 | 31.306640625 | 11.625 | 2.89453125 |
| `Rides` | 12 | 600 | 32.14453125 | 11.625 | 2.89453125 |
| `A`, `V` | 10 | 400 | 6.8994140625 each | 9.6875 | 2.412109375 |
| `AV` | 10 | 400 | 13.115234375 (kerned −0.684) | 9.6875 | 2.412109375 |

## 2. A standalone SVG document from a `Scene`

- **`layoutScene`'s `themeColors`** (`paper`, `plot`, `text`, `grid`, `line`, `zeroline`; all optional): when given (even `{}`), colors the layout leaves unset resolve to these, else to plotly's defaults, instead of `var(--pltly-*, …)`. The default grid color follows the backgrounds given, as plotly's does. Without it, nothing changes.
- **`<SceneSvg standalone>`** adds `xmlns`, and has `overflow="visible"` in place of the root's `style`: inside another `<svg>`, like ctbk's card, labels past the chart's edge would be cut off without it. (Nothing uses `href`, so there's no `xmlns:xlink`.)
- **`pltly/svg/static`** ([`static.ts`]): `sceneToSvg(scene, { idPrefix? })`, a string. Its own entry, so `pltly/svg` doesn't bring `react-dom/server` into pages. `react-dom` is now an optional peer dependency. `idPrefix` keeps the ids (clip paths, patterns) of several charts in one page apart.

With `themeColors: {}`, the markup is what ctbk's regex gave, on all 169 parity fixtures, and resvg draws each of them.

## 3. `dist` without tests

The build uses `tsconfig.build.json`, which leaves out `*.test.*`. `pnpm check-dist` fails if any are there, and CI runs `pnpm typecheck` for the tests.

## Not a bug: a horizontal legend under tilted tick labels in a short plot

plotly puts a horizontal legend at `y: -0.1` (of the plot height, `yanchor: 'top'`). On a short plot (ctbk's card plot is ~270px tall), that's ~27px below the axis, which is less than the depth of −45° date labels, so they overlap. pltly matches plotly here (ctbk compared a browser capture of the same layout). ctbk's card lets the axis pick the label angle (`tickangle: 'auto'`) instead. This is recorded so nobody "fixes" the parity.

## Tests

[`fontMeasure.test.ts`], [`static.test.ts`] (resvg draws the output; a dev dependency), [`scene.test.ts`], and [`font-measure.spec.ts`] (the same widths as Chrome's canvas, to 0.001px, and the same line, as each platform rounds it). The fonts are built by [`test-fonts.py`]: Latin subsets of Inter (OFL), and two tiny ones for the tables Inter doesn't have.

## Consumer

ctbk.dev: [`www/server/chart-card.ts`] (card frame, measure and raster), [`www/server/home-card.ts`] (homepage data → card). With a `dist` that has this, ctbk bumps its pin and drops its three shims and opentype.js.

[resvg-wasm]: https://github.com/yisibl/resvg-js/tree/main/wasm
[`www/server/chart-card.ts`]: https://github.com/hudcostreets/ctbk.dev/blob/main/www/server/chart-card.ts
[`www/server/home-card.ts`]: https://github.com/hudcostreets/ctbk.dev/blob/main/www/server/home-card.ts
[`fontMeasure.ts`]: ../../src/svg/fontMeasure.ts
[`sfnt.ts`]: ../../src/svg/sfnt.ts
[`static.ts`]: ../../src/svg/static.ts
[`fontMeasure.test.ts`]: ../../src/svg/fontMeasure.test.ts
[`static.test.ts`]: ../../src/svg/static.test.ts
[`scene.test.ts`]: ../../src/svg/scene.test.ts
[`font-measure.spec.ts`]: ../../e2e/font-measure.spec.ts
[`test-fonts.py`]: ../../scripts/test-fonts.py
