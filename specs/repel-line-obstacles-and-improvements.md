# Repel: line segment obstacles and placement improvements

## Problem

The repel label solver currently only supports circular obstacles (`RepelObstacle = { x, y, size }`). Real charts have non-circular obstacles that labels should avoid:

1. **Line segments** — annotation connector lines (dotted lines from a callout box to target bubbles), trend lines, reference lines
2. **Rectangles** — annotation text boxes, axis labels, other fixed positioned elements

Additionally, label placement has issues in crowded regions:
- Labels cluster near their parent markers even when better positions exist further away
- The solver's 16-candidate radial search + force refinement tends to find local minima
- When many small bubbles are packed together (e.g. years '22-'24 at 3-8%), labels stack on top of each other instead of spreading into nearby empty space

## Changes

### 1. Line segment obstacles

New type in `repel-types.ts`:

```ts
export interface RepelLineObstacle {
  /** Endpoints in data coordinates */
  x0: number; y0: number
  x1: number; y1: number
  /** Buffer distance in pixels (labels should stay this far from the line). Default: 4 */
  buffer?: number
}
```

Add to `RepelOptions`:
```ts
export interface RepelOptions {
  // ... existing ...
  /** Line segment obstacles to avoid */
  lineObstacles?: RepelLineObstacle[]
}
```

**Collision detection**: new `rectLineOverlap(rect: Rect, line: LineSeg, buffer: number): number` function that:
1. Converts line endpoints to pixel space
2. Computes minimum distance from the rect to the line segment (point-to-segment distance for each rect corner + segment-endpoint-to-rect distance)
3. Returns overlap score: penetration-based for actual intersection, proximity penalty within buffer zone (same pattern as `rectCircleOverlap`)

The line segments participate in both the candidate scoring loop and the force refinement loop, same as circles.

### 2. Rectangle obstacles

New type:
```ts
export interface RepelRectObstacle {
  /** Bounding box in data coordinates */
  x: number; y: number
  width: number; height: number
  /** Buffer distance in pixels. Default: 4 */
  buffer?: number
}
```

Add to `RepelOptions`:
```ts
rectObstacles?: RepelRectObstacle[]
```

Collision: convert to pixel `Rect`, use existing `rectOverlapArea` + a proximity buffer (similar to the circle buffer approach).

### 3. Better placement in dense regions

Current issues:
- 16 radial candidates at fixed distance (`markerR + standoff + textH/2`) means the solver only considers positions immediately adjacent to the marker
- Force refinement can push labels out, but the spring pull back to `bestCx/bestCy` fights this
- In a column of small bubbles at the same x (e.g. years '23-'24), labels for lower bubbles have nowhere to go — all nearby candidate positions overlap other markers

Proposed improvements:

**a) Multi-distance candidates**: Try 2-3 distance rings, not just one:
```ts
const DISTANCE_FACTORS = [1, 1.8, 2.8]
// For each of NUM_CANDIDATES angles, try each distance factor
// Total candidates: 16 × 3 = 48
```

This lets labels jump further from their marker into empty space when nearby is crowded.

**b) Weaker spring during refinement**: Reduce spring constant when overlap is high. Currently `0.02` — scale it down proportional to remaining overlap so labels can drift further to resolve conflicts:
```ts
const springK = hasOverlap ? 0.005 : 0.02
```

**c) Connector line for distant labels**: When a label is placed far from its marker (distance > `2 * markerR`), automatically generate a thin connector line annotation so the association is clear. This is opt-in via the existing `connectors` option.

## Files to change

| File | Change |
|------|--------|
| `src/plotly/repel-types.ts` | Add `RepelLineObstacle`, `RepelRectObstacle`, update `RepelOptions` |
| `src/plotly/repel.ts` | Add `rectLineOverlap`, `rectRectBufferedOverlap`, multi-distance candidates, weaker spring |
| `src/plotly/index.ts` | Export new types |

## Verification

1. Existing tests still pass (no behavior change for charts without line/rect obstacles)
2. Labels near annotation connector lines are pushed away from the lines
3. In dense bubble clusters, labels spread into adjacent empty space rather than stacking
4. `pnpm tsc --noEmit` clean
