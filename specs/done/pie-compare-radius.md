# `pltly/pie`: pies compared by `areaScale` start from different radii

From the hccs-funds session (`~/c/hccs/funds`), 2026-12-26, while adopting `PieChart` there (funds `specs/done/pltly-pie.md`).

**Status (2026-12-26): done**, in pltly (see [Resolution](#resolution)).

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

## Resolution

Options 1 and 3 together. `pieHeight` (option 2) alone wouldn't do: outside labels also shrink a fitted radius, and only for the pie that has them.

- **`radius`**: the radius at `scale` 1, instead of fitting the box. The pie gets room of its own at the top, `2 · (radius + label room)` tall, where the label room (a leader and a line, above and below) is kept whenever `labels` may put any outside, whatever the data. A legend below goes under that room, one on the right is centered beside it, and `height` defaults to what they need. So pies with the same `radius` have the same center and their legends start level, whatever their lengths.
- **`fitRadius(pies, { width, height, … })`**: the largest `radius` at which each pie, at its `scale`, fits `width` × `height` with its labels (its legend goes outside that box). It takes `PieChart`'s options (`font`, `measureText`).
  ```tsx
  const pies = [{ slices: income, scale: areaScale(totalIncome, max) }, { slices: expenses, scale: areaScale(totalExpenses, max) }]
  const radius = fitRadius(pies, { width: w, height: 240, legend: 'below', labels: 'inside', font })
  <PieChart slices={income} width={w} radius={radius} scale={pies[0].scale} legend="below" labels="inside" font={font} />
  ```
  The gallery's "Two pies" chart does this. With a radius, `PieChart`'s `height` can be left out, so in a flex row the columns are as tall as their legends.
- **Found on the way**: whether a label fits inside was checked at the radius before `scale`, so a scaled-down pie dropped labels that no longer fit, instead of moving them outside; now it's checked at the drawn radius. And the turn to 3 o'clock is skipped when the outside wedges point opposite ways (it parked both labels at 12 and 6 o'clock).
- **The smaller things**: `fmtPct` gives `<0.1%` for a nonzero fraction that rounds to 0 (it's in `pltly/core`, so `seriesTraces`' percent labels get it too). A wedge's `aria-label`, and a donut's default middle, use `legendValue`. `PieChart`'s `width` is optional: without it, it measures its container.
