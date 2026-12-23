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

## Resolution

- [`src/core/defined.ts`]: `defined(o)` drops `o`'s `undefined` values, so `{ ...dflt, ...defined(own) }` keeps the default there.
- `annotations.ts`: the annotation itself (`{ ...ANNOTATION_DEFAULTS, ...defined(input) }`), its `font`, and its `hoverlabel.font` take defaults through it; so does `AnnotationLayer.tsx`'s `fullAnnotation` in events.
- The other merges: the legend, title, axis, tick, bar-text and hover fonts all resolve field by field with `??`, which already reads `undefined` as unset. `mergePlotLayouts` (theme → mobile → user layout, both backends) didn't: a user layout's `xaxis: { gridcolor: undefined }` wiped the theme's. It now keeps the earlier layer's value, as plotly's templates fill in unset attributes.
- Tests: `scene.test.ts` "an `undefined` attribute is unset" (font, top-level and `hoverlabel.font` attributes, against the same annotations without them), and `mergePlotLayouts.test.ts`. Both failed before the fix (`bg.height` was `NaN`).
- Parity: the scene config "annotations: an `undefined` font size is unset (hbt Unified)", hbt's two boxes with `font: { color, size: undefined }` and `xanchor: undefined`, matches stock plotly 2.35.3 and the fork at 0.000 px.

[`src/core/defined.ts`]: ../../src/core/defined.ts
