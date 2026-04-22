# `generateDateTicks` emits UTC ISO tickvals; misaligned with local-time range strings

## Problem

`generateDateTicks` emits tickvals via `d.toISOString()` (UTC). Plotly's date
parser (`src/lib/dates.ts` / `dateTime2ms`) captures a TZ suffix in its regex
but never reads it — every date string is interpreted in UTC-component terms,
regardless of `Z`/`+HH:MM`.

Callers frequently format their axis range (and data timestamps) as
**local-time** strings like `"2026-04-21 10:52:00"` (this is what the awair
dashboard does via its `formatForPlotly` helper). Plotly parses that string as
`10:52 UTC` epoch — intentional: Plotly is TZ-agnostic, so any consistent
"as-if-UTC" encoding works, and emitting local-time strings lets data render
with the user's wall-clock hours.

When `generateDateTicks` emits `d.toISOString()` tickvals, the UTC epoch of a
tickval is the *actual* UTC epoch, not the local-as-UTC epoch the range uses.
The two encodings land at epochs offset by the user's TZ.

### Concrete example (user in `America/New_York`, UTC-4)

- Current time: 22:52 EDT
- `xAxisRange` (`t=-12h`, Latest mode, formatted locally):
  `["2026-04-21 10:52:00", "2026-04-21 22:52:00"]`
- Plotly parses → epoch `[10:52 UTC, 22:52 UTC]`
- `generateDateTicks` parses via `new Date(...)` → local 10:52 EDT = 14:52 UTC
- `firstTick = ceil(14.87h) = 15 UTC`; loop emits UTC epochs 15, 16, …, 26
- `toISOString()` tickvals: `"…T15:00:00.000Z"`, `"…T16:…"`, …
- Plotly parses those as epochs 15, 16, … UTC
- Of those, 15…22 UTC fall inside the range epoch `[10:52, 22:52]`, at
  positions `(15-10.87)/12 ≈ 34%` through `(22-10.87)/12 ≈ 93%` — so the
  first visible tick lands ~34% from the left, not at the left edge.
- Labels (`formatHour` uses `d.getHours()` = local) read correctly ("11am"
  through "6pm") — but they're labeling the wrong positions.

See screenshot of regression in the awair dashboard:
ticks start ~34% from the left edge of a 12h view instead of at the left edge.

## Fix

Emit tickvals in a format that collides with local-as-UTC callers instead of
real-UTC. Two shapes, pick one:

### Option A: change default output to local-time strings (breaking)

Replace `d.toISOString()` with a local-time `YYYY-MM-DD HH:MM:SS` formatter
(equivalent to what awair's `formatForPlotly` produces). This matches the way
most callers will encode their data/range and gives correct positions
out of the box.

Pros: correct-by-default; matches the pre-migration hand-rolled code awair
replaced with `generateDateTicks`.

Cons: breaking for any consumer that was (intentionally or not) relying on
UTC-ISO tickvals lining up with UTC-encoded ranges. I don't know of any
such consumer in pltly's ecosystem today.

### Option B: `format` option, default local

```ts
export interface GenerateDateTicksOptions {
  range: [number | Date, number | Date]
  containerWidth: number
  pxPerTick?: number
  multiLine?: boolean
  /** Tickval output format. `'local'` matches a range produced in local-time
   *  `YYYY-MM-DD HH:MM:SS` format; `'utcIso'` matches a range produced in
   *  UTC ISO format. Default: `'local'`. */
  format?: 'local' | 'utcIso'
}
```

I'd go with **Option A** (change the default). Anyone relying on UTC-ISO can
post-process; everyone else gets the correct behavior.

## Implementation (chosen: Option A)

`formatLocal(d)` added to `src/plotly/date-ticks.ts` (alongside the existing
`padTwo` helper) and substituted in the tick loop in place of `d.toISOString()`.
Tickvals now use the same local-as-UTC encoding callers typically use for
`xaxis.range`, so positions line up.

## Suggested implementation

In `src/plotly/date-ticks.ts`:

```ts
function padTwo(n: number): string {
  return n.toString().padStart(2, '0')
}

function formatLocal(d: Date): string {
  return (
    `${d.getFullYear()}-${padTwo(d.getMonth() + 1)}-${padTwo(d.getDate())} ` +
    `${padTwo(d.getHours())}:${padTwo(d.getMinutes())}:${padTwo(d.getSeconds())}`
  )
}
```

Then in the tick loop, replace:

```ts
const isoStr = d.toISOString()
tickvals.push(isoStr)
```

with:

```ts
tickvals.push(formatLocal(d))
```

`formatHour`/`formatDate` already use local getters (`getHours`, `getDate`),
so labels don't change.

## Tests

Updated `src/plotly/date-ticks.test.ts`:

- The "generates ticks for a 24-hour range" assertion was switched from
  `expect(new Date(tv).toISOString()).toBe(tv)` to a local-format regex check
  (`^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$`).
- Added "emits tickvals whose local wall-clock matches the label hour
  (non-UTC TZ)": swaps `process.env.TZ` to `America/New_York` (Node's V8
  picks up the change for new Date instances), verifies each tickval's
  hour falls in the EST-projected range of the original UTC range, and
  that `formatHour`-derived label hours round-trip back to the tickval
  wall-clock hour. Restores `process.env.TZ` in `finally`.

## Caller migration

Awair currently has a workaround at
`www/src/components/AwairChart.tsx:540-561`:

```ts
const result = generateDateTicks({ ... })
return {
  tickvals: result.tickvals.map(iso => formatForPlotly(new Date(iso))),
  ticktext: result.ticktext,
}
```

Once the upstream fix is released (dist branch rebuild + awair bumps its
pltly pin), that workaround should be removed and the call can go back to:

```ts
return generateDateTicks({ ... })
```

## Release checklist

1. Update `src/plotly/date-ticks.ts` per the implementation above.
2. Update `src/plotly/date-ticks.test.ts` (new TZ-aware test + updated
   format assertion).
3. `pnpm test` passes.
4. Commit on `main`, push to `runsascoded/pltly`.
5. `gh workflow run build-dist.yml -R runsascoded/pltly` (if the pltly repo
   uses the same `build-dist.yml` convention as sibling projects) — or the
   equivalent GitLab CI job. Verify the new `dist` commit lands.
6. In awair: `pds gl pltly` (or `pds gl pltly -r <new-sha>`), revert the
   `AwairChart.tsx` workaround, verify ticks render at the correct positions
   in a non-UTC timezone.
