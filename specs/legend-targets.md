# Legend items with two targets: the swatch and the label

From crashes (2026-12-28). The user: "awaire distinguishes actions on the swatch vs the label, right? pltly should support that, and maybe we adopt it here to either highlight one or align one (and view/hide all?)".

## What happens now

- An SVG legend item is one `<g>` with one transparent hit rect over symbol and text (`src/svg/LegendLayer.tsx:105-108, 129`). Hover highlights, click pins/solos, double-click resets (`SvgPlot.tsx:382-409`, `useSoloTrace.ts`). Custom `legendItem` renderers draw under the hit rect, so they can't take part-specific events. The HTML `<LegendItem>` also has one `onClick` (`src/react/LegendItem.tsx:112-119`).
- `itemclick: 'toggle'` (hide/show) isn't supported (`src/svg/schema.ts:642-647`), and `onLegendClick` throws on the SVG backend (`SvgBackend.tsx:47-56`).
- awair's `CustomLegend` (`$c/awair/www/src/components/CustomLegend.tsx:30-85`) splits targets for hover only: the swatch highlights its trace, the name its device (a group), the metric control its axis.

## Proposal

- **Separate hit regions** for the swatch and the label in both legends (SVG and HTML), each with its own hover and click action:
  ```ts
  legend: {
    swatch?: { click?: LegendAction, hover?: 'trace' | 'group' | false },
    label?: { click?: LegendAction, hover?: 'trace' | 'group' | false },
  }
  type LegendAction = 'toggle' | 'solo' | 'pin' | false
  ```
  Default (unchanged behavior): both targets hover = highlight the trace and click = pin/solo. A suggested pair: swatch click = `toggle` (hide/show, the swatch shown hollow when hidden), label click = `solo`/`pin`.
- **Group hover**: `'group'` highlights every trace sharing the item's `legendgroup` (awair's device/metric case).
- **A callback for anything else**: `onLegendItem?: (e: { trace, curveNumber, target: 'swatch' | 'label', kind: 'click' | 'hover' | 'unhover' }) => boolean | void`; returning `false` skips the built-in action. crashes' `/days` uses this to line a heatmap's rows up on the holiday whose label is clicked, and to show or hide its marks from the swatch. That page now renders its own HTML legend for this (`www/src/days/HolidayLegend.tsx`), which should become a pltly legend.
- **Show / hide all**: an optional last item ("Show all" / "Hide all") when swatch click is `toggle`.
- **Visuals**: hit regions at least 24px tall on touch; a hidden trace's swatch hollow; a pointer cursor and focus ring on each target; arrow keys step items (as now), and Space/Enter act on the label, Shift+Space on the swatch (or one tab stop per target, decided in review).
- **Shapes and annotations as legend items**: `/days` marks holidays with shapes (ticks above and below a cell), not traces. A legend item that represents a set of shapes (`shapes[].legendgroup` + `name`, plotly ≥ 5.15 has `shape.showlegend`/`legendgroup`/`name`) would let it use the pltly legend without fake traces.

## Acceptance

- Both legends: swatch and label respond separately per the config, and `onLegendItem` reports the target. Unit tests on the event routing, an e2e test of swatch-toggle + label-solo on a line chart and on `shape` legend items.
- crashes `/days` replaces `HolidayLegend` with the pltly legend.
