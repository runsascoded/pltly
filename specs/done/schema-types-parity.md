# The SVG schema's types and runtime spec accept the same attributes

From ctbk, 2026-12-24, after it moved its charts' types from plotly's `Data` / `Layout` to `pltly/svg`'s `Trace` / `Layout`.

**Status:** done (see "As built", at the end).

## Why

`src/svg/schema.ts` keeps two descriptions of the same schema by hand:
- the TS types (`ScatterTrace`, `BarTrace`, `Layout` and their parts);
- the runtime spec objects strict mode validates against (`SCATTER_SPEC`, `BAR_SPEC`, `LAYOUT_SPEC` and the specs they spread or reference).

As of `bd6457f` they differ in 13 places. The drift does harm in both directions:
- **Types only:** an app's code compiles, then strict mode throws on the attribute at runtime.
- **Runtime only:** a plotly figure passes while typed code with the same attribute doesn't compile. Worse, `legend.itemclick` changes behavior in plotly, but pltly accepts it and does something else.

## The drift (`bd6457f`)

Found by walking each spec object against its type with the TypeScript compiler API (`tmp/schema-parity.mjs`; run `node tmp/schema-parity.mjs`):

| Attribute | Runtime | Types |
|---|---|---|
| `scatter.uid`, `bar.uid`, `scatter.meta`, `bar.meta` | `IGNORED` | missing |
| `layout.autosize`, `layout.datarevision`, `layout.revision` | `IGNORED` | missing |
| `layout.legend.uirevision` | `IGNORED` | missing |
| `layout.legend.itemclick`, `itemdoubleclick`, `groupclick` | `IGNORED` | missing |
| `layout.legend.visible` | `[true]` | missing |
| `layout.xaxis.overlaying` | missing (only the y specs have it) | `'y' \| false`, on the shared `AxisLayout` |

**`legend.itemclick` is a behavior bug.** In plotly, `itemclick: false` turns off legend clicks. pltly's legend click soloes a trace unless the app passes `disableSoloTrace` (`SvgPlot.tsx`'s `clickEnabled`). So a figure carrying `itemclick: false` silently gets the click behavior it turned off.

The script compares keys only. Value sets can drift too. For example, `AxisLayout.side` and `anchor` are shared by x and y, but `X_AXIS_SPEC` allows only `'bottom'` / `'y'`, so `xaxis: { side: 'left' }` compiles and then throws.

## Changes

1. **No-ops: type them, and mark them `@deprecated`.** This covers `uid` and `meta` on traces; `autosize`, `datarevision` and `revision` on the layout; and `legend.uirevision`.
   - Write each as `/** @deprecated No effect in pltly (…why…). */`.
   - The runtime keeps accepting them, so plotly figures still pass.
   - Editors strike them through, so a TS app sees its dead config. ctbk deleted its `uid`s and `autosize`s once the compiler flagged them; `@deprecated` keeps that nudge without the compile error.
   - Leaving them out of the types on purpose would need an allowlist in the parity test, which is a second source of truth again.
2. **Legend clicks: honor what pltly can do, and reject the rest.**
   - `itemclick?: 'toggleothers' | false`. pltly's click solo is plotly's `'toggleothers'`; `false` turns clicks off, as `disableSoloTrace` does.
   - `itemdoubleclick?: false` turns off double-click's un-solo.
   - Strict mode should throw on `itemclick: 'toggle'`, which hides the clicked trace: pltly doesn't do that.
   - `groupclick` stays a typed no-op (`@deprecated`) until pltly has legend groups.
3. **`legend.visible`:** type it `visible?: boolean`, and draw no legend for `false`, as for `showlegend: false`.
4. **Axes:** split `AxisLayout`'s x and y shapes to match `X_AXIS_SPEC`, `Y_AXIS_SPEC` and `Y2_AXIS_SPEC`. The x shape has no `overlaying`, `side: 'bottom'` and `anchor: 'y'`. That way value sets agree, not just keys.
5. **A test that keeps them in parity.** Make `tmp/schema-parity.mjs` a vitest test that asserts the exact list of differences is `[]`; it should fail naming the attribute when either side gains one. Prefer this over `satisfies SpecFor<T>` on each spec object: the specs compose by spread (`...TRACE_COMMON`, `...AXIS_SPEC`), and spread members escape `satisfies`' excess-property check. If it's cheap, extend the test to string-literal value sets, which would catch `side` / `anchor`.

## Acceptance

