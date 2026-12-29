# Data table: buttons in an existing row, as icons; columns for parts of a series

From crashes (2026-12-28), after `data-table.md` shipped. The user: "I did want to suggest putting the Table/CSV chips on some existing row, not just their own (right-aligned, when they'dve fit alongside other info). also icons could make them more compact?" And, on the homicides chart passing its own `table`: "why? can't it get common bits done by pltly, like all the other plots?"

## 1. Buttons where the chart already has a row

`<PlotDataTable>` renders its own flex row (`justify-content: flex-end`) above the table, so every crashes chart gains a row under its controls. Most charts already have a row the buttons fit on: the controls gear and mode buttons (crashes' YTD: "Last 12mo / 1-week / YTD / Faded / Full" + window input), the subtitle line, or the legend row.

- **Split the parts**: `useDataTable(opts)` → `{ buttons: ReactNode, panel: ReactNode, open, setOpen }`, with `<PlotDataTable>` staying the both-in-one wrapper. A consumer renders `buttons` in its own row (`margin-left: auto` puts them at its right end) and `panel` under the chart.
- **Or a slot**: `<Plot datatable={{ buttons: 'legend' | 'controls' | HTMLElement }}>` for rows pltly itself renders (the legend row; `ControlsGear`-style toolbars if pltly gains one).
- **Wraps when it doesn't fit**: the buttons stay right-aligned on the row when there's room, and wrap to the row's end below otherwise. No overlap at 360px.

## 2. Icons

- Compact buttons: a table/grid icon and a download icon (inline SVG, `currentColor`), about 1.6em square, with the text "Table" / "CSV" as the accessible name and an rTT (floating-ui) tooltip, not `title`. Option `labels: 'icons' | 'text' | 'both'` (default `icons` in a shared row, `both` alone).
- The table toggle keeps `aria-expanded`; the open state shows (filled or pressed style), not just a caret.

## 3. Columns for parts of a series

crashes' homicides chart draws one series as two stacked traces, the counted part and the estimated part (hatched, `base` = the counted part), both named "Homicides" so the legend treats them as one. `figureTable` sums same-named bars into one "Homicides" column, which is right, but the chart also wants "of which estimated" as a column, so it builds its own `DataTable` (`www/src/njsp/HomicidesComparisonPlot.tsx:591`).

- **`meta: { table: { part: 'estimated' } }`** on a trace that's part of a named series: the series' column stays the sum, and a column "Homicides (estimated)" (`${name} (${part})`, or `meta.table.column` to name it) follows it with that trace's values.
- **Blank, not 0**: a row where every trace of a column has `null` (or the trace marks the point missing) shows blank and writes an empty CSV cell. The homicides chart then passes `null` for years without reports, instead of 0 with no bar.
- With both, crashes drops the homicides chart's own table, and every chart's table comes from its figure.

## Acceptance

- `useDataTable` and the slot place the buttons in a consumer row; crashes' YTD chart shows them on its mode-buttons row at desktop width and wraps them at 360px.
- Icon buttons have accessible names and tooltips; keyboard and screen-reader behavior unchanged.
- `figureTable` unit tests for `part` columns and all-null cells; crashes' homicides chart's figure table equals its current hand-built one.

## Done

- **`useDataTable(opts)`** → `{ buttons, panel, open, setOpen, table }` (`src/react/PlotDataTable.tsx`, exported from `pltly/react`, `pltly/react/svg` and `pltly`). `buttons` is a `.pltly-datatable-buttons` span with `margin-left: auto`: in a row with `display: flex; flex-wrap: wrap` it sits at the row's right end, and at the right end of the next line when the row is full. `panel` is the table (`.pltly-datatable`) while open, else `null`. `<PlotDataTable>` (and `datatable` on both backends' `<Plot>`) is still both in one, in a row of its own.
- **No slot.** `datatable: { buttons: HTMLElement }` would need `createPortal`, making `react-dom` a hard dependency of `pltly/react` / `pltly/react/svg` (it's an optional peer, for `pltly/svg/static`), and pltly renders no HTML legend or controls row for `'legend'` / `'controls'` to name. The hook covers every row an app renders itself.
- **Icons**: a grid (Table) and an arrow onto a tray (CSV), inline SVG in `currentColor`. `labels: 'icons' | 'text' | 'both'`: `useDataTable` defaults to `'icons'` (1.6em squares), `<PlotDataTable>` to `'both'`. Icon-only buttons are named "Table" / "CSV" (`aria-label`) and show a tooltip (`.pltly-datatable-tip`: "Show the numbers as a table" / "Hide the table", "Download the numbers (<file>.csv)") below them while a pointer is over them or a keyboard's focus is on them; a tap leaves none. It's a small built-in tooltip, not floating-ui (pltly doesn't depend on it; the buttons sit at a row's right end, so the tip is right-aligned under them). While the table shows, the Table button is filled (`--pltly-datatable-pressed`), with `aria-expanded` as before. The ▸ / ▾ caret is gone.
- **`meta: { table: { part: 'estimated' } }`**: the trace still counts toward its series' column, and a column of its own ("Homicides (estimated)"; `meta.table.column` names it otherwise) follows that column. A Total leaves parts out.
- **Blank, not 0** already held: a cell where every trace of its column has `null` (or no point at that x) is blank in the table and empty in the CSV, and so is its Total. Now tested.
- crashes' homicides chart, from its figure: pass `null` (not 0) for both homicide bars in a year with no reports, and `meta: { table: { part: 'estimated' } }` on the estimated trace; then `datatable` (or `useDataTable`) gives `Year, Car crash deaths, Homicides, Homicides (estimated), Ratio (×)`. Differences from the hand-built table: the headers "Homicides (estimated)" and "Ratio (×)" (the y2 axis' `ticksuffix`), and the CSV keeps values as plotted (`csv: 'rounded'` rounds them as the table shows them, to 2 decimals). The "Ratio range" band (`fill: 'toself'`) stays out.
- Tests: `src/core/table.test.ts` (a homicides-shaped figure: parts, blank cells, CSV; `meta.table.column`, Total without parts). `e2e/datatable.spec.ts`, on the plot kit's panels (`demo/plot-kit.html`, both backends): icons on the panel's top row at its right end, named, square; tooltips on hover and on keyboard focus; the pressed style; the table under the plot; a full row wraps them to the right end of its next line; a phone tap opens the table with no tooltip. Negative controls (each fails its tests): no part column; a Total counting parts; no `margin-left: auto`; no focus tooltip; no pressed style.
