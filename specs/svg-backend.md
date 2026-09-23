# SVG backend: a second, from-scratch React renderer + per-chart migration off plotly.js

*(Seeded 2026-08-15 from the watchy session. Companion: [plotly-usage-inventory.md](./plotly-usage-inventory.md) — the per-consumer audit this scope is derived from. Prior art: [react-driven-architecture.md](./react-driven-architecture.md), whose "1 paint per logical action" invariant this backend satisfies by construction.)*

## Motivation

1. **Plotly is not React.** Every serious consumer carries workarounds for the imperative `Plotly.react` diffing model: per-trace `uid` to defeat SVG reuse (crashes `CrashPlot.tsx:66`), relayout echo-guards (awair `useLatestMode.ts:12`), memoization to dodge hover feedback loops (hbt `UnifiedChart.tsx:235,306`), `uirevision` at two levels + a `snapCounter` to force plotly's hand (ctbk `ymrgtb-layout.ts:73,109`, `Home.tsx:196-235`), DOM reach-ins to `.hoverlayer`/`.legend .scrollbox` (crashes), and pltly's own react-driven-dispatch layer exists to serialize plotly mutations into one paint. Three divergent fork pins of `runsascoded/plotly.js` (`#4b74cad1`, `#cf90c76`, `#3b2b2021`) patch upstream React-interop bugs (`react-stale-redraw`, `bar-stale-fill`, `zorder-pan-bug-test` repros). In a renderer where the chart *is* React components emitting SVG, this entire class of problem — races, echoes, revision counters, forks — does not exist.
2. **Bundle.** plotly-basic is ~1MB min / ~270KB gz, needs custom entries + local `.d.ts` shims, and resists tree-shaking; the full dist (380nwk) is ~1MB gz. The watchy `SeriesChart` existence proof: ~150 dependency-free lines covers step-lines, date ticks, crosshair+hover box, data-driven domains, and legend hover/pin/rescale. Expected backend cost: the d3 primitives in [Reuse posture](#reuse-posture-borrow-the-math-write-only-the-react) (tree-shakeable, tens of KB) + our code.
3. **The interaction layer already lives in pltly.** Legends, hover/pin/solo state machines, tooltips, repel labels, aligned dual axes — all ours. Plotly's remaining job in these apps is scales/axes/marks, the most replaceable third.
4. **CSS-native theming**: light/dark via `light-dark()`/custom properties instead of JS-side relayout on theme change.

## Architecture: three layers

1. **Headless interaction core** (extract from existing hooks; renderer-agnostic): `active = pinned ?? hovered`, un-pin hover-suppression, outside-click dismissal, touch handling, 16ms mouseout debounce, `externalActiveTrace` cross-chart linking, `useResetSolo` bus. Add a **`legendMode` preset** — `'toggle'` (plotly-style show/hide) | `'solo'` (grafana-style hide-others) | `'pin'` ("rw"-style fade+pin) — as reducers over one state shape; consumers (or end users, via a setting) pick per chart.
2. **Surface components** (mostly exist): `LegendItem`/`LegendRow`, hover box/tooltip, adder/remove chips, `AggregationControl`.
3. **SVG cartesian renderer** (the new code): React components rendering plain SVG. Marks: bars (stack/group/overlay/relative, h+v, data-unit widths, text labels), lines/markers/text scatter. Axes: linear/date/log/reversed via d3-scale `ticks()` + d3-format/d3-time-format; array ticks; `tozero`/explicit ranges; secondary overlaying y-axis incl. aligned-gridline mode. Hover: x/y/unified/closest + crosshair/spikes. Decor: line/rect shapes (data- and paper-ref), free annotations with connectors + click/hover events, `repelLabels` as a layout pass. Clipping, responsive sizing (ResizeObserver), transparent-bg CSS theming.

### Zoom / pan / brush (wanted, and the React payoff is largest here)

Controlled-component pattern: `xDomain` (and optionally `yDomain`) as a **controlled prop + `onDomainChange`** — the React-native replacement for `dragmode`/`onRelayout`/`uirevision`/echo-guards. App state (URL params via use-prms, as ctbk/tomat already do by hand) is the single source of truth; snapping/clamping (ctbk's month-snap) becomes a pure function in the handler, no `snapCounter` forcing.

- x-only drag-pan (ctbk's mode; `yaxis.fixedrange` posture stays the default)
- brush = drag-to-select an x-window (box-zoom); double-click/Esc resets to auto
- wheel-zoom opt-in (today `scrollZoom:false` everywhere, keep off by default)
- touch: pinch-zoom/two-finger pan where enabled

### API / migration posture

The renderer accepts the **plotly-subset schema the apps already produce** (the inventory's punch list *is* the schema): `data: Trace[]` + `layout` subset + pltly props, exposed as the same `<Plot>` with a `backend: 'plotly' | 'svg'` prop (or `<SvgPlot>` alias). Rationale: consumers migrate per-chart by flipping a prop, diffing pixels, and deleting workarounds — no codemod, no big-bang. A cleaner native API can grow later behind the same renderer; don't block migration on API design. Unsupported-in-svg features throw loudly (dev) rather than silently no-op, so each chart's migration surfaces its own gaps.

### Reuse posture: borrow the math, write only the React

Large scope is acceptable; **reimplementing thousands of lines of scale/tick/text-layout math is not**. If a feature can't name where its algorithm comes from, that's a scope signal, not a coding task.

**The tripwire rule**: before writing any layout/format/scale algorithm, name its source — a d3 module, or a file in `~/c/plotly.js`. If neither applies, either the feature is smaller than it looks, or it should be demoted from punch-list §a to §b/§c rather than reinvented.

**Bucket 1 — d3 primitives (most of the math; take as dependencies).**

| Need | Module |
|---|---|
| linear / log / time / point scales, `nice()` | `d3-scale` |
| `ticks()` / `tickIncrement` | `d3-array` |
| `dtick` `'M1'`…`'M12'` — interval arithmetic on real month boundaries | `d3-time` (`timeMonth.every(3)` *is* `'M3'`) |
| `tickformat`/`hoverformat` for date axes | `d3-time-format` |
| `.0%`, `+.0%`, `~s`, `.2s` | `d3-format` |
| line/area path generation; `stack()` — `stackOffsetDiverging` ≈ `barmode:'relative'` | `d3-shape` |

Explicitly **not `d3-axis`**: it's imperative selection-based and React-hostile. Ticks render as JSX from `scale.ticks()`.

**Bucket 2 — algorithms d3 does *not* cover** (this is where line-count risk actually lives): `automargin`'s measure→reflow→re-measure loop; bar text placement (`texttemplate` inside/outside/auto × `cliponaxis` × `constraintext` × `textangle`); unified-hover label collision/stacking; legend layout + wrapping.

For these the donor is **our own fork** — `~/c/plotly.js` is now **100% TypeScript (835 `.ts`, 0 `.js` under `src/`)** and MIT. So bucket 2 is *extraction from typed code we own*, not a port-by-reading:

| File | Lines | Extract |
|---|---|---|
| `src/plots/cartesian/axes.ts` | 4662 | `automargin` (d3 makes most of `autoTicks`/`tickText` redundant) |
| `src/components/fx/hover.ts` | 2427 | unified-hover collision/stacking |
| `src/traces/bar/plot.ts` | 1164 | bar text-fit geometry |
| `src/lib/svg_text_utils.ts` | 977 | text measurement + cache |
| `src/plots/cartesian/autorange.ts` | 719 | `tozero` / range-padding semantics |
| `src/traces/bar/sieve.ts` | 112 | stacking — small enough to lift near-verbatim |

Caveat: these are coupled to `gd`/`fullLayout`/`_context`, so it's untangling, not free extraction — but "untangle typed code we own" is a much better trade than "reinvent from a JS reference."

**This reframes the fork.** Motivation §1 treats the three divergent pins purely as debt that disappears by construction. They're also the *donor codebase* for the hard third — which converts the strongest objection to this project ("you'd be reimplementing plotly") into "you'd be extracting from your own TypeScript plotly."

**Bucket 3 — what we actually write**: the schema/React/interaction layer (Architecture layers 1–2, marks-as-components, controlled domains). That's the part that is the point.

## Phasing

1. **Phase 1 — core cartesian** (punch-list §a): bars + scatter, date/array/numeric ticks, unified hover, legends (all three `legendMode`s), fixedrange posture, theming. *Covers 100% of path/ctbk/crashes' rendered output* except the §b items each uses.
2. **Phase 2 — §b features, demand-ordered**: `yaxis2` + aligned dual axes; shapes/annotations (+ repel, + annotation events); drag-pan/brush with controlled domains; spikes; `zorder`; `linkedTraces` (as a derived-trace callback); colorscale sampling; log axes.
3. **Phase 3 — tail marks**: heatmap + marginals and a canvas fallback for `scattergl`-scale data (tomat); `pie` (380nwk) — or 380nwk's pie moves to a bespoke component like path's Leaflet wedges.

### Consumer migration order (easy → hard, each step deletes a fork pin when its app finishes)

| Order | App | Why |
|---|---|---|
| 1 | household-vehicles | 1 chart, bars only, no zoom |
| 2 | jc-taxes | 3 small charts; only stock-dist consumer; needs `yaxis2` |
| 3 | crashes | biggest workaround payoff (`uid`, DOM hacks, stacked-outside-label bug); needs annotations/shapes/dual-axis; no zoom |
| 4 | path | repelLabels + linkedTraces + overlay bars; no zoom |
| 5 | ctbk | needs Phase-2 pan; also decide: converge its 3 uPlot charts onto the SVG backend, or leave (uPlot's `useDragPan` is prior art for our pan) |
| 6 | hbt | large `UnifiedChart`; repel + mobile-safe helpers |
| 7 | awair | pan + relayout loop + dual native legends; fork-only `factory` entry dies here |
| 8 | tomat | Phase-3 marks (heatmap, scattergl-scale), log axes, relayout→URL |
| — | apvd | already react-plotly.js + pltly-data-layer; migrate whenever `yaxis2`+log+pan exist |
| — | ire, oa/automation | stay on plotly (arbitrary notebook figures; Vue/imperative). The plotly backend is never deleted from pltly — it just stops being bundled by migrated apps |

Migration mechanics: `pds local pltly` links during each app's port; dep-viz `dependents pltly` tracks the fleet (see `~/c/dep-viz/specs/scan-gaps.md` — rescan needed first). plotly.js falls out of an app's bundle when its last chart flips, which is the per-app "done" signal.

**Acceptance criterion — structured parity, not pixel parity.** Pixel-identical output is an explicit **anti-goal**: it would mean reproducing plotly's bugs, several of which consumers already hand-roll around (crashes does above-bar annotations manually because `textposition:'outside'` breaks at 1 trace, and does WCAG-luminance label contrast plotly won't do), and CSS-native theming diverges by design. Instead, per chart:

- **Assert on structured output, as equality**: same data → same tick value/label arrays, same legend entries + order, same hover-row contents, mark geometry within an explicit tolerance. Parse-then-compare catches the regressions that matter (a wrong tick set, a dropped legend entry) — a pixel diff buries those under anti-aliasing and font-metric noise.
- **scrns before/after is human review, not an automated gate.**
- **Keep a per-chart "expected to differ / expected to improve" list**, so deliberate divergence is a checklist item rather than an argument re-litigated each migration.

## Non-goals

Everything in inventory §c (rangeslider, modebar, select events, subplots-as-panels, animation frames, geo/3D/statistical trace types, WebGL in hccs apps). If a future need appears, it's a new mark/feature decision — not silently in scope.

## Open questions

- Package layout: same repo, `pltly/svg` entry (suggested — keeps the tarball-pin workflow and one issue tracker) vs. a new package.
- Name for the backend/entry (`pltly/svg`? `pltly/native`?).
- Canvas escape hatch: same mark API rendering to canvas for large-N (tomat's scattergl case) — Phase 3 decision.
- Whether watchy's `SeriesChart` migrates onto the backend once it exists (it's the seed/prototype; convergence would dogfood the step-line mark + pin-rescale UX).
