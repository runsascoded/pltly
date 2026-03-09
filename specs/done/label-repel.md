# Label Repel: Automatic + Interactive Bubble/Scatter Label Placement

## Problem

Plotly has no built-in label repulsion ([plotly/plotly.js#4674], open since 2020, tagged `NEEDS SPON$OR`). `textposition` only offers 9 fixed positions relative to the data point center, and doesn't account for marker size. For bubble charts with overlapping markers, labels pile up and become illegible.

[bigomics/plotly.repel] shipped a force-directed solver (ported from ggrepel's C++) in March 2026, but it's R-only and runs post-render via `Plotly.relayout()`. We can do better with a framework-agnostic algorithm that:

1. Produces Plotly annotation configs (no DOM manipulation)
2. Supports 360-degree placement around markers
3. Allows exporting/importing static layouts (for plots updated infrequently)
4. Optionally supports interactive drag-to-position editing

[plotly/plotly.js#4674]: https://github.com/plotly/plotly.js/issues/4674
[bigomics/plotly.repel]: https://github.com/bigomics/plotly.repel

## Design

### Core: `src/plotly/repel.ts`

Framework-agnostic, pure-function algorithm. No React, no DOM.

#### Input

```ts
interface RepelPoint {
  x: number            // data-space x
  y: number            // data-space y
  markerSize: number   // marker diameter in px
  text: string         // label text
  /** Optional group key (e.g. trace name) for color */
  group?: string
}

interface RepelOptions {
  /** Plot dimensions in px */
  plotWidth: number
  plotHeight: number
  /** Data-space axis ranges */
  xRange: [number, number]
  yRange: [number, number]
  /** Plot margins {t, r, b, l} in px */
  margin: { t: number; r: number; b: number; l: number }
  /** Font size for labels (default: 11) */
  fontSize?: number
  /** Padding between label and marker edge (default: 4px) */
  standoff?: number
  /** Max iterations for solver (default: 200) */
  maxIter?: number
  /** Existing static overrides — applied before solving, pinned in place */
  pinned?: RepelLayout
  /** Color for label text, or per-group map */
  textColor?: string | Record<string, string>
  /** Whether to draw connector lines from label to marker edge */
  connectors?: boolean | { color?: string; width?: number; dash?: string }
}
```

#### Algorithm

**Phase 1: Coordinate conversion**
- Build `dataToPx(x, y) → {px, py}` and `pxToData(px, py) → {x, y}` from axis ranges, plot dimensions, and margins
- Convert all points to pixel space; compute marker radii in px

**Phase 2: Candidate generation**
- For each label, estimate text bounding box (width from `text.length * fontSize * 0.6`, height from `fontSize * 1.2`)
- Generate N candidate positions around the marker at angles evenly spaced 0-360 (default N=16), each at distance `markerRadius + standoff + textHeight/2` from marker center
- Each candidate is a `{cx, cy, angle}` for the label center

**Phase 3: Greedy placement with scoring**
- Sort points by marker size descending (largest/most important first)
- For each point, score all candidates:
  - **Overlap penalty**: sum of overlap area with all already-placed label boxes and all marker circles
  - **Boundary penalty**: if label box extends outside plot area
  - **Preference bonus**: small bonus for "natural" positions (top-center, bottom-center) to produce cleaner layouts when unconstrained
- Place label at lowest-scoring candidate
- Skip pinned labels (from `RepelLayout` input) — place them first at their specified positions

**Phase 4 (optional): Force refinement**
- After greedy placement, optionally run a few iterations of force-directed nudging (repulsion between overlapping labels, spring pull toward nearest candidate)
- Cap at `maxIter` iterations or convergence (no overlaps)

#### Output

```ts
/** Polar offset: angle (degrees, 0=right, 90=up) and distance from marker edge */
interface RepelOffset {
  angle: number    // 0-360, counterclockwise from right
  distance: number // px from marker edge
}

/** Per-point placement result */
interface RepelPlacement {
  /** Index into input points array */
  index: number
  /** The label text */
  text: string
  /** Pixel-space label center */
  px: number
  py: number
  /** Data-space label position */
  x: number
  y: number
  /** Polar offset from marker center (for serialization) */
  offset: RepelOffset
  /** Whether this placement has any remaining overlap */
  hasOverlap: boolean
}

/** Serializable layout: point key → polar offset */
type RepelLayout = Record<string, RepelOffset>
```

The main export:

```ts
function repelLabels(points: RepelPoint[], options: RepelOptions): {
  placements: RepelPlacement[]
  annotations: Partial<Plotly.Annotations>[]
  layout: RepelLayout
}
```

Returns:
- `placements`: full placement info for each point
- `annotations`: ready-to-use Plotly annotation objects (with `xshift`/`yshift`, `showarrow`, `standoff`, etc.)
- `layout`: serializable `RepelLayout` that can be saved and loaded back via `options.pinned`

### Static Layout Export/Import

The `RepelLayout` type (`Record<string, RepelOffset>`) is a plain JSON-serializable object keyed by a stable point identifier (default: `"${x},${y}"`, or `"${group}:${x}"` for grouped data like time series).

**Export workflow:**
```ts
const { layout } = repelLabels(points, options)
// Save to file / embed in source
const json = JSON.stringify(layout, null, 2)
```

**Import workflow:**
```ts
import savedLayout from './my-chart-labels.json'
const { annotations } = repelLabels(points, { ...options, pinned: savedLayout })
// Pinned labels skip the solver — placed exactly where specified
```

For hudson-transit's use case (data updated 1x/year), the workflow is:
1. Run repel once → export layout JSON
2. Commit the JSON alongside `scatter-config.ts`
3. At render time, pass as `pinned` — labels placed deterministically with zero solver cost

### Key function: `repelToAnnotations`

Convenience function that skips the solver entirely, just converts a `RepelLayout` + points into Plotly annotations:

```ts
function repelToAnnotations(
  points: RepelPoint[],
  layout: RepelLayout,
  options: Pick<RepelOptions, 'plotWidth' | 'plotHeight' | 'xRange' | 'yRange' | 'margin' | 'textColor' | 'connectors'>,
): Partial<Plotly.Annotations>[]
```

### React Hook: `src/react/useRepelLabels.ts`

```ts
function useRepelLabels(
  points: RepelPoint[],
  options: RepelOptions,
): {
  annotations: Partial<Plotly.Annotations>[]
  layout: RepelLayout
}
```

Memoized wrapper. Recalculates when points or options change.

### Stretch Goal: Interactive Label Editor

#### `src/react/RepelEditor.tsx`

An overlay component that enables drag-to-reposition labels on a Plotly chart. Renders transparent drag handles over each label annotation.

**Interaction model:**
- Labels are draggable in 2D (absolute pixel position)
- On drag end, compute the polar offset (angle + distance) relative to the label's marker
- Display a subtle radial guide (arc) around the marker during drag
- Shift+click to reset a label to its auto-computed position
- "Export Layout" button dumps the current `RepelLayout` as JSON (clipboard + console)

**Architecture:**
- Renders as an absolutely-positioned SVG/div overlay, same size as the Plotly chart
- Reads marker positions from Plotly's internal `_fullLayout` (via ref) or from the input `points` array
- Does NOT use `Plotly.relayout()` in a loop — updates local React state on drag, only commits to Plotly annotations on drag-end
- Toggled via a prop (`editable={true}`) or a keyboard shortcut

**Component API:**
```tsx
<RepelEditor
  plotRef={plotRef}
  points={points}
  layout={currentLayout}
  onLayoutChange={(layout: RepelLayout) => void}
  options={repelOptions}
/>
```

**Alternative: standalone editor page**
- A `/repel` route in pltly's demo site (if one exists) or a standalone HTML page
- Load a Plotly JSON (paste or file upload) → auto-detect scatter/bubble traces → run repel → interactive editing → export JSON
- This avoids coupling the editor to any specific app

## Files

| File | Purpose |
|------|---------|
| `src/plotly/repel.ts` | Core algorithm: candidate generation, scoring, greedy placement, optional force refinement |
| `src/plotly/repel-types.ts` | Shared types (`RepelPoint`, `RepelOffset`, `RepelLayout`, `RepelOptions`, etc.) |
| `src/react/useRepelLabels.ts` | Memoized React hook wrapping `repelLabels()` |
| `src/react/RepelEditor.tsx` | (Stretch) Interactive drag editor overlay |
| `src/index.ts` | Re-export new public API |

## Integration with hudson-transit

After pltly ships this, hudson-transit would:

1. Replace the manual `TEXT_POS_MAP` / annotation-building code in `scatter-config.ts` and `UnifiedChart.tsx` with:
   ```ts
   import { repelLabels } from 'pltly'
   // or for static:
   import { repelToAnnotations } from 'pltly'
   import labelLayout from './label-layout.json'
   ```
2. For the canonical entering/peak_1hr/crossing view (and others): run `repelLabels` once, export `layout`, commit as static JSON
3. Bubble text moves from Plotly's `mode: 'text+markers'` to `mode: 'markers'` + annotation-based labels
4. On narrow screens, can skip labels for the smallest bubbles (filter by `markerSize` threshold before passing to repel)

## Prior Art

| Project | Approach | Limitations |
|---------|----------|-------------|
| [bigomics/plotly.repel] | Force-directed (ggrepel port), R wrapper, post-render `Plotly.relayout()` | R-only, 25ms time budget, no static export |
| [ggrepel] | Force-directed C++, tightly coupled to ggplot2 | R/ggplot2 only |
| [d3-labeler] | Simulated annealing | D3-specific, slow for many labels |
| [textalloc] | Greedy candidate-based (Python) | Python only, no Plotly integration |

[ggrepel]: https://github.com/slowkow/ggrepel
[d3-labeler]: https://github.com/tinker10/D3-Labeler
[textalloc]: https://github.com/ckjellson/textalloc

Our approach combines greedy candidate scoring (fast, deterministic) with optional force refinement (handles edge cases), plus static layout export (zero runtime cost for known datasets) and interactive editing (human-in-the-loop fine-tuning).
