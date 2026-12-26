# `pltly/pie`: pies compared by `areaScale` start from different radii

From the hccs-funds session (`~/c/hccs/funds`), 2026-12-26, while adopting `PieChart` there (funds `specs/done/pltly-pie.md`).

## Problem

`pieLayout` fits the pie in the room its legend leaves (`box`), then multiplies that radius by `scale`. With `legend="below"` (or `"right"`) that room depends on the legend's size, so two pies whose legends have different row counts start from different radii, and `scale={areaScale(total, maxTotal)}` no longer makes their areas compare as their totals do. Their centers (`cy = box.height / 2`) don't line up either.

- **funds**: income has 5 rows and expenses 11. In two 444 × 360 boxes, the pie boxes would be 444 × 244 and 444 × 124, so the radii before scaling are 114 and 54. With areaScale applied, expenses would be drawn at about an eighth of income's area, though its total is 56% of income's.
- **The gallery's "Two pies, sized by their totals"** (`src/gallery/pie.tsx`) has the same bug, just smaller: INCOME has 5 rows and SPENDING 6, at height 306. The pie boxes are 190 and 170 tall, so the radii before scaling are 87 and 77. Spending's pie is about 11% too small in radius, or 22% in area, and the two centers are 10px apart.

## What funds does meanwhile

Each chart's height is `PIE_BOX + legend.height`, which gives every pie box the same size. `legend.height` comes from a probe: `pieLayout(slices, { width: 1000, height: 1000, font, measure: () => ({ width: 0, height: 0 }), legend: 'below' }).legend.height`. The probe works because the legend's height doesn't depend on text widths. It ties funds to that internal fact, so funds should drop the probe once pltly has a way to do this itself.

## Options

1. **`radius`** (px): the full radius before `scale`, used instead of fitting the box when it's given. Apps that compare pies pass one value, from the smallest box they lay out. This is simple, but it puts the fitting on the app.
2. **`pieHeight`** for `legend="below"`: the pie's room above the legend. The chart's height becomes `pieHeight + LEGEND_GAP + legend height`, and a helper (`pieChartHeight(slices, opts)`) or `PieChart` itself computes it. Pies given the same `pieHeight` and `width` get the same radius and line up by center, which is the funds layout.
3. **A helper** that lays out several pies together (`comparePies([...])`), fitting the smallest box and applying `areaScale` itself.

Whichever lands, fix the gallery chart with it, and add a unit test: two pies with different legend lengths and `scale` 1 get equal radii.

## Smaller things seen

- `fmtPct` prints `0%` for a slice that isn't zero. In funds, Travel is $40 of $189,698 (0.02%), and the legend row next to it says 0.1% for $175. Printing `<0.1%` would say what it is.
- A wedge's `aria-label` uses `fmtNum` (`Staff / Contractors: 151k (80%)`), but its legend row's uses `legendValue` (`$151,100`). The wedge's label should use `legendValue` when one is given.
- `PieChart` doesn't size itself to its container yet. funds measures each column with `useContainerWidth`, as the spec suggested. A `width="auto"` (or a `ResponsivePieChart`) would save every app that step.
