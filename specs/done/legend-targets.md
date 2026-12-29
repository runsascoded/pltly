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

## Progress

Phases, a commit each: (1) the SVG legend and (2) the plotly backend, (3) shapes as legend items, (4) the HTML `<LegendItem>` and keyboard.

### 1–2: both backends' legends

- `layout.legend.swatch` / `legend.label`: `{ click?: 'pin' | 'toggle' | false, hover?: 'trace' | 'group' | false }`. Unset, each takes `itemclick` (`false` → nothing, `'toggle'` → toggle, else pin) and hovers its trace, so legends without them act as before. `itemclick: 'toggle'` is new (plotly's default, which pltly's legends left out). There's no separate `'solo'` action: pltly's click pins (and `soloMode` decides whether the others fade or hide), so `'pin'` covers it. (`src/interaction/legend-targets.ts`)
- **Toggle**: the trace goes `legendonly` (its shadows, `showlegend: false` traces of its `legendgroup`, with it), and its swatch is drawn hollow: fills and markers outlined, a line dotted. Hiding the pinned trace unpins it, and a hidden trace isn't hovered. Clicking a hidden trace's label (with `click: 'pin'`) shows and pins it. The axes refit what's shown, as with plotly's own toggle (on the plotly backend a toggle rebuilds the layout, which drops the ranges plotly pins after the fade's restyles). `hiddenTraces` / `onHiddenTracesChange` control the set (by name); without them `<Plot>` keeps its own.
- **Group hover**: `hover: 'group'` lights up every trace of the item's `legendgroup` (through `fadeTargets` / `traceActivity`, which take `{ group }`), while nothing is pinned.
- **`onLegendItem`**: `{ trace, curveNumber, legendgroup, target: 'swatch' | 'label', kind: 'hover' | 'unhover' | 'click' }`, before pltly's own action; `false` skips it. With `onLegendItem` (or parts that differ), each item has two hit regions.
- **`legend.showall`** (with a part that toggles): a last item, "Hide all" while any trace shows, else "Show all". No symbol, no hover, no `onLegendItem` events, never faded. On plotly it's a trace of no data (`meta: 'pltly-legend-showall'`), last by `legendrank`.
- **Plotly backend**: plotly's toggle rect covers the item, so the part is the pointer's x against the text's left edge (`legendTargetAt`), on `plotly_legendclick` and on `mousemove` (`useLegendHover`, whose hovered item is kept across plotly's legend redraws). pltly answers every legend click it handles with `false`, so plotly's own toggle never runs. Hollow swatches are restyled after each render.
- Tests: `src/interaction/legend-targets.test.ts`, `schema-parity.test.ts`; `e2e/legend-targets.spec.ts` (both backends: swatch toggle with hollow swatch, label pin, swatch → label hover events, pinning a hidden trace, hiding the pinned one, Hide / Show all, `itemclick: 'toggle'`, group hover, an `onLegendItem` veto); demo fixtures `legend-toggle`, `legend-toggle-all`, `legend-group-hover`, which `svg-interaction-parity.spec.ts` also runs (its "glide" step now dispatches at each item's center, on the element there, so split items get it).

### 3: shapes as legend items

- `layout.shapes[i].showlegend` (with `name`, `legendgroup`, `legendrank`, `visible: 'legendonly'`, as plotly has them): an item after the traces' (plotly's order). A line shape's swatch is its line, a rect's or path's a square in its fill, outlined in its line. The SVG backend now draws them; the plotly backend already did.
- **Toggle**: the shape goes `legendonly`, and so does every shape without an item (`showlegend` unset or `false`) in its `legendgroup`, once that group's items (traces' or shapes') are all hidden: a holiday's ticks follow its one item. A trace's group's shapes follow the trace the same way. `withHiddenShapes` (`src/interaction/legend-targets.ts`) on both backends; `legendNames` counts shape items, so "Hide all" hides them too.
- **No pin, no highlight**: a shape's item only toggles. A label or swatch whose click is `'pin'` does nothing of pltly's, and hovering lights nothing up; the app does those through `onLegendItem`, whose event for a shape's item has `shape` (its index in `layout.shapes`) and `curveNumber: -1`.
- **SVG legend**: shape items' indices are `-2 - i` (`shapeItemTrace` / `itemShape` in `src/svg/legend.ts`), below "Show all"'s `-1`. `showsLegend` counts a shape item twice, as plotly does (its `showlegend` is always explicit), so one shape item shows the legend. Shape paths carry `data-index` (plotly's attribute).
- **Plotly backend**: a click on a shape's item is told apart by `event.node.__data__[0].trace._isShape` (plotly's `curveNumber` there is the shape's index). Its hidden shapes are applied in `mergedLayout`.
- Tests: `legend-targets.test.ts` (which shapes hide, by item and group), `legend.test.ts` (shape items' symbols, order, `showsLegend`); `e2e/legend-targets.spec.ts` (both backends: a swatch hides a holiday's ticks, the label is the app's and its events carry the shape, a pinning label doesn't pin a shape, Hide / Show all); demo fixtures `legend-shapes`, `legend-shapes-pin`.

### 4: the keyboard, touch, and the HTML `<LegendItem>`

- **SVG legend keyboard** (`src/svg/LegendLayer.tsx`), when it has handlers: one tab stop (the pinned item's, else the last focused, else the first), as `<PieChart>` does. Focus hovers the item's label (`onLegendItem` hears it), arrows / Home / End step and wrap, Enter / Space click the label, Shift+Enter / Space the swatch, Escape leaves. Only keyboard focus (`:focus-visible`) counts: a click focuses the item too, but its pointer has already hovered its part. A focus ring (`.pltly-legend-focus`) in the legend's text color, and a scrolling legend brings the focused item into view (the least scroll, but the first and last items to either end). Items are `role="button"` with `aria-pressed` and `aria-label`. `aria-pressed` is whether the item is pinned when a part pins (a shape's item never does), else whether it's shown when a part toggles (crashes' /days: shape items whose swatch marks a holiday), else absent; where it says pinned, a hidden item's name ends ", hidden".
- **Touch**: with a coarse pointer, hit regions are at least 24px tall (`TOUCH_HIT`), centered on the item; the pin box keeps the item's size.
- **"Hide all" unpins** a pinned trace (both backends), as hiding the pinned trace does.
- **HTML `<LegendItem>`** (`src/react/LegendItem.tsx`): `hidden` draws the swatch hollow (a box outlined, a line dotted; class `pltly-legend-item--hidden`), and `onTarget(target, kind)` gives the swatch (`.pltly-legend-swatch`) and the label (`.pltly-legend-label`) their own hover and click. An item with `onClick` or `onTarget` is a tab stop (`role="button"`, `aria-pressed`; `tabIndex` overrides it; `aria-pressed` is `pinned`, else not `hidden`, as either is given, and a hidden item with `pinned` set has ", hidden" in its name), each item its own: focus hovers the label (`onTarget`), Enter / Space click it, Shift+Enter / Space the swatch.
- Tests: `e2e/legend-targets.spec.ts` (the SVG keyboard; a click isn't a label hover; touch hit heights on an emulated phone; "Hide all" unpins, both backends; `<LegendItem onTarget>` with the mouse and the keyboard, both backends, on the `custom-legend-targets` fixture: the swatch toggles through `hiddenTraces`, the label pins through `useTraceHighlight`), `e2e/legend-scroll.spec.ts` (the keyboard scrolls the focused entry into view).

### After: tips (crashes' /days)

- **`legend.swatch.tip` / `legend.label.tip`** (both backends): a string, `%{name}` the item's name, shown in a small box over its part while the mouse is on it, and the label's while the SVG legend's item has keyboard focus (`src/react/LegendTip.tsx`: `position: fixed`, so nothing clips it; centered over the part, below it when there's no room above, kept in the window; on the item's text color, `--pltly-legend-tip-bg` / `-fg` override it). Touch screens get none (`(hover: hover)`), since a tap's emulated hover would leave one up. Different tips split the parts' hit regions on their own. The SVG items' `aria-description` has the label's tip, then the swatch's ("Shift+Enter: …").
- **`legendTip`** (a prop, both backends; a function stays out of the layout, which is data): `(item, target) => string | null`, with `item` as `onLegendItem` has it plus `hidden` and `pinned`, asked again each render, so a click that changes the item changes its tip under the pointer (crashes' /days: "Mark Easter on each row" while hidden, "Hide Easter's marks" while shown; a lined-up day's label "Back to columns by date"). Over the layout's strings; with it, every item has a region per part.
- Tests: `e2e/legend-targets.spec.ts` on the `legend-tips-fn` fixture (crashes' setup: the tip changes as the swatch hides its shapes; `aria-description` follows) and `legend-tips-fn-alike` (both parts toggle; `legendTip` splits them), and on the `legend-tips` fixture (both parts pin, so only the tips split them): each part's text, over its part, in its text color, gone on leaving, both backends; the keyboard's, and `aria-description`, SVG. `legend-targets.test.ts`: `legendTip`, `hasTips`, `partTip`, the split.

## Done

All four phases. What crashes `/days` can do now, in place of `HolidayLegend`: give each holiday's first tick `name` + `showlegend: true` and the rest its `legendgroup`, set `legend.swatch.click: 'toggle'` and `legend.label.click: false`, and handle the label's click in `onLegendItem` (`e.shape` is the item's shape; `e.target === 'label'`). `legend.showall` adds "Hide all" / "Show all".

Left out, for a later spec if wanted:
- **Custom `legendItem` renderers** keep one hit region (pltly can't tell where an app's drawing puts its swatch).
- **The plotly backend's legend** takes no keyboard: plotly draws it, and pltly only routes its pointer events.
- **The HTML `<LegendItem>`** has no 24px touch minimum (its size is the app's CSS), and each item is its own tab stop: no single roving one for a `<LegendRow>`.
