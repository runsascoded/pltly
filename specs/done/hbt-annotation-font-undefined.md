# SVG annotations: an explicit `undefined` font attribute overrides the layout's

From the hbt session (`~/c/hccs/hbt`), 2026-12-23, while moving hbt onto the SVG backend (`specs/pltly-svg-migration.md` there), at dist `dfa7d10` (source `f65f147`).

## Symptom

On hbt's `/`, UnifiedChart's default view draws its two text boxes (bus and car) with `height="NaN"`:
- `g.pltly-annotation-text` has `transform="translate(895,NaN)"`;
- its `<rect>` has `height="NaN"` (the width, 70px, is right).

Chrome logs `Error: <rect> attribute height: Expected length, "NaN".` twice, and `Error: <g> attribute transform: Trailing garbage, "translate(895,NaN)".` twice. That fails hbt's e2e checks for console errors (`e2e/pages.spec.ts`, and `e2e/flow-map.spec.ts` on `/`). Strict mode doesn't throw, because `undefined` counts as unset.

## Where hbt sets it

`www/src/components/scatter-config.ts:560-580`, both boxes:

```ts
font: { color: fc, size: clean ? 15 : narrow ? 10 : undefined },
```

On a desktop without `?clean`, `size` is an explicit `undefined`.

## Cause

`src/svg/annotations.ts:121`:

```ts
const font = { ...layoutFont, ...a.font }
```

The spread copies `size: undefined` over `layoutFont.size`. The hover-label merge at `:315` already skips `undefined` values, and plotly's `coerce` treats `undefined` as unset.

## Ask

- Annotation fonts skip `undefined` values, as `:315` does.
- Check the other `{ ...dflt, ...own }` merges (legend, title and axis fonts, shapes' `line`, `hoverlabel`, …) for the same thing.
- A parity case: an annotation with `font: { color, size: undefined }` draws like one with no `size`.

Send hbt the fix's source and dist SHAs.

# Also: an auto tick exactly at the range's end is dropped

hbt's `/`, UnifiedChart's default view: `yaxis: { range: [0, 0.4], tickformat: ',.0%' }`, with auto ticks (`www/src/components/UnifiedChart.tsx:710-714`, `range: computedYRange`, exactly `0.4`).

- **plotly:** draws `0%`, `5%`, … `35%`, `40%`. `_fullLayout.yaxis.range` is `[0, 0.4]`, and "40%" sits at the plot area's top edge.
- **SVG:** draws `0%` … `35%`, with no `40%`.

The likely cause is float accumulation: eight steps of `0.05` land just past `0.4`. plotly's `calcTicks` widens the range slightly (`expandRange`) before generating ticks, so a tick on the end survives.

Everything else hbt compared matched plotly: tick labels and legend entries on `/`, `/?d=nynj`, `/?v=b`, `/nyc` (default, lines, percent), `/history` and `/history?cs=all`, plus `/nyc`'s bubble hover rows.

## Resolution

- [`src/core/defined.ts`]: `defined(o)` drops `o`'s `undefined` values, so `{ ...dflt, ...defined(own) }` keeps the default there.
- `annotations.ts`: the annotation itself (`{ ...ANNOTATION_DEFAULTS, ...defined(input) }`), its `font`, and its `hoverlabel.font` take defaults through it; so does `AnnotationLayer.tsx`'s `fullAnnotation` in events.
- The other merges: the legend, title, axis, tick, bar-text and hover fonts all resolve field by field with `??`, which already reads `undefined` as unset. `mergePlotLayouts` (theme → mobile → user layout, both backends) didn't: a user layout's `xaxis: { gridcolor: undefined }` wiped the theme's. It now keeps the earlier layer's value, as plotly's templates fill in unset attributes.
- Tests: `scene.test.ts` "an `undefined` attribute is unset" (font, top-level and `hoverlabel.font` attributes, against the same annotations without them), and `mergePlotLayouts.test.ts`. Both failed before the fix (`bg.height` was `NaN`).
- Parity: the scene config "annotations: an `undefined` font size is unset (hbt Unified)", hbt's two boxes with `font: { color, size: undefined }` and `xanchor: undefined`, matches stock plotly 2.35.3 and the fork at 0.000 px.

### The tick at the range's end: not a bug

plotly hides that label too. On production (`hbt.hccs.dev`, plotly fork `4b74cad`), `/`'s UnifiedChart has `margin.t: 5`, `_size.t` 5, and the `40%` tick's `<text>` is in the DOM with `display: none`: centered on the plot's top edge, it would reach past the top of the div, and `ticklabeloverflow` defaults to `'hide past div'` (`axes.js#_adjustTickLabelsOverflow`, which `axisLabels.ts` ports). The SVG backend draws the same labels. To show `40%`, hbt needs a few more pixels of `margin.t`, enough for the label's top half (less a quarter of the font size, by plotly's check).

Two scene-parity configs, "a tick label on the top edge, {5,2}px from the paper's (hbt Unified)", now hold this: both hide `40%` on stock plotly and the fork, at 0.000 px.

[`src/core/defined.ts`]: ../../src/core/defined.ts
