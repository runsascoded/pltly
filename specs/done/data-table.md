# Data table and CSV for any chart

Every chart should be able to show the numbers it plots ("Table") and download them ("CSV") with no per-chart code, the way `layout.stacktotals` made stack totals one setting.

## What nj-crashes has now

nj-crashes (`www/src/lib/plotTable.ts`, 76 lines; `www/src/lib/PlotData.tsx`, 62 lines) puts a "▸ Table" toggle and a "↓ CSV" link under each of its 5 charts (live at https://crashes.hccs.dev, under each chart):

- `tracesToTable(traces, { xLabel, include?, total?, formatX? }) → { columns, rows }`:
  - One row per x value. Rows are sorted by value when every x is a number or an ISO date ("2024", "2024-05", "2024-05-01…"); otherwise (categories like "Jan"…"Dec") they keep the order the traces give them.
  - One column per series: by default a trace with a `name` that is shown in the legend (`showlegend !== false`) and not hidden (`visible !== false`). This leaves out helper traces such as 12-month averages and text-only traces.
  - `total`: a "Total" column summing the series, for stacked bars.
  - `formatX`: how each x shows, e.g. a date as "Dec 28".
- `toCsv(table)`, and `PlotData({ name, traces | table })`. `name` (the chart's title and filters) names the file. In the table, numbers get thousands separators and non-integers 2 decimals; the CSV keeps raw values.
- Charts whose traces don't map to columns one to one pass their own `table`. Example: "Traffic Deaths vs. Homicides" draws homicides as two stacked traces (counted, then estimated, both named "Homicides"), plus a ratio line on `y2` whose values carry a window ("2001–2005").

Each chart calls `tracesToTable` in its own `useMemo` and renders `<PlotData>` under the `<Plot>`. That's the per-chart code this spec would remove.

## Proposal

1. **`figureTable(data, layout, opts?) → { columns, rows }`** (pure, exported from `pltly`), generalizing `tracesToTable`:
   - Bar and scatter traces. `orientation: 'h'` bars use `y` as the category and `x` as the value.
   - Traces sharing a `legendgroup` (or, failing that, a `name`) sum into one column. That covers stacked parts like "Homicides", counted + estimated.
   - Excluded: `visible: false` traces, `showlegend: false` helpers, and anything with `meta.table === false`. `visible: 'legendonly'`: excluded by default, `opts.legendonly: true` to include.
   - A "Total" column automatically under `barmode: 'stack' | 'relative'`, summing what `stacktotals` sums.
   - `xLabel` defaults to `layout.xaxis.title`, and the y2 column header can carry its axis' `ticksuffix` ("×").
   - Raw values in `rows`, plus a `format(cell, col)` for display that follows the trace's `yhoverformat` / `hovertemplate` number format where it can, else thousands separators.
2. **`toCsv(table)`** (RFC 4180 quoting).
3. **React: `<Plot datatable={{ name, ...opts }} />`**, or a separate `<PlotDataTable figure={…} name="…" />`, whichever fits pltly's component layering. It renders the toggle, the table (sticky header, scrolls past ~15 rows) and the CSV link under the chart. Style it with classes (`.pltly-datatable`, `-toggle`, `-csv`) the app can theme. The toggle is a real `<button>` with `aria-expanded`.
4. **Escape hatch:** `datatable={{ table }}` for a fully custom table, still getting the toggle, rendering and CSV.

## Acceptance

- nj-crashes can delete `plotTable.ts` and `PlotData.tsx`. Its 4 trace-derived charts give identical tables and CSVs with only `datatable={{ name }}` (plus `formatX` where they use it).
- The homicides chart gets its table from `figureTable` too: the legendgroup merge handles the stacked homicide parts, and the ratio comes out as its own column, without its window text (a CSV of numbers).
- Unit tests for `figureTable`: numeric, date and categorical x; `h` bars; legendgroup merge; legendonly; stack total; helpers excluded.

When it's on a dist branch, tell the crashes session (`/Users/ryan/c/hccs/crashes`) the SHA, and it'll adopt it.

## Done

- **`figureTable(data, layout, opts)`** (`src/core/table.ts`; `pltly/core` and `pltly`), with `toCsv` (RFC 4180: quotes cells with commas, quotes or line breaks) and `csvFileName(name)`:
  - **Series:** bar and scatter (and `scattergl`) traces with a `name`, drawn; `'legendonly'` ones with `legendonly: true`. `orientation: 'h'` bars read rows from `y`, values from `x`. Left out: `meta: { table: false }`, `fill: 'toself'` shapes (a band's outline, not values per x), and `showlegend: false` helpers.
  - **Merging, narrower than proposed:** a column per name and `legendgroup` (headers `Name (group)` where a name repeats across groups), not per `legendgroup` alone. A `showlegend: false` trace joins a shown one only with its name and group. Bars of a column sum (crashes' two "Homicides" traces); a line's parts give their first value at each x (crashes' YTD solid / faded lines). Merging by `legendgroup` alone would have summed crashes' "Drivers (projected)" (`legendgroup: 'Drivers'`, `showlegend: false`) into Drivers, mixing an estimate into the count, and folded σ bands and a smoothed line's raw trace (`buildTraces`) into their series.
  - **Total:** with `barmode: 'stack' | 'relative'` and more than one bar column; it sums the bars only, not a line over them (crashes' monthly "12-mo avg" was in its old Total). `total` forces it on or off.
  - **Rows:** numbers sort; date strings sort unless the axis is `type: 'category'`; `categoryarray` orders categories; otherwise the traces' order. `Date`s become their local date strings.
  - **Headers:** `xLabel`, else the category axis' title, else from the values (Year: whole numbers 1800–2200 or `'2024'`; Month: `'2024-05'`, `'2024-05-01'` or month names; Date: other dates), else `x` (`y`). So crashes' charts need no `xLabel`. A value axis' `tickprefix` / `ticksuffix` labels its columns: "Ratio (×)".
  - **`format`:** each column as its hover shows it (`yhoverformat`, `%{y:…}` in a `hovertemplate`, the axis' `hoverformat`; `x…` for `h` bars), else `formatCell` (thousands separators, 2 decimals unless whole). It uses a hyphen-minus, as spreadsheets read it. `rows` stay raw, as do CSVs (sums cleaned of float noise).
- **`<PlotDataTable data layout name … />`** (`src/react/PlotDataTable.tsx`; `pltly/react`, `pltly/react/svg`, `pltly`), and **`datatable={true | { name, xLabel, formatX, legendonly, total, table, defaultOpen, className, style }}`** on `PlotBaseProps`, which both backends render after the plot (the SVG backend outside its error boundary, so a chart that fails to draw still has its numbers):
  - A "▸ Table" `<button aria-expanded>` and a "⤓ CSV" button (a download, from a Blob on click; a byte-order mark only when the CSV has non-ASCII text, so Excel reads "×" as UTF-8). The table is in a focusable `role="region"`; its x column is `<th scope="row">`. It scrolls past 15 rows under a sticky header, whose background defaults to the first opaque one behind the table.
  - Styles: inline, with classes (`.pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-scroll`) and custom properties (`--pltly-datatable-border`, `-head-bg`, `-stripe`, `-max-height`) an app sets on any ancestor. `data-pltly-keep-pin`: its buttons and table leave a pinned trace pinned.
- **Tests:**
  - `src/core/table.test.ts` (14): numeric, date and categorical x; `h` bars; the homicides merge with a y2 suffix; legendgroup columns; a line's parts; legendonly; stack totals; helpers excluded; formats; CSV quoting.
  - `e2e/datatable.spec.ts` on both backends (the `datatable` fixture in `demo/svg-interact.html`): the table's text, 15 rows under a sticky header, the CSV's bytes and file name, and the pin kept. Also `svg-interaction-parity` on the fixture.
  - Negative controls: without the parts rule, the keep-pin attribute or the sticky header, the matching tests fail.
- **Against crashes.hccs.dev's live figures** (each chart's `<SvgBackend>` props, through crashes' own `tracesToTable`):
  - The four trace-derived charts give identical tables (shown) and CSVs (bytes) with only `datatable={{ name }}`, plus `formatX` on Last 12 Months: Car crash deaths by year, Last 12 Months, Fatalities by month, All Reported Crashes.
  - Car Crash Deaths vs. Homicides from `figureTable`: Year, Car crash deaths, Homicides (counted + estimated, the old Homicides column), Ratio (×). There's no "Homicides estimated" column; to keep one, pass `table`. The CSV's ratio is raw (2.0733137829912023 where the old one rounded to 2.07), though the table shows 2.07.
- **Found along the way:** the SVG legend reversed the order of groups under `grouped+reversed` (stacked bars with a `legendgroup`). plotly reverses each group's entries only, so the fixture's legends differed. Fixed in its own commit.

**After landing** (from crashes, adopting it): the legend fix did change one chart, Car Crash Deaths: a `legendgroup` per stacked trace, so the default `grouped+reversed` reverses one-trace groups, a no-op, and its unified box listed the stack's bottom first, as plotly would. crashes set `traceorder: 'reversed'`; then `<Plot>` made that the default there (`stackTraceorder`: a stack whose legendgroups have one item each lists top-first, legend and hover box alike). The CSV kept per-capita values unrounded (`0.296187685369063`), and crashes would round them. `datatable={{ csv: 'rounded' }}` (`<PlotDataTable csv>`, `toCsv(table, { rounded: true })`) writes the numbers as the table shows them, without thousands separators, a currency symbol, padding or an SI prefix (each column's d3 spec through `formatSpecifier`: `comma` and `symbol` off, `s` → `r`; `DataTable.csvFormat`, else `roundCell`: whole numbers as they are, others to 2 decimals). A stack's Total now takes its parts' format when they share one (the specs are compared as strings, not as format functions). The `datatable` fixture's fatal rate is unrounded now, as crashes' per-capita values are, and "next" switches its CSV to rounded: `datatable.spec.ts` checks both downloads on both backends; with the option ignored, the rounded one fails on both.
