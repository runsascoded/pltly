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
- **Labels** (`pieLayout`, `labels: 'auto'`): each wedge's text inside it where it fits, else outside on a leader: out from the edge, then across to a column each side. Outside labels are spread so they don't overlap, and when they can't all fit, the smallest wedges' are left out. The legend and the active wedge's details still name those. `rotation: 'auto'` (the default) turns the pie so the wedges labeled outside center on 3 o'clock, where their labels fan out up and down beside them; sorted largest first from 12 o'clock, they'd all sit near 11 o'clock, stacked down one side on long leaders. The radius leaves room for the outside labels (no less than a quarter of the box's smaller side), and the pie and its labels are centered in the box. Inside text goes at the wedge's visual center for its box: the point on the wedge's bisector where the box is farthest from the rim, the hole and both sides (about half the radius for a big wedge, out toward the rim's wider part for a narrow one), if that's 3px clear. A fixed fraction of the radius (0.6, first) put big wedges' text near the rim and off to one side. Default text: the percent inside; outside, the name and percent on one line (just the percent with a legend). `'inside'` drops labels that don't fit; `'outside'` puts them all outside; `'none'`.
- **Legend**: rows of swatch, name, value (`legendValue`, default `fmtNum`) and percent, beside the pie (`'right'`) or below it (`'below'`). `'auto'` picks whichever leaves the pie more room, so phones get it below.
- **Picking**: hovering a wedge or legend row with a mouse, or focusing it, makes it active; a click, tap, Enter or Space pins it; a click or tap anywhere else (`useOutsideDismiss`) unpins it. The active wedge pulls out (`pull`, 6px), the others fade (`fadeOpacity`, default `DEFAULT_FADE_OPACITY`; outside labels and legend rows to 0.5, to stay readable), its legend row goes bold, and a donut's middle shows its name, value and percent (`center`; else the total). Touch doesn't hover, so a tap pins. `pinned` / `onPinnedChange` control the pin; `onActiveChange` reports the active slice.
- **Colors**: text and leaders from `--pltly-text`, separators from `--pltly-paper-bg` (as `SvgPlot`'s), text inside a wedge white or `#444` by its fill (`contrast`).

## Testing

- **Gallery** ([`src/gallery/`]): each chart in [`pie.tsx`][gallery pie] drawn in Node with text measured from the Inter fixtures, and compared with its SVG in `svg/`. [`README.md`][gallery README] shows them all, so GitHub renders the gallery as a page, and a change's diff shows the SVGs before and after. `pnpm vitest run src/gallery -u` rewrites them after a deliberate change. The demo's `pie.html` draws the same charts live. Nine charts: labels outside; with a legend; a donut with its total in the middle; a pinned wedge on a dark page; two pies sized by their totals; a phone's width; too many to label; path-style glyphs; one slice.
- **Unit** ([`pie.test.ts`]): wedge order, angles and colors; paths (pie, donut, large arc, disc, ring); `areaScale`; inside vs. outside; the turn to 3 o'clock and the leader; inside text where its box is as far from the rim as from the nearest side (hand-computed for 50 / 50 and 75 / 25); the radius and centering; a given rotation kept; dropping the smallest outside labels when crowded; `labels` modes; `scale` and `hole`; one slice; the legend's placement and rows. Negative controls: without the turn, the 3 o'clock and centering tests fail; without dropping, the crowded test fails. At a fixed 0.6 of the radius, the inside-text test fails.
- **E2E** ([`e2e/pie.spec.ts`]): hover picks and leaving lets go; a click pins until clicked again or something else is clicked; a pinned wedge stays active while another is hovered; legend rows pick as wedges do; focus picks and Enter pins; a tap pins and a tap elsewhere unpins. Negative control: without `useOutsideDismiss`, the click-elsewhere and tap-elsewhere tests fail.

## Next

1. **hccs-funds**: replace its recharts pies with `PieChart` (`legend="below"`, `areaScale`, `labels="inside"`, as the gallery's "Two pies" chart). Spec written: funds `specs/pltly-pie.md` (2026-12-26).
2. **380nwk**: its one plotly pie (`ExpenseBreakdown.tsx`, through pltly's `<Plot>`) becomes `<PieChart>`, with a bump off its 2-month-old GitLab pin (no new type errors). `pltly/pie` needs nothing from either plot backend, so this doesn't wait for 380nwk to move to the SVG one. Spec written: 380nwk `www/specs/pltly-pie.md`. Mapping `type: 'pie'` traces in `<Plot backend={SvgBackend}>` onto `PieChart` is possible later, if a figure-driven app wants it.
3. **path**: its station glyphs could use `wedgePath` and `areaScale`; the tweened angles stay path's, unless `PieChart` learns transitions. Map helpers (markers, panes) belong in an entry of their own, if anywhere in pltly.
4. Not yet: angle transitions; showing a dropped label's text for a pie with no hole and no legend (a tapped wedge has nowhere to say what it is); arrow keys between wedges; a title; outside labels in their wedge's color.

[`svg-backend.md`]: svg-backend.md
[`pie.ts`]: ../src/pie/pie.ts
[`PieChart.tsx`]: ../src/pie/PieChart.tsx
[`pie.test.ts`]: ../src/pie/pie.test.ts
[`src/gallery/`]: ../src/gallery
[gallery pie]: ../src/gallery/pie.tsx
[gallery README]: ../src/gallery/README.md
[`e2e/pie.spec.ts`]: ../e2e/pie.spec.ts