- The parity test passes with `[]`. Adding a key to only one side makes it fail with that attribute's path.
- `legend: { itemclick: false }` turns off click soloing (test), and `itemclick: 'toggle'` throws in strict mode.
- `xaxis: { overlaying: false }` and `xaxis: { side: 'left' }` don't compile.

## Then in ctbk

Bump pltly (`pds gh pltly`). ctbk sets none of these attributes now, so nothing else changes there.

## As built

**The parity test** is `src/svg/schema-parity.test.ts`, the script made a vitest test:
- It walks `SCATTER_SPEC`, `BAR_SPEC` and `LAYOUT_SPEC`, plus `SHAPE_SPEC`, `IMAGE_SPEC` and `ANNOTATION_SPEC`, which the script missed because `LAYOUT_SPEC` checks `shapes` / `images` / `annotations` with a function.
- It compares literal value sets wherever the runtime check is a list of literals. A list against an open type counts too: `margin.pad: [0]` against `pad?: number` is a difference.
- A row names the side and the path: `runtime only: layout.legend.visible`, `types only: layout.xaxis.side = "left"`.
- It passes with `[]`, in about 0.3 s.
- A self-test on an inline fixture asserts the exact rows for each kind of difference (key, value, `IGNORED`, nested object, open type). So a broken walker fails, rather than passing by finding nothing. The walker also throws when a named spec or type is missing.

Before the fixes it found 26 differences: the 13 above, plus these.
- x / y `side` and `anchor` value sets, as the spec expected.
- `yaxis.overlaying = 'y'`: types only; the runtime takes only `false`.
- `margin.pad`: the types took any number, the runtime only `0`. It's now typed `pad?: 0`.
- `name` on shapes, images and annotations, and `editable` on shapes: runtime only. They're now typed `name?: string` and `editable?: false`.
  - `name` isn't `@deprecated`: an annotation's comes back in click / hover events, and pltly's own notes name their shapes and markers `pltly-note:<id>`.
  - The runtime now checks it's a string, where it was `IGNORED`.

**Changes 1–4**, as specced:
- **No-ops:** `uid` and `meta` on traces; `autosize`, `datarevision` and `revision` on the layout; `legend.uirevision` and `legend.groupclick`. Each is typed with a `@deprecated` note saying why it does nothing.
- **Legend clicks:** `itemclick?: 'toggleothers' | false` and `itemdoubleclick?: false`. The runtime rejects other values: `itemclick: 'toggle'` throws in strict mode, and so does `itemdoubleclick: 'toggleothers'`.
  - `false` turns clicks off in `<SvgPlot>`, and in `<Plot>` on the plotly backend too.
  - plotly fires `plotly_legendclick` whatever `itemclick` is. So `<Plot>`'s own handler soloed there anyway, and the backends would have disagreed.
- **`legend.visible: false`:** `showsLegend` returns `false` (plotly's `groupDefaults`). The unified hover box still takes the legend's colors, as in plotly.
- **Axes:**
  - `AxisLayout` is now what every axis takes.
  - `XAxisLayout` (`side?: 'bottom'`, `anchor?: 'y'`), `YAxisLayout` (`side?: 'left' | 'right'`, `anchor?: 'x'`, `overlaying?: false`) and `Y2AxisLayout` (`overlaying?: 'y' | false`) add their own fields.
  - Keeping `AxisLayout` as the shared part keeps hbt compiling: its `yearTicks(): AxisLayout` is spread into an `xaxis`, which a wide `side` would break.

**Tests:**
- Unit: the parity test and its self-test.
- Type tests (`@ts-expect-error`), each also checked against strict mode's verdict: `xaxis: { overlaying: false }`, `xaxis: { side: 'left' }`, `xaxis: { anchor: 'x' }`, `yaxis: { overlaying: 'y' }`, `yaxis2: { side: 'bottom' }`, `itemclick: 'toggle'`, `itemdoubleclick: 'toggleothers'`.
- Strict mode passes a figure that sets every no-op, and `showsLegend` is checked with `legend.visible`.
- e2e: a new `item-click-off` interaction fixture.
  - The mouse and touch parity suites run it on both backends.
  - A state-machine test asserts that a click pins nothing (hover still fades).
  - Negative controls: without the `SvgPlot` change, all three fail; without the `<Plot>` change, both parity tests fail.
- hbt, ctbk (`wt/alerts-cas`) and crashes (`wt/svg`): 0 new type errors (`pnpm check-consumer`).
