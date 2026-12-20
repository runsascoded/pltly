# `pltly/svg` outside a browser: font measurement and standalone SVG

## Context

ctbk.dev now draws its homepage chart's link-preview card (`/og.png`) in a Cloudflare Worker, with no browser. It feeds the page's own plotly-schema `data`/`layout` to `layoutScene`, renders `renderToStaticMarkup(<SceneSvg scene>)`, and rasterizes with [resvg-wasm]. A cold card takes ~0.5s (data ~0.27s, layout ~18ms, raster ~0.18s), versus 5–8s for a headless-browser screenshot. The pipeline works on `r/main` (`cf53bb7`, dist `c7b7a5b`) with three ctbk-side shims, in ctbk's [`www/server/chart-card.ts`] (branch `chart-card`):

1. **Text measurement** from font files: `fontMeasureText`, built on opentype.js.
2. **Theme hooks resolved by regex**: resvg has no CSS custom properties, so `var(--pltly-*, <default>)` becomes `<default>`.
3. **An outer `<svg xmlns=…>`** around `SceneSvg`, whose root has no `xmlns`, which resvg requires.

This spec moves those into pltly, so any consumer can draw static cards from the same layout code it already uses on the page: ctbk, and disky-style dynamic OG images for crashes, hhvs, awair.

## 1. `fontMeasureText`: a `MeasureText` from font files

`defaultMeasureText()` throws outside a browser, and `canvasMeasureText` needs `document`. Add a measurer built from the TTF/OTF files the rasterizer draws with, so layout and raster agree:

```ts
import { fontMeasureText } from 'pltly/svg'
const measureText = fontMeasureText([
  { family: 'Inter', weight: 400, data: regularTtf },   // ArrayBuffer | Uint8Array
  { family: 'Inter', weight: 600, data: semiboldTtf },
])
layoutScene(data, { ...layout, font: { family: 'Inter' } }, { width, height, measureText })
```

- **Face choice**: `font.weight === 'bold'` → the heaviest face ≥ 600, else the 400 (or nearest) face. Family: the first family in `font.family`'s CSS stack with a face; else the first face given. A card normally sets `layout.font.family` to its one family.
- **width**: the sum of advance widths, **kerned**. resvg shapes with rustybuzz, kerning on, and the canvas measurer kerns too (`textRendering: 'geometricPrecision'`).
- **ascent / descent**: `hhea` ascender/descender × size / unitsPerEm (ctbk's shim). Check in Chrome that canvas `fontBoundingBox*` gives the same for a loaded TTF, and respect `OS/2.fsSelection` USE_TYPO_METRICS if Chrome does. `height`: `size`, as now.
- **Missing glyphs**: measure with `.notdef`'s advance, and document it. resvg falls back to another loaded face, so cards should load faces covering their text.
- **Cache** by face, size and text, as `canvasMeasureText` does.
- **Parsing**: ctbk uses opentype.js 2.0.2, which works but is ~240KB minified, and Worker bundle size matters (the free plan caps a Worker at 3MB). Prefer a small built-in sfnt reader for what measurement needs:
  - `cmap` formats 4 and 12;
  - `hhea` and `hmtx`;
  - `kern` format 0;
  - GPOS pair adjustment (lookup type 2, formats 1 and 2, including extension lookups, type 9).

  If that grows past a few hundred lines, take opentype.js as an optional peer dependency instead.

**Reference values.** These come from ctbk's tests, with Inter static TTFs (disky's `site/public/_fonts/Inter-{400,600}.ttf`) and opentype.js. A new implementation should reproduce them exactly, or explain any difference:

| text | size | face | width | ascent | descent |
|---|---|---|---|---|---|
| `Rides` | 12 | 400 | 31.306640625 | 11.625 | 2.89453125 |
| `Rides` | 12 | 600 | 32.14453125 | 11.625 | 2.89453125 |
| `A`, `V` | 10 | 400 | 6.8994140625 each | 9.6875 | 2.412109375 |
| `AV` | 10 | 400 | 13.115234375 (kerned −0.684) | 9.6875 | 2.412109375 |

**Tests**: the table above (vendor the two Inter TTFs as fixtures, OFL); weight selection; a family stack; a missing glyph.

**Done when** ctbk can drop opentype.js and its own `fontMeasureText`.

## 2. A standalone SVG document from a `Scene`

`renderToStaticMarkup(<SceneSvg scene>)` gives an SVG that browsers draw, but that a rasterizer won't take as-is:

- **No `xmlns`** on the root `<svg>`: resvg rejects it as a document.
- **Theme hooks**: colors the layout leaves unset are `var(--pltly-paper-bg, #fff)` etc. ([`THEME_VARS`]). resvg (like most non-browser renderers) can't parse them.
- `style="display: block; overflow: visible"` is harmless.

Proposal:

- **`layoutScene` option `themeColors?: Partial<Record<keyof typeof THEME_VARS, string>>`**. When given (even `{}`), unset colors resolve to these, else to plotly's defaults, instead of `var(…)`. A dark card then passes dark defaults once, rather than setting every color in its layout. Without it, behavior is unchanged.
- **`<SceneSvg standalone>`** adds `xmlns` (and `xmlns:xlink` if anything uses `href`), and drops the CSS-only `style`.
- **Optionally, a `pltly/svg/static` entry** with `sceneToSvg(scene, opts): string` wrapping `renderToStaticMarkup`. Keep it a separate entry so `pltly/svg` doesn't import `react-dom/server` into browser bundles.

**Tests**: `standalone` output parses as an SVG document (xmlns present); with `themeColors`, no `var(` remains anywhere in the markup (exact color attributes on paper, plot, grid, zeroline and text).

## 3. Ship `dist` without tests

The dist build includes `svg/*.test.js` (10 files importing `vitest`). Bundlers ignore them because nothing imports them, but they are dead weight in the tarball. Exclude `**/*.test.*` from the build's emit.

## Not a bug: a horizontal legend under tilted tick labels in a short plot

plotly puts a horizontal legend at `y: -0.1` (of the plot height, `yanchor: 'top'`). On a short plot (ctbk's card plot is ~270px tall), that's ~27px below the axis, which is less than the depth of −45° date labels, so they overlap. pltly matches plotly here (ctbk compared a browser capture of the same layout). ctbk's card lets the axis pick the label angle (`tickangle: 'auto'`) instead. This is recorded so nobody "fixes" the parity.

## Consumer

ctbk.dev: [`www/server/chart-card.ts`] (card frame, measure and raster), [`www/server/home-card.ts`] (homepage data → card). Once this lands and is published to `dist`, ctbk bumps its pltly pin and drops its three shims.

[resvg-wasm]: https://github.com/yisibl/resvg-js/tree/main/wasm
[`www/server/chart-card.ts`]: https://github.com/hudcostreets/ctbk.dev/blob/main/www/server/chart-card.ts
[`www/server/home-card.ts`]: https://github.com/hudcostreets/ctbk.dev/blob/main/www/server/home-card.ts
[`THEME_VARS`]: ../src/svg/scene.ts
