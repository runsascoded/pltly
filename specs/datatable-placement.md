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
