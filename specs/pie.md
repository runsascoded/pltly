# `pltly/pie`: our own pies

**Status (2026-12-26): first slice built**: geometry, label layout, `<PieChart>`, the gallery, e2e tests. No app uses it yet ([next](#next)).

## Why not plotly's `pie`

Phase 3 of [`svg-backend.md`] listed `pie` for 380nwk. Porting plotly's would mean about 1,600 lines of its logic (`traces/pie/plot.js` alone is 1,252), for behavior nobody asked for. The user decided (2026-12-26) that pies get our own design, independent of plotly: plotly's UI isn't precious, and parity is worth its cost only where it buys a test oracle and drop-in adoption for figures apps already have.

So there are no parity tests here. The design is tested against what we want, by unit tests, e2e tests of the interactions, and a gallery of SVGs a person reviews once ([testing](#testing)).

## Who draws pies

| App | Today | What it needs |
|---|---|---|
| 380nwk (`www/www/src/components/ExpenseBreakdown.tsx`) | plotly `pie`: `textinfo: 'label+percent'`, `textposition: 'outside'`, a `hovertemplate`, a title, a horizontal legend | Labels outside, a legend |
| hccs-funds (`src/components/Campaigns.tsx`) | recharts `PieChart`: income and expenses side by side, radii ∝ √total, legend rows of swatch, name, value, percent below each; a tooltip | `areaScale`; that legend |
| path (`www/src/StationsMap.tsx`) | its own SVG: two-wedge glyphs (entries / exits) as Leaflet markers, sized by volume, angles tweened by `requestAnimationFrame`, counts on the wedges | `wedgePath`, `areaScale`; no Leaflet code in pltly |

## Built

[`pie.ts`] (pure) and [`PieChart.tsx`], in their own entry, `pltly/pie`, which imports no plotly.js and none of the SVG backend's code (`pnpm check-dist`); `core/color.ts` and `core/measure.ts` moved out of `svg/` for it.

- **Wedges** (`pieWedges`): positive values only; largest first by default, else in the order given; clockwise from 12 o'clock by default; colors by slice index, so a slice keeps its color however they're sorted. `wedgePath(r0, r, a0, a1)` draws a slice of a pie or a donut, and a disc or a ring for one slice. `areaScale(total, maxTotal)` sizes pies so their areas compare as their totals do.
- **Labels** (`pieLayout`, `labels: 'auto'`): each wedge's text inside it where it fits, else outside on a leader: out from the edge, then across to a column each side. Outside labels are spread so they don't overlap, and when they can't all fit, the smallest wedges' are left out. The legend and the active wedge's details still name those. `rotation: 'auto'` (the default) turns the pie so the wedges labeled outside center on 3 o'clock, where their labels fan out up and down beside them; sorted largest first from 12 o'clock, they'd all sit near 11 o'clock, stacked down one side on long leaders. The radius leaves room for the outside labels (no less than a quarter of the box's smaller side), and the pie and its labels are centered in the box. Inside text goes at the wedge's visual center for its box: the point on the wedge's bisector where the box is farthest from the rim, the hole and both sides (about half the radius for a big wedge, out toward the rim's wider part for a narrow one), if that's 3px clear. A fixed fraction of the radius (0.6, first) put big wedges' text near the rim and off to one side. Whether a label fits inside is checked at the radius it's drawn at (after `scale`), so a scaled-down pie's labels that no longer fit go outside rather than vanishing. The turn to 3 o'clock is skipped when the outside wedges have no mean direction (two opposite ones). Default text: the percent inside; outside, the name and percent on one line (just the percent with a legend). `'inside'` drops labels that don't fit; `'outside'` puts them all outside; `'none'`.
- **Legend**: rows of swatch, name, value (`legendValue`, default `fmtNum`) and percent, beside the pie (`'right'`) or below it (`'below'`). `'auto'` picks whichever leaves the pie more room, so phones get it below. A wedge's `aria-label`, and a donut's default middle, give its value as `legendValue` does. A slice too small to show as a percent reads `<0.1%` (`fmtPct`), not `0%`.
- **Pies to compare** ([`pie-compare-radius.md`], from hccs-funds): fitted to its box, a pie's radius depends on its legend (the room it leaves) and on its outside labels, so `areaScale` alone doesn't make two pies' areas compare as their totals. `radius` (the radius at `scale` 1) skips the fit: the pie gets room of its own at the top, as tall as the radius and its labels need (room above and below for outside labels whenever `labels` may put any there, whatever the data), and a legend below goes under that. `height` then defaults to what the pie and legend need. `fitRadius(pies, { width, height, … })` is the largest radius at which each pie, at its `scale`, fits a box with its labels, its legend outside that box: pies laid out with it line up by center, their legends start level, and their areas compare.
- **Size**: `width` defaults to the container's (measured; nothing draws until it's known).
- **Picking**: hovering a wedge or legend row with a mouse, or focusing it, makes it active; a click, tap, Enter or Space pins it; a click or tap anywhere else (`useOutsideDismiss`), or Escape, unpins it. Letting go shows at once: the wedge just unpinned doesn't count as hovered until the pointer leaves it (`useSoloTrace`, as legends do). The active wedge pulls out (`pull`, 6px), the others fade (`fadeOpacity`, default `DEFAULT_FADE_OPACITY`; outside labels and legend rows to 0.5, to stay readable), its legend row goes bold, and a donut's middle shows its name, value and percent (`center`; else the total). Touch doesn't hover, so a tap pins. `pinned` / `onPinnedChange` control the pin; `onActiveChange` reports the active slice.
- **Colors**: text and leaders from `--pltly-text`, separators from `--pltly-paper-bg` (as `SvgPlot`'s), text inside a wedge white or `#444` by its fill (`contrast`).

## Testing

- **Gallery** ([`src/gallery/`]): each chart in [`pie.tsx`][gallery pie] drawn in Node with text measured from the Inter fixtures, and compared with its SVG in `svg/`. [`README.md`][gallery README] shows them all, so GitHub renders the gallery as a page, and a change's diff shows the SVGs before and after. `pnpm vitest run src/gallery -u` rewrites them after a deliberate change. The demo's `pie.html` draws the same charts live. Nine charts: labels outside; with a legend; a donut with its total in the middle; a pinned wedge on a dark page; two pies sized by their totals (one `fitRadius`, so their centers line up though their legends differ); a phone's width; too many to label; path-style glyphs; one slice.
- **Unit** ([`pie.test.ts`]): wedge order, angles and colors; paths (pie, donut, large arc, disc, ring); `areaScale`; inside vs. outside; the turn to 3 o'clock and the leader; inside text where its box is as far from the rim as from the nearest side (hand-computed for 50 / 50 and 75 / 25); the radius and centering; a given rotation kept; dropping the smallest outside labels when crowded; `labels` modes; `scale` and `hole`; labels checked at the drawn radius; one slice; the legend's placement and rows; with a `radius`, legends of 5 and 11 rows leaving the radius and center alone (where a fitted pie's change), the label room kept, a right legend centered on the pie; `fitRadius` (labels inside, outside, scaled) and the pies laid out with it lining up, areas 1 : 4. Negative controls: without the turn, the 3 o'clock and centering tests fail; without dropping, the crowded test fails. At a fixed 0.6 of the radius, the inside-text test fails. Each of these fails its test: no label room kept; the legend not under the pie; the inside check at the unscaled radius; the turn with no mean direction; `radius` ignored.
- **E2E** ([`e2e/pie.spec.ts`]): hover picks and leaving lets go; a click pins until clicked again or something else is clicked; a pinned wedge stays active while another is hovered; legend rows pick as wedges do; focus picks and Enter pins; a tap pins and a tap elsewhere unpins; a click on the pinned wedge lets go at once, the pointer still on it; Escape unpins, unless the page took it first; with no `width`, the pie follows its container's (the demo's `?q=auto-width`). Negative controls: without `useOutsideDismiss`, the click-elsewhere and tap-elsewhere tests fail; at a fixed width, the container test fails.

## Next

1. **hccs-funds**: replaced its recharts pies with `PieChart` (funds `477fa59`, 2026-12-26), then compared them with `fitRadius` / `radius` instead of a legend-height probe (funds `d4e7122`, on dist `d4e6fc9`): the same layout as the probe's, every year.
2. **380nwk**: its one plotly pie (`ExpenseBreakdown.tsx`, through pltly's `<Plot>`) becomes `<PieChart>`, with a bump off its 2-month-old GitLab pin (no new type errors). `pltly/pie` needs nothing from either plot backend, so this doesn't wait for 380nwk to move to the SVG one. Spec written: 380nwk `www/specs/pltly-pie.md`. Mapping `type: 'pie'` traces in `<Plot backend={SvgBackend}>` onto `PieChart` is possible later, if a figure-driven app wants it.
3. **path**: its station glyphs could use `wedgePath` and `areaScale`; the tweened angles stay path's, unless `PieChart` learns transitions. Map helpers (markers, panes) belong in an entry of their own, if anywhere in pltly.
4. **Two levels** (a nested donut: categories inside, their parts outside), if an app needs one; plotly's `sunburst` goes deeper, and past two levels a treemap reads better. Rings of equal area, not equal thickness: a ring from r₀ to R in n levels has radii r_k = √(r₀² + k(R² − r₀²)/n), so a degree is the same area in every ring and each wedge's area is its value's share at every level (plotly's equal-thickness rings make outer levels look bigger than they are). Outer rings come out thinner: 0.36R and 0.24R for a 0.4R hole and two levels.
5. Not yet: angle transitions; showing a dropped label's text for a pie with no hole and no legend (a tapped wedge has nowhere to say what it is); arrow keys between wedges; a title; outside labels in their wedge's color.

[`svg-backend.md`]: svg-backend.md
[`pie.ts`]: ../src/pie/pie.ts
[`PieChart.tsx`]: ../src/pie/PieChart.tsx
[`pie.test.ts`]: ../src/pie/pie.test.ts
[`src/gallery/`]: ../src/gallery
[gallery pie]: ../src/gallery/pie.tsx
[gallery README]: ../src/gallery/README.md
[`e2e/pie.spec.ts`]: ../e2e/pie.spec.ts
[`pie-compare-radius.md`]: done/pie-compare-radius.md
