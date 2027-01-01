# Label options: a fixed set, with reasons, so toggles don't change width

From the hbt session (`~/c/hccs/hbt`), 2026-12-20.

## Problem

`labelModes(mode, value, pctOf)` returns only the labels a plot offers: `['in', 'out', 'off']` for stacked counts, `['in', 'off']` for stacked shares of the total, `[]` for lines. A toggle built from it changes its button count as the plot's mode or value changes. In a centered control row, that shifts every button: in hbt, clicking `%` on the hourly chart removed "Above", the row shrank, and `#` / `%` jumped out from under the cursor. Switching bars ↔ lines removed the whole label group the same way.

hbt fixed this locally (`8af12c9`, `LabelToggle` in `www/src/components/PlotToggles.tsx`): it always shows off / in / out, and disables the ones that don't apply, with a tooltip saying why. That logic restates `labelModes`' rules, and every consumer that builds a label toggle would have to find and work around the same thing. It belongs next to `labelModes`.

## Fix

1. **A fixed option list with reasons**, in `pltly/core` beside `labelModes`. For example:

   ```ts
   type LabelOff = 'lines' | 'total' | 'narrow'   // lines have no labels; every stack is 100%; bars too narrow
   interface LabelOption { mode: LabelMode; off?: LabelOff }
   /** All three label modes, in display order (`off`, `in`, `out`), each with why it's unavailable, if it is. */
   function labelOptions(mode: PlotMode, value: ValueMode, pctOf?: PctOf, unfit?: readonly LabelMode[]): LabelOption[]
   ```

   `seriesTraces` could also return it (it already knows `unfit`), so a chart needs one call. Keep `labelModes` for defaults and `resolveLabels`.
2. **The rule, in `plot-kit.md`'s toggle section**: plot toggles keep a fixed set of options; an option that doesn't apply in the current state is disabled with a tooltip saying why, never removed. That applies to the label toggle now, and to any toggle pltly ships later (see `controls.md`; tk's planned shared toggle already supports disabled options with tooltips).

The exact API is up to you. hbt is the only consumer of `labelModes` and `unfit` today, so it can change without regard to compatibility.

## hbt, once it lands

Replace `labelOff` in `PlotToggles.tsx` with `labelOptions` (or `seriesTraces`' result), mapping each reason to its tooltip text: "lines have no value labels", "every stack is 100%", "the bars are too narrow here". Tell the hbt session, or leave a spec in `~/c/hccs/hbt/specs/`.

## As built (2026-12-21)

As proposed, in `pltly/core` (`src/core/plot-modes.ts`):

```ts
type LabelOff = 'lines' | 'total' | 'narrow'
interface LabelOption { mode: LabelMode, off?: LabelOff }
const LABEL_MODES: readonly LabelMode[]  // ['off', 'in', 'out']
function labelOptions(mode: PlotMode, value: ValueMode, pctOf?: PctOf, unfit?: readonly LabelMode[]): LabelOption[]
```

- `'off'` is never disabled. Of the others, the first reason that applies wins: `'lines'`, then `'total'` (the plot doesn't offer the mode: above, when every stack is 100%), then `'narrow'` (in `unfit`).
- `seriesTraces` returns it as `labelOptions`, beside `labels` and `unfit` (kept, since `labelModes` / `unfit` still describe what was drawn).
- The rule is in `plot-modes`' `labelOptions` docstring, the README, and `specs/done/plot-kit.md` (the `LabelToggle` row, and a "Toggles keep a fixed set of options" note).
- Demo: `demo/plot-kit.html`'s label buttons are always all three; those disabled show why in a caption under the controls. [`plot-kit.spec.ts`] checks that `%` and lines disable the right buttons, with their reasons, and that the next control group doesn't move.

[`plot-kit.spec.ts`]: ../../e2e/plot-kit.spec.ts
