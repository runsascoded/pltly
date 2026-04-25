# Re-group `applyFadeSolo` restyles by idx-set, not by attr

## Problem

`67d00b0` (`activeStyle`/`inactiveStyle`) replaced opacity-only fade with
arbitrary attrs. The grouping in `applyFadeSolo` is:

```ts
// Plot.tsx (current)
for (const [attr, byValue] of groupsByAttr) {
  for (const { value, idxs } of byValue.values()) {
    P.restyle(plotDiv, { [attr]: wrapped }, idxs)
  }
}
```

→ one `Plotly.restyle` call per `(attr, value)` pair.

For an `activeStyle` returning N attrs (`{width, zorder, text,
textposition, textfont.color, textfont.size, textangle, constraintext,
cliponaxis}`), this is N restyles for the active trace alone — each one
triggering its own partial layout pass. Plus 1 for inactive opacity.

### Measurement (`hccs/path` MonthlyPlots, hover 2024)

```
mutations across batches: 6261, 2925, 325, 2925, 325, 2925
total:                    15686
elapsed:                  ~1.2 s, perceptibly laggy
```

Six waves of SVG mutations. Three of them are full ~2925-mutation
bar-repaints. That's the cost of issuing many sequential restyles
where each does its own layout.

### What the original `bfeba44` fix actually constrained

`bfeba44` ("Group fade/solo restyle by value to repaint bar traces")
fixed a Plotly bug where `restyle({opacity: [v0, v1, …]}, [i0, i1, …])`
— **multi-index, multi-value** — updated `gd.data[i].opacity` but
didn't repaint the SVG bars. The scalar form
`restyle({opacity: 0.3}, [...indices])` paints correctly.

So the invariant `bfeba44` needs is: never use the per-index array-value
form. The current grouping enforces this by issuing a separate restyle
*per value*, but that's stricter than needed — multi-attr scalars in a
single restyle call don't hit the bug.

## Fix

Group by *idx-set* instead of by *attr*. All attrs that target the
exact same set of trace indices merge into one restyle call.

For the typical hover, traces partition into exactly two sets:
- **Active**: one trace, one idx-set, all `activeStyle` attrs bundled
- **Inactive**: the rest, all sharing the same `inactiveStyle` attrs

Resulting in **two** restyle calls per hover regardless of attr count.

### Backward compatibility with `bfeba44`

Each merged restyle still uses scalar (or single-trace array) values:

- Active idx-set has one trace, so any array attrs (e.g. `text` array)
  are wrapped to `[value]` and Plotly treats them as the single trace's
  value. No fan-out.
- Inactive idx-set's attrs come from `inactiveStyle(trace, i)`. When
  consumers return the *same* object shape for all inactive traces (the
  common case — uniform fade), values collapse to scalars across the
  set. When consumers return *different* per-trace values (rare),
  traces fall into separate idx-sets and we naturally split — same
  cost as today, no worse.

Either way, the per-restyle value is never a per-index array. The
bar-paint invariant holds.

## Use-case verification

| Plot | Active attrs | Inactive attrs | Restyles today | Restyles after |
|------|--------------|----------------|----------------|----------------|
| `path` MonthlyPlots | 9 (`width`, `zorder`, `text`, …) | 1 (`opacity`) | 10 | 2 |
| `crashes` FBM | ~5 (`width`, `zorder`, `text`, `textfont.*`) | 1 (`opacity`) | 6 | 2 |
| `crashes` YTD (51 traces × 365 pts) | 1 (`line.width`) | 2 (`line.color`, `line.width`) | 3 | 2 |

YTD's restyle cost dominates because each restyle layout-passes ~18K
points. Going 3 → 2 still helps; the bigger structural win is that
adding an attr (e.g. `line.dash` for active) doesn't cost +1 restyle.

The cleanup path (restoring `_pltlyOrigs` on unhover) sees the same
benefit: today it queues N restoration restyles per active trace; after
the fix, all original values for a single trace coalesce into one.

## Concrete change

Replace the final loop in `applyFadeSolo` (`Plot.tsx:533`-ish):

```ts
// before
for (const [attr, byValue] of groupsByAttr) {
  for (const { value, idxs } of byValue.values()) {
    const wrapped = Array.isArray(value) ? [value] : value
    P.restyle(plotDiv, { [attr]: wrapped }, idxs)
    didRestyle = true
  }
}
```

```ts
// after — re-bucket: idx-signature → { idxs, attrs }
type Bundle = { idxs: number[], attrs: Record<string, any> }
const bundles = new Map<string, Bundle>()
for (const [attr, byValue] of groupsByAttr) {
  for (const { value, idxs } of byValue.values()) {
    const key = idxs.join(',')
    let b = bundles.get(key)
    if (!b) bundles.set(key, b = { idxs, attrs: {} })
    b.attrs[attr] = Array.isArray(value) ? [value] : value
  }
}
for (const { idxs, attrs } of bundles.values()) {
  P.restyle(plotDiv, attrs, idxs)
  didRestyle = true
}
```

The `groupsByAttr` build phase stays identical — only the dispatch loop
changes. Existing per-(attr,value) grouping inside `groupsByAttr` is
still useful for de-duplicating identical inactive values across many
traces; we just batch the dispatch by idx-signature on top of it.

## Test it

In `hccs/path` (or `crashes`) under `pds local pltly`:

1. Hook a `MutationObserver` on the plot's `g.trace` groups before
   hover.
2. Synthetically dispatch `pointerover` on a legend item.
3. Assert: ≤ 2 mutation batches separated by paint frames (one for
   active overrides, one for inactive). Today: 6.

Or just hover a legend item by hand — the lag is plainly visible.

## Non-goals

- No API change. `activeStyle` / `inactiveStyle` callbacks unchanged.
- No change to `_pltlyOrigs` bookkeeping.
- No change to `'hide'` mode (single-`visible`-attr fast path is
  already optimal).
- No change to `bfeba44`'s grouping inside the queue — only the
  *dispatch* layer is rewritten.

## Implementation notes

- Applied as proposed: build phase (`groupsByAttr`) untouched; only the
  dispatch loop changes. The new bundle map is keyed by
  `idxs.join(',')` — relies on `idxs` array identity sharing within a
  single attr's value-group, which holds because `queue()` reuses the
  same `idxs` array reference for repeated `(attr, value)` pushes.
- Existing e2e spec (`e2e/active-inactive-style.spec.ts`) still passes;
  bar-paint regression test in particular confirms `bfeba44`'s
  invariant holds under the new dispatch.
- Cross-repo perf verification (the MutationObserver test from the
  spec) deferred to `path` / `crashes` once they bump to a pltly
  version with this commit.
