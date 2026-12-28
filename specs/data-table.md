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
