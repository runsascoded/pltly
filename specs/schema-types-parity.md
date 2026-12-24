# The SVG schema's types and runtime spec accept the same attributes

From ctbk, 2026-12-24, after it moved its charts' types from plotly's `Data` / `Layout` to `pltly/svg`'s `Trace` / `Layout`.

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
