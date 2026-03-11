# `Plot` data prop should accept `Data[]`

## Problem

`PlotProps.data` is typed as `Array<Partial<PlotData>>`, but plotly's `Data` type is a union:

```ts
type Data = Partial<PlotData> | Partial<BoxPlotData> | Partial<ViolinData> | ...
```

So consumers with `Data[]` (the standard type from `@types/plotly.js`) can't pass it directly to `<Plot>` — they need `as unknown as PlotProps['data']`.

## Fix

In `src/react/Plot.tsx`, change:

```ts
import type { Layout, Config, PlotData, PlotRelayoutEvent } from 'plotly.js'
// ...
data: Array<Partial<PlotData>>
```

to:

```ts
import type { Data, Layout, Config, PlotRelayoutEvent } from 'plotly.js'
// ...
data: Data[]
```

`Plotly.react()` itself accepts `Data[]`, so no runtime change — just a type widening.

The internal `styledData` logic that accesses `trace.name` and `trace.line` may need minor type narrowing (optional chaining or type guards), since not all `Data` union members have those fields at the top level. But `Partial<PlotData>` already makes them optional, so it should mostly work.
