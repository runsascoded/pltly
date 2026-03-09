# Evolve `@rdub/agg-plot` → `pltly`

**Goal**: Rename and broaden `@rdub/agg-plot` into `pltly` — a react-plotly.js wrapper focused on making Plotly work well on mobile, with sensible defaults for common pain points.

## Motivation

react-plotly.js has poor mobile UX out of the box:
- **Touch scroll captured as zoom/pan**: Plotly's `touchstart` handler calls `preventDefault()`, blocking native page scroll. Users get stuck.
- **No responsive sizing**: Bubbles, fonts, margins, ticks don't adapt to viewport width.
- **Legend unusable on small screens**: Plotly's built-in legend has no hover-highlight, no solo/unsolo, and doesn't adapt layout.
- **No theme support**: No built-in dark/light mode awareness.

These are solved piecemeal across [crashes/www], [hudson-transit/www], and the existing agg-plot consumers (awair, apvd). This spec consolidates those solutions into one library.

## Name

**`pltly`** — short, available on npm, reads as "plotly" with vowels dropped.

Keep `@rdub/agg-plot` as a deprecated alias that re-exports from `pltly` so existing consumers don't break immediately. Publish one final `@rdub/agg-plot` version whose only content is a re-export + deprecation notice.

## Package Structure

Evolve the existing 3-namespace structure, adding a 4th:

```
src/
├── core/          # (existing) Aggregation algorithms — unchanged
│   ├── aggregate.ts
│   ├── rolling.ts
│   ├── windows.ts
│   ├── gaps.ts
│   ├── flatten.ts
│   └── modes.ts
│
├── plotly/        # (existing + expanded) Plotly layout/trace helpers
│   ├── traces.ts          # (existing) buildTraces, stddev bands
│   ├── layout.ts          # (existing) getResponsiveTicks, createLayout
│   ├── responsive.ts      # NEW — width-adaptive margins, ticks, titles, sizes
│   ├── theme.ts           # NEW — dark/light mode layout presets
│   └── fade.ts            # NEW — HSL color fading for inactive traces
│
├── react/         # (existing + expanded) React hooks
│   ├── useAggregation.ts           # (existing)
│   ├── useMultiSeriesAggregation.ts # (existing)
│   ├── AggregationControl.tsx       # (existing)
│   ├── useContainerWidth.ts         # NEW — ResizeObserver hook
│   ├── useBreakpoints.ts            # NEW — narrow/wide with hysteresis
│   ├── useLegendHover.ts            # NEW — DOM legend listeners + debounce
│   ├── useSoloTrace.ts              # NEW — click solo, double-click reset
│   └── useTheme.ts                  # NEW — dark/light/system detection
│
├── mobile/        # NEW — mobile-specific fixes
│   ├── touch.ts           # dragmode:false + fixedrange config for touch devices
│   └── scroll.ts          # Touch detection, conditional config
│
└── index.ts       # Main export
```

Export map in `package.json`:
```json
{
  "exports": {
    ".":        "./dist/index.js",
    "./core":   "./dist/core/index.js",
    "./plotly":  "./dist/plotly/index.js",
    "./react":  "./dist/react/index.js",
    "./mobile": "./dist/mobile/index.js"
  }
}
```

## New Modules — Detail

### `react/useContainerWidth.ts`

ResizeObserver-based hook. Used identically in hudson-transit and crashes.

```ts
export function useContainerWidth(): {
  ref: RefObject<HTMLDivElement>
  width: number
}
```

### `react/useBreakpoints.ts`

Width-based breakpoint flags with hysteresis to prevent flicker.

```ts
export interface BreakpointConfig {
  narrow?: number          // default 600
  side?: [number, number]  // [show, hide] thresholds, default [800, 750]
}

export function useBreakpoints(width: number, config?: BreakpointConfig): {
  narrow: boolean    // below narrow threshold
  wide: boolean      // above side[0], stays true until below side[1]
}
```

### `react/useLegendHover.ts`

Attaches mouseover/mouseout to Plotly's `.legend .traces` DOM elements. Extracts trace name from `.legendtext`. 100ms debounced mouseout.

```ts
export function useLegendHover(
  plotRef: RefObject<HTMLDivElement>,
  traceNames: string[],
): {
  hoverTrace: string | null
  handlers: { onInitialized: () => void; onUpdate: () => void }
}
```

Source: crashes `plot-wrapper.tsx` lines 57-116.

### `react/useSoloTrace.ts`

Click to solo a trace (hide all others), double-click to reset.

```ts
export function useSoloTrace(traceNames: string[]): {
  soloTrace: string | null
  activeTrace: string | null  // hoverTrace ?? soloTrace
  onLegendClick: (data: LegendClickEvent) => boolean
  onLegendDoubleClick: () => boolean
}
```

Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.

### `plotly/responsive.ts`

Width-aware layout adjustments.

```ts
/** Linear interpolation clamped to [min, max] range */
export function lerp(width: number, minW: number, maxW: number, minV: number, maxV: number): number

/** Abbreviated year ticks for narrow screens: 2024 → '24, at -45° */
export function narrowYearTicks(years: number[]): Partial<Layout['xaxis']>

/** Width-adaptive margins (smaller left margin, hidden axis titles on narrow) */
export function responsiveMargins(width: number, defaults: Margin, narrow?: Partial<Margin>): Margin
```

### `plotly/theme.ts`

Plotly layout presets for dark/light themes.

```ts
export interface PlotTheme {
  bg: string
  font: string
  grid: string
  annFont: string
  annBg: string
}

export const DARK_THEME: PlotTheme
export const LIGHT_THEME: PlotTheme

/** Returns Plotly layout properties for the given theme */
export function themedLayout(theme: PlotTheme): Partial<Layout>
```

### `react/useTheme.ts`

Detect effective dark/light from `data-theme` attribute or `prefers-color-scheme`.

```ts
export function useTheme(): { isDark: boolean; theme: PlotTheme }
```

### `plotly/fade.ts`

HSL-based color fading for inactive traces (from crashes).

```ts
/** Desaturate color for inactive trace — reduce saturation to 30%, lightness to 50% */
export function fadeColor(hex: string): string
```

### `mobile/touch.ts`

The core mobile fix. On touch devices, Plotly's `touchstart` handler calls `preventDefault()`, blocking native scroll. The fix:

```ts
/** Plotly config + layout overrides that allow native touch scrolling */
export function mobileSafeConfig(): Partial<Config> {
  return { scrollZoom: false, displayModeBar: false }
}

export function mobileSafeLayout(): Partial<Layout> {
  return {
    dragmode: false,
    xaxis: { fixedrange: true },
    yaxis: { fixedrange: true },
  }
}

/** Detect touch-primary device */
export function isTouchDevice(): boolean {
  return !window.matchMedia('(hover: hover)').matches
}

/** Conditionally apply mobile-safe settings */
export function autoMobileLayout(): Partial<Layout>
export function autoMobileConfig(): Partial<Config>
```

**Why `dragmode: false` is required**: `fixedrange` alone prevents axis changes but Plotly still calls `preventDefault()` on `touchstart` (see `plotly.js/src/components/dragelement/index.js:155`). Only `dragmode: false` skips the `preventDefault()` call entirely. Upstream issues [#2844](https://github.com/plotly/plotly.js/issues/2844) and [#3252](https://github.com/plotly/plotly.js/issues/3252) remain open since 2018/2019.

### Optional: Composed `<Plot>` Component

A drop-in replacement for `react-plotly.js`'s `<Plot>` that wires everything together:

```tsx
import { Plot } from 'pltly/react'

<Plot
  data={traces}
  layout={layout}
  // Automatic: mobile scroll fix, responsive ticks, theme,
  // legend hover highlight, container width detection
/>
```

This is optional — users can compose hooks individually for more control.

## Migration Plan

### Phase 1: Rename + restructure
1. Rename package to `pltly` in `package.json`
2. Add `@rdub/agg-plot` as deprecated alias (or keep publishing under both names temporarily)
3. Move existing code into same directory structure (no breaking changes to existing exports)
4. Update GitLab CI, README

### Phase 2: Add mobile/responsive modules
1. `mobile/touch.ts` — mobile scroll fix
2. `plotly/responsive.ts` — lerp, narrowYearTicks, responsiveMargins
3. `react/useContainerWidth.ts`
4. `react/useBreakpoints.ts`
5. Tests for each

### Phase 3: Add interaction modules
1. `react/useLegendHover.ts` — extract from crashes `plot-wrapper.tsx`
2. `react/useSoloTrace.ts` — extract from crashes `plot.tsx`
3. `plotly/fade.ts` — extract from crashes
4. Tests

### Phase 4: Add theme modules
1. `plotly/theme.ts` — dark/light presets (from hudson-transit)
2. `react/useTheme.ts` — detect system/attribute theme

### Phase 5: Composed Plot component (optional)
1. Wires hooks + layout helpers into a single component
2. Backward-compatible — all existing `react-plotly.js` props pass through

## Consumers to Update

| Project | Currently uses | Migration |
|---------|---------------|-----------|
| awair | `@rdub/agg-plot` (aggregation hooks) | Update import path, gain mobile fixes for free |
| apvd | `@rdub/agg-plot` (aggregation hooks) | Same |
| hudson-transit | `react-plotly.js` directly | Switch to `pltly/react` Plot or use hooks |
| crashes | Custom `plot-wrapper.tsx` + `plot.tsx` | Replace with `pltly` hooks (biggest win — deletes ~500 lines) |

## Prior Art / Existing `@rdub/plotly`

`@rdub/plotly` v0.0.1 already exists on npm (yours, "Plotly utils for Next.js"). Options:
1. Deprecate it and point to `pltly`
2. Repurpose it (but the name is less catchy)

Recommend option 1 — `pltly` is a better name.

`pltly` makes plotly.js work well on mobile, look good in dark mode, and behave like a modern React component. The upstream `react-plotly.js` is a 300-line class component with PropTypes that just calls `Plotly.react()` (last real release: Sep 2022). `pltly` replaces it with hooks, sensible defaults, and fixes for long-standing upstream issues ([#2844](https://github.com/plotly/plotly.js/issues/2844), [#3252](https://github.com/plotly/plotly.js/issues/3252)).
