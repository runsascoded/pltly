# SVG backend: a second, from-scratch React renderer + per-chart migration off plotly.js

*(Seeded 2026-08-15 from the watchy session. Companion: [plotly-usage-inventory.md](./plotly-usage-inventory.md) — the per-consumer audit this scope is derived from. Prior art: [react-driven-architecture.md](./done/react-driven-architecture.md), whose "1 paint per logical action" invariant this backend satisfies by construction.)*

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

Controlled-component pattern: `xDomain` (and optionally `yDomain`) as a **controlled prop + `onDomainChange`** (built for x as `xRange` / `onXRangeChange`: see [Controlled x range](#controlled-x-range-xrange--onxrangechange)) — the React-native replacement for `dragmode`/`onRelayout`/`uirevision`/echo-guards. App state (URL params via use-prms, as ctbk/tomat already do by hand) is the single source of truth; snapping/clamping (ctbk's month-snap) becomes a pure function in the handler, no `snapCounter` forcing.

- x-only drag-pan (ctbk's mode; `yaxis.fixedrange` posture stays the default)
- brush = drag-to-select an x-window (box-zoom); double-click/Esc resets to auto
- wheel-zoom opt-in (today `scrollZoom:false` everywhere, keep off by default)
- touch: pinch-zoom/two-finger pan where enabled

### API / migration posture

The renderer accepts the **plotly-subset schema the apps already produce** (the inventory's punch list *is* the schema): `data: Trace[]` + `layout` subset + pltly props, exposed as the same `<Plot>` with a `backend` prop: `'plotly'`, or `SvgBackend` from `pltly/react/svg` (the component itself, so plotly apps don't bundle it; [lazy-svg-backend.md](./done/lazy-svg-backend.md)), which also renders on its own with `<Plot>`'s props. Rationale: consumers migrate per-chart by flipping a prop, diffing pixels, and deleting workarounds — no codemod, no big-bang. A cleaner native API can grow later behind the same renderer; don't block migration on API design. Unsupported-in-svg features throw loudly (dev) rather than silently no-op, so each chart's migration surfaces its own gaps.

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
3. **Phase 3 — tail marks**: heatmap + marginals and a canvas fallback for `scattergl`-scale data (tomat); `pie` (380nwk) — not ported: pies are our own design, in `pltly/pie` ([`pie.md`](pie.md)). Order, smallest first: bars on a log size axis and `histogram` (tomat's three `MatsMetadataPlots`, done: [below](#phase-3-histograms-tomat)), `scattergl` (canvas, done: [below](#phase-3-scattergl-tomat)), `heatmap` with a colorbar (done: [below](#phase-3-heatmap-and-colorbar-tomat)), `xaxis2` / `yaxis2` panels with `scaleanchor` (`JointHistPlot`, done: [below](#phase-3-xaxis2-panels-and-scaleanchor-tomat)), `pie` (our own instead: [`pie.md`](pie.md)).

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
| 8 | tomat | Phase-3 marks (heatmap, scattergl-scale), log axes, relayout→URL. On `SvgBackend` it passes `modules={[heatmap, histogram, scattergl, scaleanchor]}` from `pltly/svg/modules` ([Modules](#modules-what-an-app-that-doesnt-draw-it-doesnt-bundle-path)); still on the plotly backend (pltly `0edf371`), so nothing to change yet |
| — | apvd | already react-plotly.js + pltly-data-layer; its `ErrorPlot` needs log axes, `exponentformat: 'power'`, `minor` gridlines, `yaxis2` and pan, which all exist now ([Log axes](#log-axes-apvd-tomat)) |
| — | ire, oa/automation | stay on plotly (arbitrary notebook figures; Vue/imperative). The plotly backend is never deleted from pltly — it just stops being bundled by migrated apps |

Migration mechanics: `pds local pltly` links during each app's port; dep-viz `dependents pltly` tracks the fleet (see `~/c/dep-viz/specs/scan-gaps.md` — rescan needed first). plotly.js falls out of an app's bundle when its last chart flips, which is the per-app "done" signal; then the app can drop its plotly.js dependency too, rendering `<SvgBackend>` directly (see "Without plotly.js").

**Acceptance criterion — structured parity, not pixel parity.** Pixel-identical output is an explicit **anti-goal**: it would mean reproducing plotly's bugs, several of which consumers already hand-roll around (crashes does above-bar annotations manually because `textposition:'outside'` breaks at 1 trace, and does WCAG-luminance label contrast plotly won't do), and CSS-native theming diverges by design. Instead, per chart:

- **Assert on structured output, as equality**: same data → same tick value/label arrays, same legend entries + order, same hover-row contents, mark geometry within an explicit tolerance. Parse-then-compare catches the regressions that matter (a wrong tick set, a dropped legend entry) — a pixel diff buries those under anti-aliasing and font-metric noise.
- **scrns before/after is human review, not an automated gate.**
- **Keep a per-chart "expected to differ / expected to improve" list**, so deliberate divergence is a checklist item rather than an argument re-litigated each migration.

## Non-goals

Everything in inventory §c (rangeslider, modebar, select events, subplots-as-panels, animation frames, geo/3D/statistical trace types, WebGL in hccs apps). If a future need appears, it's a new mark/feature decision — not silently in scope.

## Open questions

- Package layout: same repo, `pltly/svg` entry (suggested — keeps the tarball-pin workflow and one issue tracker) vs. a new package. Decided: this repo, as entries (`pltly/svg`, `pltly/svg/modules`, `pltly/react/svg`).
- Name for the backend/entry (`pltly/svg`? `pltly/native`?). Decided: `pltly/svg`, and `<SvgBackend>` for `<Plot backend>`.
- Canvas escape hatch: same mark API rendering to canvas for large-N (tomat's scattergl case) — decided in Phase 3: `scattergl` traces resolve to the same scatter marks, drawn on a 2D canvas ([below](#phase-3-scattergl-tomat)).
- Whether watchy's `SeriesChart` migrates onto the backend once it exists (it's the seed/prototype; convergence would dogfood the step-line mark + pin-rescale UX).

## Phase 1 progress: tick-parity spike

*(2026-09-23, branch `svg`.)* Tests the riskiest reuse-posture bet — "d3 primitives cover axis tick generation + formatting" — before any renderer exists.

### What landed

- **`pltly/svg`** subpackage (`src/svg/`, wired into `package.json` `exports`), currently just [`ticks.ts`]: `computeTicks(cfg) → { values, labels, range, dtick }`, a pure function over a plotly-subset axis config (`type: 'linear' | 'date'`, `range` or data `extent` + `padded`/`rangemode`, pixel `length` + `letter`, `tickmode`/`nticks`/`dtick` (incl. `'M<n>'`)/`tick0`, `tickformat`, `tickvals`/`ticktext`, `exponentformat`, `separatethousands`). Also exports `autoRange`, `dateToMs`, `msToDate`. Multi-line labels use plotly's `<br>`.
- **Unit tests** [`ticks.test.ts`]: 27 vitest cases, exact-equality, including host-TZ independence (`UTC` / `America/New_York` / `Pacific/Chatham`) and two "d3 is not plotly" evidence tests.
- **Parity harness** [`svg-tick-parity.spec.ts`] + `demo/svg-ticks.html`: for each of 54 axis configs, renders plotly (stock `plotly.js@2.35.3` basic dist, what `demo/` uses), reads `gd._fullLayout[<ax>]._vals` / `_rl` / `_length`, and asserts `{values, labels, range}` equal to `computeTicks`'s. The 26 date configs are re-run with the browser in `Pacific/Chatham` (UTC+13:45 in January). An `EXPECTED_DIFFS` map (name → reason, asserted to *still* differ) exists for accepted divergences.
- `playwright.config.ts` port → 5275 in this worktree, so e2e here doesn't collide with `main`'s 5274.

### Result

**54/54 configs exact** (plus 26/26 in the non-UTC TZ): tick values bit-identical (not merely within tolerance), labels identical, resolved autorange identical. `EXPECTED_DIFFS` is empty — nothing needed accepting. Configs cover inventory §a: linear auto ticks at several lengths, autorange (`normal`/`tozero`/`nonnegative`, bars' implicit tozero, degenerate single-value), default number labels (`k`/`M`/`B`, U+2212 minus, `exponentformat:'none'`), `.0%`, `+.0%`, `~s`, `.2s`, `,.0f`, explicit `dtick`/`tick0`, reversed ranges, array ticks (with/without/partial `ticktext`), date auto ticks from 30 s to 25 y, local-as-UTC range strings (the `date-ticks-tz-mismatch` scenario), `'M1'`/`'M3'`/`'M5'`/`'M6'`/`'M12'` with and without `tickformat` (`%b '%y`, `%Y`, ISO-week `%V %u`), mid-year and month-end `tick0`, numeric week/day/6 h `dtick`, date array ticks.

### What d3 covered

- **All label formatting.** `d3-format` for numeric `tickformat` (plotly itself calls d3-format; we add its 8-line `adjustFormat` shim + `-`→`−`). `d3-time-format` `utcFormat` for every date label, including plotly's *default* date labels, which are d3 format strings in `locale-en` (`%Y`, `%b %Y`, `%b %-d` + `%Y` head, `%b %-d, %Y`).
- **Timezone correctness for free**: plotly's dates are "wall-clock read as UTC"; using d3's `utc*` variants throughout makes output host-TZ-independent, verified both in vitest (`process.env.TZ`) and Playwright (`timezoneId`).

### What d3 did *not* cover (extracted from plotly instead)

d3's tick *selection* is a different algorithm, not a different implementation of the same one:

- **Step choice.** plotly's `autoTicks` rounds the rough step (`span / nt`, `nt = clamp(len/80 or len/40, 4, 9) + 1`) strictly *up* through `[2, 5, 10]` (`Lib.roundUp`); `d3-array` `ticks`/`tickStep` rounds to the *nearest* of 1/2/5 in log space. d3 picks ~2× denser ticks for the same count across common cases: y `[0, 102]` at 300 px → d3 step 10 (11 ticks) vs plotly 20 (6); x `[0, 10]` at 250 px → 2 vs 5. No count remapping fixes this (the rules disagree even at exact boundaries, e.g. rough step exactly 2 → plotly 5).
- **Date ladders.** `d3-time` `utcTicks` (what `scaleUtc().ticks()` uses) has different interval ladders: 2 months at 600 px → d3 weekly (8 ticks) vs plotly biweekly (4); 10 days → d3 daily (11) vs plotly every 2 days (6). Years and 3-hour ticks happen to agree.
- **`'M<n>'` stepping.** `utcMonth.every(n)` filters month-of-year `% n`, resetting each January, so `'M5'` lands on a different lattice from plotly's (continuous from 2000-01); `utcMonth.offset` is bare `setUTCMonth`, so a `tick0` of Jan 31 goes to Mar 2 where plotly goes to Feb 29. Both covered by tests; `d3-time` ended up a devDependency (evidence tests only).
- **Default number labels** (`numFormat` + `autoTickRound`: `5k`/`0.5B`, bare `0`, precision from `dtick`) — d3's `tickFormat` gives `5,000`/`1.0`-style output.
- **Date-label "head" de-dup** (`Jan 14<br>2024`, then `Jan 28`, …), tick rounding precision (`_tickround`), and extra precision for array ticks without `ticktext`.
- **Autorange padding** (5%-of-length `extrapad`, `tozero`/`nonnegative`).

Extracted (from stock 2.35.3 `.js`, whose function bodies the fork's TS port mirrors; each cited inline in `ticks.ts`):

| Source | Functions | ≈ plotly lines → ours |
|---|---|---|
| `plots/cartesian/axes` | `autoTicks` (linear + date branches), `roundDTick`, `autoTickRound`, `tickFirst`, `tickIncrement`, `expandRange`, `numFormat`, `formatDate` + `calcTicks`' `_prevDateHead` bookkeeping, `prepTicks`/`calcTicks`/`arrayTicks` control flow (major ticks only) | ~450 → ~300 |
| `lib/dates` | `DATETIME_REGEXP`/`dateTime2ms` (subset), `ms2DateTime`, `includeTime`, `formatDate`, `formatTime`, `modDateFormat` (`%h`, `%<n>f`), `incrementMonth`, `dateTick0` constants | ~200 → ~110 |
| `plots/cartesian/autorange` | `getAutoRange` specialized to one min + one max extreme | ~140 → ~35 |
| `lib` misc | `roundUp`, `increment`, `adjustFormat`, `numSeparate`, `mod`; `clean_ticks` `dtick`/`tick0` defaults | ~90 → ~60 |

`ticks.ts` is ~715 lines total, ~530 excluding comments/blanks (a good share of that is types + the config/resolution layer). Untangling cost was low: the coupling was to `ax` fields (`_tickround`, `_tickexponent`, `_prevDateHead`, `r2l`/`l2r`), which collapse into one `Resolved` record + an explicit state object — no `gd`/`fullLayout` dependence survived.

Two traps that break exact parity in edge cases if "cleaned up": `Math.log10(1000) === 3` but plotly's `log(1000) / LN10 === 2.9999999999999996` (feeds `floor` when the rough step is an exact power of 10); and plotly steps ticks with `Lib.increment` (float-drift correction), so naive `tick0 + k·dtick` differs in the last bits (`3 * 0.1 === 0.30000000000000004`). Both are kept verbatim.

### Verdict on "d3 covers ticks"

**Half right, and the wrong half is cheap.** d3 covers *formatting* (numeric and date) completely and makes the timezone story trivial. It does **not** cover tick *selection* if the acceptance criterion is structured parity: `d3-array`/`d3-time` pick different steps and date lattices, and plotly's default labels / head de-dup / autorange padding have no d3 equivalent. But the gap is ~400 lines of pure, typed-extractable functions, done in one sitting with 54/54 exact parity and no `gd` coupling left — the "extract from our own plotly" posture held up. Recommendation: **keep plotly's selection semantics** (not `scale.ticks()`), since tick-set parity is what makes a per-chart backend flip reviewable; d3-scale remains the right tool for value→pixel mapping, just not for choosing ticks.

### Scope flags / open decisions

- **Not covered yet**: log axes (`D1`/`D2`/`L<f>` dticks, `formatLog`; tomat/apvd, Phase 2), category axes, minor ticks, `ticklabelmode:'period'`, `ticklabelstep`/`ticklabelindex`, `rangebreaks`, `tickformatstops`, `tickprefix`/`ticksuffix`/`showexponent`, `exponentformat:'power'` (emits `<sup>`; throws), world calendars, 2-digit years, top-side/inside label de-dup variant, `hoverformat` (the same `numFormat`/`formatDate` code with `hover=true`; small follow-up). Autorange handles one `[min, max]` extent with uniform padding — marker-size `ppad`, multiple competing traces, `autorangeoptions` are not modeled.
- **Parity target — verified against stock *and* every fork build in use.** The harness's plotly is selectable: `PLOTLY_UNDER_TEST=<ESM entry>` (default: the demo's stock `plotly.js@2.35.3` basic dist; since histograms, its cartesian dist; since `scattergl`, its full dist; and an `index-basic.js` entry gets `histogram`, `heatmap` and `scattergl` registered from its `lib/`, as tomat's bundle does: `demo/src/plotly-under-test/basic-plus.js`). The fork's `dist/*.min.js` are classic scripts with no exports, so point it at the entry consumers actually import, `plotly.js/basic` → `<pkg>/lib/index-basic.js`. All 82 checks (54 configs + 26 `Pacific/Chatham` date re-runs + tz sanity) pass against stock 2.35.3 and against each consumer's installed fork build, all on plotly **3.3.1**: `3.3.1-dist.217af44` (path, crashes, awair), `f302eb6` (hbt, household-vehicles), `0fb4141` (tomat) and `d447632` (ctbk). A probe confirmed the loaded `Plotly.version` (`3.3.1`), so a silent fallback to stock can't fake a pass. So the tick logic is unchanged across plotly 2.35→3.3.1 and the fork's TS port, for every config covered.
- **Label encoding**: labels keep plotly's `<br>` line breaks (matches `ticktext` consumers already write, e.g. `generateDateTicks`); the renderer will split on it. An alternative is `string[][]` lines — decide when the axis component lands.
- **Quirks reproduced, not fixed**: `.2s` renders zero as `0.0` (d3-format behavior, identical in plotly). If a chart wants divergence (e.g. suppress), it goes in `EXPECTED_DIFFS` with a reason.

[`ticks.ts`]: ../src/svg/ticks.ts
[`ticks.test.ts`]: ../src/svg/ticks.test.ts
[`svg-tick-parity.spec.ts`]: ../e2e/svg-tick-parity.spec.ts

## Phase 1 progress: static cartesian renderer (slice 1)

*(2026-09-24, branch `svg`.)* First rendering piece: **static** charts (no hover, legend, or interaction) at structured parity with plotly.

### What landed

- **`layoutScene(data, layout, { width, height, strict? }) → Scene`** ([`scene.ts`]): pure layout pass, no DOM/React. `Scene` is plain data: plot area, per-axis range + ticks (value, pixel position, raw label, label anchor point / `text-anchor` / lines), tick-mark / gridline / zeroline / axis-line segments with stroke color + width, axis titles, bar rects (per trace, with fills and outline), scatter polylines (split at gaps) and marker centers/radius/color. Colors are resolved; ones the layout leaves unset are `var(--pltly-*, <plotly default>)` (`THEME_VARS`: paper/plot bg, text, grid, line, zeroline), explicit layout colors win. Where there's no CSS, `themeColors` gives them instead ([svg-headless.md](done/svg-headless.md)).
- **`<SvgPlot data layout width? height? strict? />`** ([`SvgPlot.tsx`]) renders a `Scene` 1:1 as plain SVG (also exported: `SceneSvg`). Size: props → `layout.width/height` → container via `ResizeObserver` (height falls back to plotly's 450). Multi-line labels/titles become `<tspan>`s with plotly's `x`/`y`/`dy = i·1.3em` scheme. Marks are clipped to the plot area.
- **Schema + validation** ([`schema.ts`]): the supported attribute paths are explicit spec trees (`SCATTER_SPEC`, `BAR_SPEC`, `LAYOUT_SPEC`, incl. allowed values). Anything else throws `UnsupportedFeatureError` naming the path (`bar.marker.pattern`, `scatter.line.shape`, `layout.xaxis.type (value "log")`, `heatmap (trace type)`); `strict={false}` warns and ignores. Non-visual attributes consumers already pass (hover, `name`, `legendgroup`, `fixedrange`, `uirevision`, …) are listed as `IGNORED`.
- **Multi-extent autorange** ([`autorange.ts`]): plotly's extremes model — per-trace `{min, max}` lists of `{val, pad, extrapad}`, collapsed across traces, then the steepest-ratio pair. Covers marker-size `ppad`, bars' implicit `tozero`, stacked/relative extents, several competing traces. The spike's `autoRange` is now a wrapper over it (ticks tests unchanged).
- **Bar positioning** ([`bars.ts`]): `cross_trace_calc` + `Sieve`, extracted. `computeTicks` gained `minDtick` (plotly's bar-driven forced tick spacing).
- Feature scope as specified: scatter `lines`/`markers`/`lines+markers` (plus plotly's default mode by point count), `line.color/width/dash`, `marker.color/size` (circles), `null` gaps + `connectgaps`, `visible: false | 'legendonly'`; bars v/h, `barmode` group/stack/overlay/relative, `bargap`, `bargroupgap`, data-unit `width` (scalar/array, ms on date axes), `offset`, `marker.color` scalar/array, `marker.line.color/width`; layout `margin` (plotly defaults otherwise), axes with everything `computeTicks` supports plus grid/zeroline/line/ticks/`tickfont`/`showticklabels`/`title`, axis `color`, `paper_bgcolor`/`plot_bgcolor`, `font`, `colorway`.

### Parity result

Harness: [`svg-scene-parity.spec.ts`] + `demo/svg.html` (side-by-side review page, one row per config, plotly left / `<SvgPlot>` right) over **36 configs** in `demo/src/svg-configs.ts` (20 scatter/axis, 16 bar; inventory shapes: path's relative bars + lines on `M3` date ticks, overlay ±bars, hourly array ticks; ctbk's stacked monthly bars with ms `width`, `bargap:0` and hairline outlines; crashes' grouped per-year bars, grouped bars + line on a date axis; scatter with gaps/markers/dashes). Both sides reduce to one comparable structure ([`svg-compare.ts`]): plot area from `_fullLayout._size`; range `_rl`; ticks from `ax._vals` + `ax._offset + ax.l2p`; drawn labels from `g.<ax>tick text` (transform + `x`/`y` + tspans); grid/zeroline/tick/axis-line paths parsed from the DOM; titles; bar rects parsed from painted `path` `d`s (plotly's `isBlank` bars skipped); markers from painted `path.point` transforms + `d` radius; colors normalized through computed style (plotly's `fill` + `fill-opacity` folded). **Scatter lines**: plotly *simplifies* the painted `path.js-line` (drops near-collinear points within ~0.75 px), so the full point list comes from calcdata + `c2p`, and the painted `d`s supply each segment's first/last point (which survive simplification and pin down gap splitting). Tolerances: exact for ranges, tick values, text, anchors, colors, stroke widths, dash arrays, marker radius, font sizes, counts; ≤0.5 px for pixel coordinates. A second test per config checks `<SvgPlot>`'s DOM draws every scene element (rect/polyline/circle/label counts).

| plotly build | exact | expected diff | unresolved |
|---|---|---|---|
| fork 3.3.1 (`~/c/hccs/path/www` → `lib/index-basic.js`; `window.plotlyVersion` = `3.3.1`, asserted via `PLOTLY_EXPECT_VERSION`) | **36** | 0 | 0 |
| stock 2.35.3 (demo default; probe `2.35.3`) | 34 | 2 | 0 |

Every non-accepted pixel coordinate matched to <0.001 px (max deviation logged per case: 0.000 on both builds), i.e. well inside the 0.5 px bound — the pass is not relying on the tolerance. That's because the pixel rules are extracted, not approximated: `l2p`'s 2-decimal rounding, `crispRound`ed line widths, `getLinePosition`'s half-line-width offsets, `makeLabelFns` standoffs, and bar pixel snapping (`roundWithLine` / `expandToVisible`).

**Stock vs fork disagree** in 2 configs (`EXPECTED_DIFFS_STOCK`, stock-only): stock only forces a minimum dtick from bars in *group* mode; the fork's unified `setOffsetAndWidth` also does it for stack/relative when traces overlap (so stacked integer-position bars get ticks every 1 at the first bar, weekly Wednesday bars get weekly ticks on Wednesdays rather than Sundays). `pltly/svg` follows the fork. Tick parity (`svg-tick-parity`, 82 checks) also passes against the fork build.

### Negative controls

Each perturbation was applied temporarily, the parity spec run (stock unless noted), then reverted (`git checkout`):

| Perturbation | Result |
|---|---|
| Shift the first bar of every trace 1 px right | 16/16 bar configs fail (`bars[0].rects[0].x: 71.4 vs 70.4`) |
| Stack traces in reverse order (swap stacked segments) | 7/7 stack/relative configs fail; group/overlay pass (expected) |
| Ignore gaps (never split lines) | both gapped `connectgaps:false` configs fail; the `connectgaps:true` one passes (expected) |
| Marker radius +0.25 px (exact-compared) | all 8 marker configs fail |
| y tick labels 0.6 px left (just past the 0.5 px bound) | 35/36 fail; the one pass is `bar horizontal stacked`, whose stock-only expected diff already covers `y.labels` (a known blind spot of that entry on stock) |
| Drop the bar min-dtick forcing (fork build) | 4 fail: weekly stacked, horizontal stacked, horizontal grouped, legendonly-grouped |

### What was extracted

| Source (fork `src/`) | Functions | → ours |
|---|---|---|
| `plots/cartesian/autorange.ts` | `findExtremes` (symmetric `ppad`), `collapseArray`/`collapseMin/MaxArray`, `concatExtremes`, `getAutoRange` + `makePadFn`'s pad | `autorange.ts` ~170 code lines |
| `traces/bar/cross_trace_calc.ts`, `sieve.ts`, `lib/search.ts#distinctVals`, `axes.ts#minDtick` | `setGroupPositions` (all 4 modes), `setOffsetAndWidth`, `applyAttributes`, `setBarCenterAndWidth`, `updatePositionAxis`, `setBaseAndTop`, `stackBars`, `unhideBarsWithinTrace`, `collectExtents`' spans, `Sieve` | `bars.ts` ~280 |
| `traces/scatter/calc.ts` | `calcAxisExpansion` (x unpadded for lines-only, `ppad = max(size/1.6, 3)`, cancels bar min-dtick), `calcMarkerSize` | in `scene.ts` |
| cartesian/scatter/bar `*_defaults.ts`, `plots.ts` | axis line/grid/tick defaults incl. `noGrids` on bar position axes, grid color = `tinycolor.mix(color, combine(plot_bg, paper_bg), 90.9)`, scatter default mode (<20 pts → lines+markers), marker color inheriting `line.color`, `colorCnt` skipping `visible:false` | in `scene.ts`; `color.ts` ~80 |
| `set_convert.ts`, `subroutines.ts#lsInner`, `axes.ts` (`drawOne`, `clipEnds`, `makeTickPath`, `makeLabelFns`, `positionLabels`' multi-line shift, `drawGrid`, `shouldShowZeroLine`/`anyCounterAxLineAtZero`, `drawTitle`), `bar/plot.ts` pixel snapping, `bar/style.ts`' `crispEdges` (stacked bars of more than one trace, and gapless unoutlined ones: no antialiased seams, and a sub-pixel segment under its outline shows nothing), `drawing#dashStyle`/`crispRound` | pixel layout | in `scene.ts` |

Sizes: `scene.ts` ~640 code lines (of 815), `schema.ts` ~230, `SvgPlot.tsx` ~150, `autorange.ts` ~170, `bars.ts` ~280, `color.ts` ~80. `pltly/svg` bundled (esbuild, minified, React external, incl. `d3-format`/`d3-time-format`): **48.7 KB min / 19.1 KB gz**, vs plotly-basic's ~1 MB min / ~270 KB gz. No new dependencies (no `d3-scale`/`d3-shape`: value→pixel is plotly's two-line `setScale`/`l2p`, which also gives the exact rounding; paths are `<polyline>`/`<rect>`).

### Scope flags / decisions

- **Legend**: not rendered. plotly shows one when `showlegend: true` or by default with ≥2 legend-eligible traces, and it can push the right margin, so both cases throw `UnsupportedFeatureError: layout.showlegend` (warn with `strict={false}`). Every existing consumer chart will therefore need `showlegend:false` or `strict={false}` until the legend slice lands.
- **Tick-label auto-rotation** (`tickangle` default `'auto'`: plotly rotates x labels 30°/90° when they'd overlap, measured with real text) is not modeled; `tickangle` is rejected. Configs avoid overlapping labels. Same for title placement: we use `drawTitle`'s formula, *without* `Titles.draw`'s measured label-avoidance nudge; titles matched exactly in all configs here, but crowded labels could diverge.
- **`automargin`** rejected (only `false` accepted); margins are explicit or plotly's defaults.
- **Axis `type` autodetection** is simplified (all-numeric → linear, all-date-strings → date, else throws as category). Explicit `type` recommended.
- **Scatter line simplification** isn't reproduced (we keep every point); visually identical within plotly's own tolerance, and the harness compares at the calcdata level for exactly this reason.
- **Not covered**: `base`, `offsetgroup`/`alignmentgroup`, `barnorm`, `cornerradius`, `marker.size` arrays (bubbles), marker symbols/lines/opacity, `line.shape`, `fill`, `autorange: 'reversed'`, ticks `inside`, `tickangle`, `yaxis2`, category/log axes, named CSS colors in computations (a default grid color needs hex/rgb/hsl `color` + backgrounds; named colors elsewhere pass through).
- The default grid color is only themeable (a CSS var) when the background is plotly's white; a custom `plot_bgcolor` makes it a concrete mixed color, as plotly computes it.
- Test files under `src/` are emitted to `dist/` by `tsc` (pre-existing for all subpackages; now also `SvgPlot.test.js`). Vitest now also picks up `*.test.tsx`.

[`scene.ts`]: ../src/svg/scene.ts
[`SvgPlot.tsx`]: ../src/svg/SvgPlot.tsx
[`schema.ts`]: ../src/svg/schema.ts
[`autorange.ts`]: ../src/svg/autorange.ts
[`bars.ts`]: ../src/svg/bars.ts
[`svg-scene-parity.spec.ts`]: ../e2e/svg-scene-parity.spec.ts
[`svg-compare.ts`]: ../demo/src/svg-compare.ts

## Phase 1 progress: legend + interaction core (slice 2)

*(2026-09-24, branch `svg`.)* The legend, pltly's legend interactions on the SVG backend, and a headless interaction core shared by both backends. Every real consumer chart was blocked on the first; `layoutScene` no longer throws on `layout.showlegend`.

### What landed

- **Headless interaction core** ([`src/interaction/`], new `pltly/interaction` entry). Both backends run it:
  - [`fade.ts`]: `traceActivity` / `fadeTargets(traces, active, { soloMode, fadeOpacity, activeStyle, inactiveStyle })` → per-trace style overrides. It carries the legendgroup shadow-trace contract verbatim: legendgroup-primary, with color disambiguating only groups that have more than one visible member, plus the `hoverinfo:'skip'` exemption. Also `soloVisibility` (`'hide'` mode), `flattenStyle`, `applyStyle`. `Plot.tsx#applyFadeSolo` calls it and keeps its own dispatch (restyle grouping, `_pltlyOrigs`, the in-place pre-react mode). That refactor is its own behavior-preserving commit: all plotly-backend e2e green, `fade-linked-atomic` 30/30 under `--repeat-each=30`. 11 vitest cases cover the three shadow cases, fallbacks, options and the exemption.
  - `useHoverTrace`: hover state with the 16ms mouseout debounce. `useLegendHover` is now just its plotly DOM binding.
  - `useActiveTrace`: `useSoloTrace` + `externalActiveTrace` + `onActiveTraceChange` / `onHoverTraceChange`.
  - `useOutsideDismiss`: the tap-vs-drag threshold (`tap.ts`, moved here) and `[data-pltly-keep-pin]`. Legend items of *either* backend never dismiss. `Plot.tsx` adds its plotly-only keeps (`.trace`, annotations).
- **Legend layout** ([`legend.ts`]), part of `layoutScene`, with a new `legend` field on `Scene`. It covers:
  - `showlegend`, including plotly's default: ≥2 legend traces, and an explicit `showlegend: true` counts twice, so a single trace with it shows a legend.
  - `orientation` `v`/`h`, `x`/`y`/`xanchor`/`yanchor` (incl. `auto`), and `traceorder`: `normal`/`reversed`/`grouped`/both. The default is `reversed` for stacked bars and `grouped` whenever any trace has a legendgroup.
  - `legendrank`, `tracegroupgap`, `entrywidth` + `entrywidthmode`, `font`, `bgcolor`/`bordercolor`/`borderwidth`, per-trace `showlegend`, and `margin.autoexpand`.
  - Horizontal rows with wrapping, and grouped columns. `visible:'legendonly'` entries are drawn at 0.5 opacity. Unnamed traces show `trace <i>`.
  - Symbols: line (dash, width capped at 10), marker (size clamped to 2–16), line+marker, and the bar square (outline capped at 5, first color of array colors).
  - The trace's `opacity` fades its legend symbol, as plotly's `g.layers` does. Traces gained `opacity` generally, applied to marks and legend.
  - **Legend automargin**: the legend's push feeds ports of `autoMargin`/`doAutoMargin`, following `_doPlot`'s `marginPushers` → `marginPushersAgain` two-pass sequence (the legend keeps the position of its last draw; the plot area comes from the last `doAutoMargin`).
  - Text width comes from an injected `measureText(text, font)` ([`measure.ts`]): canvas `measureText` with plotly's font stack in the browser, a deterministic stub in vitest, and font files elsewhere (`fontMeasureText`, [svg-headless.md](done/svg-headless.md)) (`layoutScene` stays pure).
  - A legend too tall for the plot scrolls (added later; see [part 6](#crashes-features-part-6-tall-legends)).
- **`<SvgPlot>` interaction**: the same interaction props as `<Plot>` (`disableLegendHover`/`disableSoloTrace`/`disableSoloDismiss`, `soloMode`, `traceNames`, controlled `soloTrace`, `externalActiveTrace`, `onActiveTraceChange`/`onHoverTraceChange`, `onResetSolo`, `fadeOpacity`, `activeStyle`/`inactiveStyle`, `boldWeight`), with the same enable-flag logic.
  - Styling is **declarative**: `fadeTargets` overrides are merged into the data before `layoutScene`, so each state change is one render and one paint.
  - Axis ranges are pinned to the unstyled scene's, as `applyFadeSolo` pins them (before the restyle, since `51e014e`).
  - `'hide'`: `soloVisibility` plus the y-autorange override the plotly path uses.
  - Legend items take mouseover/mouseout/click/dblclick. Touch taps arrive as the same synthesized mouse events, exactly as on plotly's legend. The pinned entry is bold.
- **`<Plot backend="svg">`** (since 2026-12-20 `<Plot backend={SvgBackend}>`): `Plot` dispatches at the top (`SvgBackend` / `PlotlyPlot`), so neither path's hooks are conditional. The SVG path uses the same theme → mobile-safe → user layering (`mergePlotLayouts`, now shared) and the provider `boldWeight`.
  - Unsupported props throw `UnsupportedFeatureError: <Plot backend="svg"> <prop>`: `brush`/`onBrushChange`, `linkedTraces`, annotation events, `onRelayout`, `onDoubleClick`, `onHover`/`onUnhover`, `onTraceReorder`, `onLegendClick`/`onLegendDoubleClick`, `highlight`, `onInitialized`/`onUpdate`/`onAfterPlot`, `fadeInactiveAxis`, non-zero `legendLetterSpacing`, and `config` keys other than no-ops.
  - The default plotly path is unchanged (all pre-existing e2e green).
- **Review pages**: `demo/svg.html` (scene parity, now 56 cases incl. 20 legend) and `demo/svg-interact.html` (10 fixtures, both backends side by side, with a live `onActiveTraceChange` log). The demo's fixture data moved to `demo/src/fixtures.ts`.

### Legend scene parity

[`svg-scene-parity.spec.ts`] reads plotly's legend from the DOM:
- `g.legend`/`g.groups`/`g.traces` translates
- `text.legendtext` x/y + lines
- the symbol paths
- `rect.legendtoggle`, `rect.bg`
- `_fullLayout.legend._width`/`_effHeight`

Entry order, text, symbol kinds, colors, stroke widths, radii, opacities and font sizes are compared **exactly**. Legend geometry (box, items, text anchors, symbols, hit rects) is compared within **`LEGEND_PX_TOL` = 1px**. Plot area and axes keep the existing 0.5px.

| plotly build | configs | worst legend deviation | worst other pixel deviation |
|---|---|---|---|
| fork 3.3.1 (`~/c/hccs/path/www` → `lib/index-basic.js`, probe `3.3.1`) | 56/56 exact-or-in-tolerance | **0.047px** (canvas vs `getBoundingClientRect` text width) | 0.000 |
| stock 2.35.3 (probe `2.35.3`) | 56/56, 8 with accepted stock-only diffs | ≤1px on every non-accepted path (the logged max, 2.5px, is the accepted hit-rect width; not separately measured) | ≤0.5px on every non-accepted path (logged maxima include the accepted tick diffs) |

Canvas `measureText` and plotly's `Drawing.bBox` agreed to well under 0.1px, so the ceil'd legend widths, margins and plot areas all matched. The 1px tolerance is headroom for other fonts/platforms, not something these runs needed.

Stock-only diffs, added to `EXPECTED_DIFFS_STOCK`; the fork wins:
- Horizontal legend toggle (hit) rects: stock pads them by `itemGap / 2`, the fork by `itemGap` (`draw.ts#computeLegendDimensions`). Five horizontal configs; invisible.
- `legend stacked bars (default reversed)`: the known stack-mode min-dtick difference.

### Interaction parity

[`svg-interaction-parity.spec.ts`] renders each fixture alone per backend (`svg-interact.html?fixture=&backend=`), drives the same real Playwright gestures at each backend's own legend items, and asserts **equal** results after every step:
- the full `onActiveTraceChange` log
- DOM-derived per-trace state: drawn/hidden, trace-group opacity, line color + width, bar fill + pixel width
- legend entries: order, `legendonly` dimming, symbol opacity
- the y axis's resolved range + tick labels (for `'hide'`)

Fixtures: default fade, `activeStyle`/`inactiveStyle` (`line-emphasis`), `fadeOpacity`, `shadow-fade`, `shadow-recolor`, `shadow-multi`, bar fade, bar active `width` (narrower and wider), `soloMode:'hide'` on lines and on stacked bars with a pinned y range.

Gestures:
- **Mouse**: hover, mouseout, hover, glide to the next item through a gap (5ms, less than the debounce), click-pin, hover-preview while pinned, click another, unpin, click inside the plot area (dismisses on both: plotly's drag cover isn't `.trace`), page click.
- **Touch** (`hasTouch`): legend tap, page drag (keeps the pin), page tap (dismisses), tap/untap.

Two SVG-only tests pin the state machine (full logs, mouse and touch), because parity alone would pass if both backends were wrong the same way. One more pins the SVG's range pinning.

Results: **27/27 on the fork (3.3.1) and 27/27 on stock (2.35.3).**

**Found two plotly-backend bugs, since fixed on `main` (`51e014e`)**, where the plotly backend deviated from its own intent. Both were first recorded here as asserted "expected to improve" diffs; after the fix, those assertions failed as designed and were removed, so bold and bar geometry are now compared exactly on every fixture:
1. **Pinned-legend bold was lost** whenever a fade restyle followed the bold: on a pin switch, and also on a quick click or tap (hover and click land together, so the hover's restyle runs after the pin's bold; on touch that's every tap). The restyle redraws plotly's legend (`doTraceStyle` → `legend.draw` → `Drawing.font`), and restyles emit no `plotly_afterplot` to re-bold on. Fix: re-apply bold once the restyles settle.
2. **Layout-affecting active styles shifted the axes** (`bar-active-wide`, `width: 1.6`): the width restyle is a calc edit, so plotly re-autoranged *before* `applyFadeSolo` pinned "the current" range, pinning the widened one. Fix: pin before restyling (and skip the relayout when both axes are already pinned).

### Negative controls

Each perturbation was applied, the relevant specs run, then reverted (`git checkout`):

| Perturbation | Result |
|---|---|
| `fadeTargets`: require a color match for single-member groups (the old `(legendgroup, color)` tuple rule) | vitest `ignores color when the group has one visible member` fails; e2e `shadow trace: different-color shadow still fades` fails; interaction parity passes (shared code: both backends agree, as designed) |
| First attempt at the above (drop the single-member branch) | all pass: semantically a no-op (the "any member active" fallback gives the same answer), so replaced by the row above |
| Drop the mouseout debounce | first attempt passed everything: a real move between adjacent items fires mouseout+mouseover in one dispatch, which React batches. Added the `glide` gesture; now the mouse state machine fails (an extra intermediate `null` in the log); parity passes (shared) |
| Shift every legend item 2px right | 20/20 legend configs fail scene parity on the fork (`legend.items[0].x`, `text.x`, `line.x1`, …) |
| Remove the tap threshold from `useOutsideDismiss` | `scroll-solo-dismiss` "scroll keeps solo" (plotly backend) and the touch state machine fail; touch parity passes (shared) |
| SVG only: don't pin ranges for styled scenes | originally undetected (`width: 0.25` never moves the range). Added `bar-active-wide` + an SVG pinning test, which now fails |
| SVG only: drop the `'hide'` y-autorange override | `hide-bars-stacked` parity fails at the first hover |
| SVG only: ignore `inactiveStyle` | `line-emphasis` parity fails at the first hover |

The core-vs-backend split is visible in these results. Parity catches backend divergence; bugs in shared code are caught by the core's unit tests, the plotly-backend e2e, and the SVG state-machine tests.

### What was extracted

| Source (fork `src/`) | Functions | → ours |
|---|---|---|
| `components/legend/defaults.ts` | `groupDefaults`: `showlegend` default, default `traceorder`, orientation-dependent `x`/`y`/anchors | `legend.ts#showsLegend`, `resolveLegend` |
| `components/legend/get_legend_data.ts` | grouping/collapse, `legendrank` + group-min-rank sort, reversal | `resolveLegend` |
| `components/legend/draw.ts` | `computeTextDimensions`, `computeLegendDimensions` (v / h / h-grouped, wrapping, `entrywidth`, ceil), `drawOne` anchoring + `autoexpand` constraint, `expandMargin`, `getTraceWidth`, toggle rect | `layoutLegend` |
| `components/legend/style.ts` | symbol geometry and bounds (`boundLineWidth`, `boundVal`), `centerTransform` | `layoutLegend` |
| `plots/plots.ts`, `plot_api/plot_api.ts#_doPlot` | `autoMargin`, `doAutoMargin`, `didMarginChange`, marginPushers two-pass | `autoMargins`, `layoutWithLegend` |
| `lib/anchor_utils.ts`, `constants/alignment.ts`, legend `constants.ts`/`attributes.ts` | anchor resolution, `FROM_TL`/`FROM_BR`, `itemGap` 5, `itemwidth` 30, `tracegroupgap` 10 | constants in `legend.ts` |

Sizes:
- `legend.ts` ~480 lines incl. types and docs (the `computeLegendDimensions` port is most of it); `SvgPlot.tsx` ~360 (+~210 for legend rendering and interaction); `src/interaction/` ~310 total; `SvgBackendPlot.tsx` ~120.
- Bundled (esbuild, minified, React external): `pltly/svg` **64.3 KB min / 25.0 KB gz** (was 48.7 / 19.1; it now includes the interaction core), `pltly/interaction` 4.3 / 1.9 KB.

### Scope flags / decisions

- **`legendMode` presets (`'toggle'` / `'solo'` / `'pin'`) are next.** Today both backends implement only the pin/fade(+hide) behavior. When clicks aren't intercepted (`disableSoloTrace` without `onActiveTraceChange`), plotly falls back to its native visibility toggle and the SVG backend does nothing. That is plotly's `'toggle'`, which should land as a preset. `onLegendClick`/`onLegendDoubleClick` throw on the SVG backend until then.
- **Correction to the slice brief**: plotly draws **one legend entry per `showlegend` trace, not one per legendgroup**. Groups only affect order and spacing (default `traceorder: 'grouped'` when any legendgroup is set: vertical groups 10px apart, horizontal groups as columns). Shadow traces get no entry because they're `showlegend: false`. `grouped` therefore wasn't optional: every shadow fixture uses it.
- Not modeled: legend titles, `legendgrouptitle`, scrolling (throws), `xref`/`yref: 'container'`, `itemwidth`/`itemgap`/`textgap`/`indentation`/`valign`/`itemsizing`, `maxheight`, pseudo-HTML in names other than `<br>`, marker opacity/line in legend symbols.
- **Theming**: `<Plot backend="svg">` applies the same JS `themedLayout` as the plotly path (structured parity). Moving the SVG path to its CSS-var theming is a later, deliberate divergence.
- `useOutsideDismiss` treats both backends' legend items as keep-pin regions. That only differs from before on pages mixing backends (a click on an SVG legend no longer dismisses a plotly plot's pin).
- Harness quirk (pre-existing): a failing `svg-scene-parity` case hangs to the 30s test timeout after its assertion (shared `beforeAll` page), so a mass failure takes ~10 min.

[`src/interaction/`]: ../src/interaction/
[`fade.ts`]: ../src/interaction/fade.ts
[`legend.ts`]: ../src/svg/legend.ts
[`measure.ts`]: ../src/core/measure.ts
[`svg-interaction-parity.spec.ts`]: ../e2e/svg-interaction-parity.spec.ts

## Phase 1 progress: hover labels + spikes (slice 3)

*(2026-09-25, branch `svg`.)* Hover on the SVG backend at structured parity with plotly: hit-testing, label text and geometry, unified boxes, spikes, events, touch and dismissal.

### What landed

- **Hit-testing is pure**: `hoverPoints(scene.hover, pointer) → HoverResult | null` ([`hover.ts`]). `layoutScene` builds a `HoverModel` once per scene (axes with `l2p` parameters and tick state, per-trace calc values, bar positions/extents, resolved `hoverinfo`/`hoverlabel`/spike settings), so a pointer move never recomputes the scene. It ports plotly's `_hover` for scatter points and bars:
  - per-trace distance caps (`hoverdistance`), `closest` pruning, plotly's `getClosest` tie-break (last index wins);
  - the compare pass that `x` *and both unified modes* run (winning point, re-search at its coordinates, the `insert` dedupe), `sortHoverData` + bars last;
  - `cleanPoint` (clamping, `hoverinfo` flags, `posref`), and spike point selection, including the spike-only search when nothing hovers (`spikesnap` other than `'hovered data'`).
- **Efficiency**: plotly scans every point on every move. For scatter traces whose valid x are non-decreasing, `x`/unified search is a binary search plus a scan over tied distances, and `closest` expands outward from the insertion point until `|dx| − radius` exceeds the best distance. The winner (including the tie-break) is the linear scan's; a randomized vitest (duplicates, gaps, markers, all three modes) asserts equality against the scan. **100k points: 4.6µs per hover** vs 2145µs for the plotly-style scan (asserted bound: < 150µs).
- **Label layout is pure**: `hoverLabels(result, model, measureText) → HoverScene` ([`hoverLabels.ts`]).
  - The unified box is plotly's mock legend: title = the common label; rows `name : value` sorted by trace index, then the main legend's `traceorder` (grouped with 7px gaps, reversed for stacks); legend symbols (via `legend.ts#legendSymbol`, the hovered bar's own color); placement with plotly's right/left/top/bottom flips.
  - Per-point labels: plotly's colors (`combine`, `contrast`), name box, `anchor` start/end/middle flips, `hoverAvoidOverlaps` (verbatim, including axis-label avoidance and plotly's "removed labels still push" quirk), `alignHoverText`, `hoverlabel.align`; the `x` common axis label.
  - Spikes: `createSpikelines` (`toaxis`, `across`, `marker`, `spikesnap: 'cursor'`, default color by readability), in plotly's DOM order.
  - Text: `hovertemplate` (`%{key}`, nested `a.b[0]`, `:d3-format`, `|d3-time-format`, `*Label` fallbacks, `xother`, `<extra>`, the fork's `'-'` fallback), `namelength` truncation (`plainText`), axis `hoverformat` / trace `x|yhoverformat` via `ticks.ts#hoverLabelText` (the tick formatter with `hover = true`, which the tick spike flagged as a follow-up).
  - Text boxes need ascent/descent: `MeasureText` may now return them (canvas `fontBoundingBox*`). A probe confirmed Chrome's SVG `<text>` box is `(lines − 1)·1.3·size + ascent + descent` tall, top at `baseline − ascent`.
- **Rendering**: `<HoverLayer>` ([`HoverLayer.tsx`]) draws into `<SvgPlot>`'s SVG (after the legend) and owns the pointer state, so a move re-renders only it. `SceneSvg` is memoized. An e2e test observes the SVG with a `MutationObserver` while the mouse sweeps the plot: zero mutations outside the hover layer.
- **Events**: `onHover` / `onUnhover` on `<SvgPlot>` and `<Plot backend="svg">`, with plotly's `hoverChanged` semantics and `points[i].curveNumber/pointNumber/pointIndex/x/y/data/customdata/text/hovertext` (+ bars' `label`/`value`); `data` is the caller's trace, not the styled copy. `customHover` still throws.
- **Touch and dismissal**: the document-level tap-vs-drag rules moved to `src/interaction/hoverDismiss.ts` (`listenHoverDismiss`), shared by both backends; `usePlotlyHoverDismiss` now runs on it (behavior-preserving; its own commit). On the SVG backend a tap on the plot area shows the hover at the tap point with no `onHover` event, as plotly's tap→click path does. A drag/scroll clears it, as does a tap off the plot or the pointer leaving the plot (or moving onto the legend). `disableHoverDismiss` is honored.
- **Legend state**: hover runs over the styled scene, so faded traces still hover (their unified-row symbols fade, as plotly's `g.layers` opacity does) and `'hide'`-solo'd traces (`legendonly`) don't.
- **Schema**: hover attributes are validated instead of ignored: `hovermode` (`'y'` rejected), `hoverdistance`, `spikedistance`, layout/trace `hoverlabel`, `hoverinfo` flags, `hovertemplate` / `hovertext` / scatter `text` (markup other than `<br>` / `<extra>` rejected), `customdata`, axis `hoverformat` and spikes.
- **Review page**: `demo/svg-hover.html` renders every hover fixture with both backends side by side; `?fixture=<id>&backend=<plotly|svg>` renders one (what the specs drive).

### Parity

[`svg-hover-parity.spec.ts`] renders each of **37 fixtures** per backend. For each, it moves the real mouse over the same 39 positions: an 8×3 grid over the plot area (edges 0.5px inside), 1px inside each border, trace 0's first six data points (plotly's own pixels) and the midpoints between them. After every move it compares:
- hovered points (`curveNumber`, `pointNumber`, `x`, `y`, `customdata`, from `onHover`), exactly;
- label text (per-point `nums`/`name` lines, anchors, font size/family, colors; common label; unified title and rows in order, row symbols), exactly;
- label geometry (box path vertices incl. the arrow tip, text anchors, the name box, unified box and rows), within **1px**;
- spikes (endpoints, marker circles) within **0.5px**, with colors, widths and dashes exact.

At the end it also compares the full `onHover`/`onUnhover` log, which ends with a move off the plot.

Fixtures: `x unified` (lines, markers, grouped/stacked/relative bars + line, daily dates, monthly stacked bars with ms `width` + `hoverformat: '%b %Y'`, gaps), `x` (lines, five close traces pushed apart, grouped bars, edge flips with long names), `closest` (lines, sized markers, bars), `y unified` (horizontal bars, plain and stacked), hovertemplates (`%{y:,.0f}` + `<extra></extra>`, `%{customdata[i]}` / `%{customdata[1]:.1%}` / `%{fullData.name}` / `<br>` / `<extra>%{fullData.name}</extra>`, `%{x|%b %d, %Y}`), axis `hoverformat`, `tickformat: '.0%'` without `hoverformat` plus a trace `yhoverformat`, `hoverinfo: 'skip'` shadows, `hoverinfo` flags incl. `'none'`, `text`/`hovertext`, layout/trace `hoverlabel` styling (bg, border, font, `align`, `namelength`), unified `hoverlabel` + truncated names, spikes (`toaxis+across` on both axes, `marker` + `spikesnap: 'cursor'` + color/dash/thickness, `spikesnap: 'data'` with `hoverdistance: 5` (31 spike-only positions), bars), legendgroups, pinned-trace fade (unified and `x` + `activeStyle`), `soloMode: 'hide'`, `hovermode: false`.

| plotly build | fixtures | hovered positions | worst label deviation | worst spike deviation |
|---|---|---|---|---|
| fork 3.3.1 (`~/c/hccs/path/www` → `lib/index-basic.js`, probe `3.3.1`) | **37/37**, no accepted diffs | 914 of 1443 | **0.262px** (`hoverlabel-styled`, Georgia font); ≤ 0.047px everywhere else | 0.000px |
| stock 2.35.3 (probe `2.35.3`) | 37/37, 17 with accepted stock-only diffs | 914 of 1443 | 0.262px | 0.000px |

The label deviations come from text measurement (canvas `measureText` vs Chrome's `getBoundingClientRect`, which snaps widths to 1/64px) feeding label widths and positions. Unified boxes (whose widths plotly `ceil`s) and spikes matched exactly (0.000px) on every fixture.

Stock-only diffs (`EXPECTED_DIFFS_STOCK`); the fork wins:
- **Unified box background** (the 14 other unified fixtures): with the legend hidden, stock uses `paper_bgcolor` (transparent under pltly's theme). The fork always has a legend container, so it uses `combine(legend.bgcolor, paper_bgcolor)` (opaque).
- **Unified row order for stacked bars** (`x-unified-bars-stack`, `y-unified-hbars-stack`, `date-monthly-bars`): stock lists rows in trace order; the fork forces the main legend's `traceorder` (reversed for stacks).

[`svg-hover-dismiss.spec.ts`] replays `scroll-hover-dismiss`'s gestures on both backends: a fresh drag, a tap, a drag after a tap, a tap off the plot, and the mouse entering then leaving. It asserts the same outcomes (`{ drag: 0, tap: 1, dragAfterTap: 0, afterTapOff: 0, mouseOn: 1, mouseOff: 0 }` hover elements) and that a touch tap emits no `onHover` on either backend. Stock and fork: 2/2.

All parity specs against the fork: tick 82, scene 114, interaction 26, hover 40 + 2 (264 passed). Full e2e on stock: 288 passed, plus the two spike fixtures added after it (hover specs re-run: 45 passed). `fade-linked-atomic` 30/30 under `--repeat-each=30` (the plotly backend's hover dismissal was refactored onto the shared core).

### Task 0: interaction-parity runtime

`svg-interaction-parity` went from **3m29s to 1m28s** (26/26 on stock, 78/78 under `--repeat-each=3`, 26/26 on the fork):
- The fixtures set `config.doubleClickDelay: 50`, a no-op on the SVG backend (already in `IGNORED_CONFIG`).
- Steps wait a short minimum (30ms; 45ms after a mouseout, for the 16ms debounce; 70ms after a click, past the 50ms delay), then poll until two snapshots 25ms apart agree.
- One fixed wait remains: consecutive *real* taps stay ≥ 450ms apart. Chrome synthesizes a native `dblclick` for taps inside its double-tap window, even on adjacent legend items, and the SVG legend handles `dblclick`. Correction to the brief: the SVG backend does have double-click semantics (native `dblclick` on legend items resets the pin); it just doesn't time them from `doubleClickDelay`.

### Negative controls

Each was applied, the listed tests run (stock), then reverted (`git checkout`):

| Perturbation | Result |
|---|---|
| Hit-test off by one (`index + 1` on scatter points) | 8/13 hover vitests fail; parity `x-unified-lines`, `x-lines`, `closest-markers` fail |
| Binary search returns the first of tied points (not the last) | vitest "ties go to the last index" and the randomized binary-vs-linear test fail |
| Drop the last unified row | vitest unified-box test fails; parity fails on all 8 unified fixtures run (incl. single-trace `template-y-fmt`) |
| Shift per-point labels 2px right | parity `x-lines`, `closest-bars`, `hoverlabel-styled`, `edges` fail |
| Break `%{y:,.0f}` (drop the `,`) | vitest hovertemplate test fails; parity `template-y-fmt` fails; `template-customdata` / `template-date` (no `,` formats) pass, as expected |
| Ignore `hoverinfo: 'skip'` | vitest `skip` test fails; parity `skip-shadows` fails |
| Hover `legendonly` (hide-solo'd) traces | parity `legend-hide` fails; `legend-fade`, `legend-fade-x` pass (expected) |
| Unified row symbols ignore trace opacity | parity `legend-fade` fails; `legend-fade-x` (no symbols) passes |
| x spikes 0.6px right (just past 0.5px) | parity fails on 4/5 spike-bearing fixtures run; `spikes-styled` (x `spikesnap: 'cursor'`) passes, as expected |
| No SVG hover dismissal | `svg-hover-dismiss` fails (tap-off never clears) |

### What was extracted

| Source (fork `src/`) | Functions | → ours |
|---|---|---|
| `components/fx/hover.ts` | `_hover` (search order, caps, closest pruning, compare pass + `insert`, `sortHoverData`, spikes incl. spike-only search), `cleanPoint`, `orderRangePoints`, `getCoord`, `hoverChanged` | `hover.ts` |
| `components/fx/helpers.ts`, `traces/scatter/hover.ts` + `get_trace_color.ts`, `traces/bar/hover.ts` + `event_data.ts` | `getClosest`, `inbox`, `quadrature`, `getDistanceFunction`, `makeEventData`; scatter `dx`/`dy`/`dxy` (kinked distances), bar `hoverOnBars`, `getTraceColor` | `hover.ts` |
| `components/fx/hover.ts` | `createHoverText` (unified mock legend + placement, per-point labels, common label), `getHoverLabelText`, `hoverAvoidOverlaps`, `getHoverLabelOffsets`, `getTextShiftX`, `alignHoverText`, `createSpikelines`, `plainText` | `hoverLabels.ts` |
| `components/legend/draw.ts`, `get_legend_data.ts`, `style.ts` | `computeTextDimensions` / `computeLegendDimensions` (vertical, grouped, top title) as the unified box uses them; grouping/order; symbols | `hoverLabels.ts`, `legend.ts#legendGroups` / `#legendSymbol` |
| `lib/index.ts`, `lib/svg_text_utils.ts` | `templateFormatString` (`hovertemplateString`), `numberFormat`, `fillText`, `plainText` | `hoverLabels.ts`, `ticks.ts#templateNumberFormat` |
| `plots/cartesian/axes.ts` | `hoverLabelText` → `tickText(…, 'hover')`: `numFormat` hover branch, `formatDate` hover head placement, array-mode `ticktext` match | `ticks.ts#hoverLabelText` |
| `plots/cartesian/layout_defaults.ts`, `fx/{layout_attributes,hoverlabel_defaults,defaults,calc}.ts`, `lib/coerce.ts#coerceHoverinfo`, `legend/defaults.ts` | spike defaults (unified: `across`, 1.5px, `dot`, axis color), `hoverdistance`/`spikedistance`/`namelength` defaults, unified `hoverlabel` inheritance, lone-trace `hoverinfo` | `scene.ts#hoverModel` |
| `traces/bar/cross_trace_calc.ts` | `t.bardelta`, `t.bargroupwidth`, `collectExtents`' `extents` | `bars.ts`, `scene.ts` |
| `components/color/index.ts`, tinycolor2 | `combine`, `contrast`, `addOpacity`, `readability`, `isDark` | `hoverLabels.ts` |
| `components/dragelement/*`, `usePlotlyHoverDismiss` | tap-vs-drag hover dismissal | `interaction/hoverDismiss.ts` |

Sizes:
- Code lines (excl. blanks/comments): `hover.ts` ~570, `hoverLabels.ts` ~680, `HoverLayer.tsx` ~160; `scene.ts` +~270 (the `hoverModel` builder and its defaults, with docs).
- Bundled (esbuild 0.21, minified, React external): `pltly/svg` **93.6 KB min / 35.9 KB gz** (was 64.3 / 25.0; hover adds ~29 / ~11), `pltly/interaction` 5.0 / 2.0 KB.

### Scope flags / decisions

- **`hovermode: 'y'`** (plain, rotated per-trace labels) is rejected by the schema; no consumer uses it. `'y unified'` is supported.
- **Border pixels**: exactly on the plot border, plotly's axis drag handles (drawn over the plot edge when axes aren't `fixedrange`) take the pointer, so plotly doesn't hover there; the SVG backend does. The harness keeps grid edges 0.5px inside. Consumers mostly set `fixedrange`, where this doesn't arise.
- **No 50ms hover throttle** (plotly's `HOVERMINTIME`): the SVG backend recomputes per move (µs even at 100k points). Expected to improve.
- **`onHover` on touch**: a synthetic tap emits none on either backend (plotly's click path). Real devices also send compat mouse events, which emit on both.
- **Event `fullData`** is a minimal `{ index, name, type }` (enough for `%{fullData.name}`); plotly's full trace isn't reproduced. `xaxis`/`yaxis`/`bbox` aren't provided.
- **Not modeled**: per-point arrays for `hoverinfo` / `hoverlabel.*` (a `hovertemplate` can be one per point, plotly's `arrayOk`: `castOption`, a point past the array's end getting the default text), `hoverlabel.showarrow: false`, `hoveron: 'fills'`, period alignment, error bars, bubble marker sizes (`mrc` per point), `legendgrouptitle` rows, pseudo-HTML in hover text other than `<br>` and `<b>` (schema-rejected in templates/text; names pass through unrendered), multi-subplot hover. Named CSS colors in label color math (contrast/combine) are treated as black; hex/rgb/hsl are exact.
- **`customHover`** works on `<Plot backend="svg">` since 2026-12-19 (it threw when this slice landed). As on the plotly backend, it forces `hovermode: 'x'`, suppresses the native labels, and wires the hook's hover / unhover / click handlers plus outside-touch dismissal. SVG event points carry `xpx` / `ypx`, the point's pixel position relative to the plot (unclamped), which `useCustomHover` uses for `position`: plotly's events carry live axis objects instead. `onClick` (plotly's `plotly_click`) is new on `<SvgPlot>`. [`custom-hover.spec.ts`] compares the hook's state across backends, wired via the prop and by hand via `onHover` / `onUnhover` (crashes' `YtdDeathsPlot`). Review page: `demo/custom-hover.html`.
- `CLAUDE.md`'s project-structure list doesn't mention `hover.ts` / `hoverLabels.ts` / `HoverLayer.tsx` / `interaction/hoverDismiss.ts` yet.

[`hover.ts`]: ../src/svg/hover.ts
[`hoverLabels.ts`]: ../src/svg/hoverLabels.ts
[`HoverLayer.tsx`]: ../src/svg/HoverLayer.tsx
[`svg-hover-parity.spec.ts`]: ../e2e/svg-hover-parity.spec.ts
[`svg-hover-dismiss.spec.ts`]: ../e2e/svg-hover-dismiss.spec.ts
[`custom-hover.spec.ts`]: ../e2e/custom-hover.spec.ts

## Phase 1 progress: category axes, tick angles, automargin, title (slice 4)

*(2026-09-25, branch `svg`.)* What household-vehicles' chart (the first migration; `Explorer.tsx`) needed to render strict under `<Plot backend="svg">`: category axes, rotated tick labels, axis `automargin` combined with the legend's push, and `layout.title`.

### What landed

- **Category axes**:
  - plotly's autotype (`axis_autotype.ts`, `autotypenumbers: 'convert types'`): twice as many distinct dates → date, twice as many distinct text values → category (the old code threw on anything non-numeric, non-date);
  - categories numbered first-seen over the `visible: true` traces in trace order (`setCategoryIndex` via `makeCalcdata` in `doCalcdata`; legend-only traces don't register), `categoryorder: 'trace'` only (other values are schema errors);
  - ticks (`ticks.ts`): one per category until they crowd, then every `ceil(rough)`-th, with `nt = length / bigFont(tickfont.size)` (`prepTicks` / `autoTicks` category branches), never outside the list, labels via `formatCategory`; explicit ranges by name or position;
  - bars: the sieve's `minDiff` is 1 and no forced min-dtick on category position axes (`sieve.ts`, `axes.ts#minDtick`); category axes get no `tozero` or zeroline;
  - hover: `hoverLabelText` / event `x` / `%{x}` give the category name (the `'x unified'` header too), spikes at the category.
- **Tick labels** ([`axisLabels.ts`]): `makeLabelFns` for outside labels on the bottom (x) / left (y), for any `tickangle` (modHalf'd into (−180, 180]):
  - `positionLabels`' `translate · rotate(angle, x, y − size/2) · translate(0, anchorHeight)`, `anchorFn` (start/end by sign, middle at 0/180 for x; middle at ±90 for y), `heightFn` for multi-line labels, and the ±90° `ff`/`xQ` shifts, which key off the `tickangle` *attribute* (so an auto 90° doesn't get them, exactly as in plotly);
  - automatic rotation (`fixLabelOverlaps`, x axes with `tickangle: 'auto'`): the first `autotickangles` entry (default `[0, 30, 90]`) whose cosine fits `spacing / √(spacing² + (1.25·size·lines)²)`, applied only if neighbouring unrotated boxes (+2px) intersect; plotly's float angle is kept (`29.999999999999996`);
  - `ticklabeloverflow: 'hide past div'` (non-category axes): labels whose box leaves the figure are hidden, re-checked after rotation. A hidden label measures 0 wide in the overlap check (plotly measures its `display: none` clone);
  - label boxes are the text box (advance width × font ascent + descent per line) through the label's rotation, axis-aligned. A probe confirmed that's Chrome's `getBoundingClientRect` for rotated SVG text (0.006px).
- **Axis `automargin: true`** (bottom x / left y): `drawOne`'s push. `_depth` is the label union's reach past the plot edge (or the outside tick length), plus `approxTitleDepth` with a title. The x axis also pushes `l`/`r` by the labels' overhang past the plot's ends (a −45° first label hanging left), the y axis `t`/`b`.
  - **Margins now run plotly's pass sequence** (`scene.ts#layoutPasses`, extracting `_doPlot` + `doAutoMargin`): each pass lays out the legend against the current margins (`marginPushers`, repeated once if they moved by >1px), autoranges, draws the axes, and pushes. If the final `doAutoMargin` moves the margins by >1px, everything is redrawn with them, at most `3 × (1 + #pushers)` times. The axes' pushes from the previous pass count in the next `marginPushers`, and an automargin redraw keeps a 90° auto angle instead of re-checking (plotly's guard against redraw loops).
  - The margin solve itself moved from `legend.ts` to [`margins.ts`] (`autoMargin` + `doAutoMargin` over any number of pushes, `xl`/`xr`/`yt`/`yb` edges).
  - The drawn plot area is the last pass's. plotly's `_size` can hold a ≤1px newer value nothing was drawn with, so the scene harness now reads the plot area from the axes' `_offset`/`_length`. No fixture here hits that case (checked on every plotly div of `svg.html`).
- **Axis titles move off overlapping labels** (`Titles.draw`'s `scootTitle`: +2px pad, at most to the figure edge). Before this slice the nudge wasn't modeled. With rotated labels and automargin it matters, since the push only reserves `approxTitleDepth` below the labels.
- **`layout.title`** (`drawMainTitle`): `text` (with `<br>` → `<tspan>`s), `font` (default: layout font at `round(1.4 × size)`), `x`/`y` (default 0.5 / `'auto'`, the middle of the top margin), `xanchor`/`yanchor` incl. `'auto'` (`anchor_utils.ts`), `xref`/`yref`, `pad`, the text's `dy` (0 / 0.35em / 0.7em). A bare-string title works too. `title.automargin: true` throws (needs `_reservedMargin` for container-referenced titles, and hhvs doesn't use it). Other pseudo-HTML in the text throws.
- **Text measurement**: canvas `textRendering: 'geometricPrecision'`. The default (`'auto'`) doesn't kern small Arial text while SVG does, so hover name boxes on hhvs' per-capita view were up to 0.87px too wide; now within ~0.01px of `getBoundingClientRect`.
- **`<Plot backend="svg">` fills the container's height**: hhvs's `style={{ width: '100%', height: 540 }}` sized the wrapper but `<SvgPlot>` fell back to 450px. Like the plotly backend's graph div, it now takes `height: 100%`.
- Schema: `type: 'category'`, `categoryorder: 'trace'`, `tickangle`, `autotickangles`, `automargin: true|false`, `layout.title.*`. `config: { displayModeBar, responsive }` were already no-ops.

### Fixtures

- **hhvs** ([`hhvs-fixtures.ts`]): Explorer's traces and layout for `pct`, `count` and `pcap`, over 30 NJ municipalities (names from "Orange" to "Lower Alloways Creek Township"), deterministic household counts per bucket sorted as Explorer sorts them. Stacked views: five buckets (correction to the brief: `VEHICLE_BUCKETS` is `[0, 1, 2, 3, 4]`, five traces, not six), `'x unified'`, centered horizontal legend at y −0.25. `pcap`: one trace, `'closest'`, `%{x}` in `<extra>`, y title, no legend. All views: `tickangle: -45` + `automargin`, title at 13px, `margin: { t: 40, l: 60, r: 10, b: 110 }`, the light theme's `hoverlabel`.
  - Scene parity renders the layout `<Plot>` hands plotly (`themedLayout(LIGHT_THEME)` under Explorer's) at 900 × 540.
  - Hover and interaction parity render Explorer's exact `<Plot>` props (incl. `config` and `style`) in a 900px container. Interaction parity adds `config.doubleClickDelay: 50` (a no-op on the SVG backend), as every interaction fixture does.
- **Feature fixtures** (scene): category lines (autotype), grouped bars, cross-trace order, numeric-string categories, horizontal stacked bars, crowded categories (thinning) at 0° and auto; explicit angles −45, 90, −90, 30 (multi-line), 270 → −90 (linear), y −45; auto angles 30, 90, none, custom `autotickangles`; labels hidden past the figure edge; automargin x, x + title, x + two-line title, x + auto 90, y + title, + legend below (hhvs shape), + legend right; titles (default, string + font, multi-line, paper-anchored left, top-right container).
- **Hover** fixtures add category `'x unified'` stacked, `'closest'` with `%{x}`, `'x'` lines + spikes, `'y unified'` horizontal, rotated + automargin, and hhvs × 3. **Interaction** adds `hhvs-pct` and `hhvs-count` (mouse + touch).
- Review pages: `demo/svg.html` (the last 33 cases, hhvs at the very end), `demo/svg-hover.html` (`?fixture=hhvs-pct` etc.), `demo/svg-interact.html` (`?fixture=hhvs-pct`).

### Parity

Tolerances:
- **exact**: category order, tick values and labels, label angles and anchors (`text-anchor`), hovered points, label text;
- **1px**: text-measured geometry: tick label boxes (new comparable: each visible label's transformed anchor + angle + rendered box), hover labels, legend;
- **0.5px**: everything else, which here includes the automargin-resolved plot area and the title positions.

Label anchors are compared as the text's transformed anchor point (plotly: the `<text>`'s `transform` matrix applied to its `x`/`y`).

| plotly build | parity specs (tick + scene + hover + interaction + dismiss) | new scene configs, worst: pixel / label box | hhvs views: scene / hover label |
|---|---|---|---|
| **hhvs's own build** (`runsascoded/plotly.js#4b74cad1`, installed `3.3.1-dist.f302eb6`; `~/c/hccs/household-vehicles/www/node_modules/plotly.js/lib/index-basic.js`; probe `3.3.1`, asserted via `PLOTLY_EXPECT_VERSION`) | 341 passed, 1 failed: the touch `shadow-fade` flake (a test artifact, fixed below) | 0.014px / 0.047px | 0.000px (legend 0.025px, label boxes 0.029px) / ≤0.164px (`pcap`), 0.000px (`pct`, `count`) |
| path's fork build (`#cf90c76`, probe `3.3.1`) | **342/342** | 0.014px / 0.047px | same as above |
| stock 2.35.3 (probe `2.35.3`) | full e2e: 362 passed, 6 failed; the re-run of those 6 passes (19/19 incl. the new stock-only entries) | 0.014px / 0.047px | 0.000px / ≤0.164px; 5 accepted legend hit-rect diffs each on `pct`/`count` |

Worst cases across builds:
- Plot area, axes, bars, legend geometry of every automargin config: **0.000px**. The automargin-resolved plot area matched exactly on every fixture, because the margins round to whole pixels and the pushes agree to hundredths of a pixel.
- Label boxes (rotated text boxes from canvas measurement): ≤ **0.047px** (`tickangle 90`).
- Axis titles (now nudged off labels, so text-measured): ≤ **0.014px** on the new configs. The pre-existing `multi-line titles` config moved from 0.000 to **0.221px**: its y title is nudged by label-box overlap, which is now modeled.
- Hover labels: ≤ **0.188px** on the new fixtures (`category-closest-template`), 0.164px on `hhvs-pcap` (was 0.869px before the `geometricPrecision` fix); the pre-existing worst, 0.262px (`hoverlabel-styled`, Georgia), is unchanged.

Stock-only expected diffs, added (the fork wins, as before):
- the horizontal-legend hit-rect width on `automargin + legend below`, `hhvs pct`, `hhvs count`;
- the unified-box background on `category-hbars-y-unified`;
- background + stacked row order on `category-x-unified-stack` and `category-rotated-automargin`.

hhvs's views need none on stock: `pct`/`count` set `hoverlabel.bgcolor` and show their legend.

Also on stock: 2.35.3 hides overflowing labels with `opacity: 0` rather than the fork's `display: none` (the harness accepts both). Unlike the fork, it doesn't treat them as zero-width, which no config here distinguishes.

**Touch flake, root-caused and fixed (test artifact)**: touch interaction parity occasionally failed at the first tap (an extra `null, <item>` in the SVG log, pin lost). It only hit the 2-entry-legend fixtures (`shadow-fade`/`-recolor`/`-multi`: 7 of 45 under `--repeat-each=15`). Each test runs the plotly backend, then the svg backend, on the same page, and the tap pacing (`RETAP_GAP_MS`) was per run. With 2 entries the plotly run's last real tap is item `2 % 2 = 0`, the svg run's first tap is item 0 at the *identical* position (legend parity), and the two sometimes fell inside Chrome's double-tap window. The native `dblclick` then reset the svg pin (by design: a double-tap resets). Fix: pace taps per page across runs (`lastTapByPage`); 90/90 after. Not a product bug.

Other results:
- vitest 279 passed (24 new: 4 category ticks, 12 `axisLabels`, 3 `margins`, 5 scene; plus 3 new schema rejections folded into an existing test).
- `pnpm build` clean; `tsc -p demo` shows only the known `main.tsx` declaration error.
- The plotly backend wasn't touched, so `fade-linked-atomic` wasn't re-run under `--repeat-each=30`; it's green in the full stock run.

### Negative controls

Each was applied, the listed specs run against hhvs's build, then reverted (`git checkout`):

| Perturbation | Result |
|---|---|
| Category order reversed (indices and names) | 25/26 category / angle / automargin / hhvs configs fail; the one pass is `tickangle 270 → -90 (linear)`, a linear axis (expected) |
| Rotation about the anchor `(x, y)` instead of `(x, y − size/2)` | 16/17 angle / automargin / hhvs configs fail; `automargin y` (unrotated y labels) passes (expected) |
| Automargin measures labels unrotated | 9/10 automargin + hhvs configs fail; `automargin y` passes (expected: unrotated labels) |
| Main title 2px lower | 8/9 fail: the 5 title configs and the 3 hhvs views; an untitled control config passes |
| Category thinning off by one (`ceil(rough) + 1` when crowded) | 3/14 fail: both crowded configs and `auto angle 90` (40 categories). The other 11 (hhvs included: 30 categories at 830px aren't crowded) pass, as expected |
| Hover `c2d` returns the category index, not the name | 8/8 category + hhvs hover fixtures fail (`points[k].x`) |
| Auto-angle threshold halved (`|cos| < maxCos / 2`) | 4/7 fail (the 30° and custom-angle configs, automargin x); the crowded ones still land on 90° and pass (expected) |

The runs used `--trace off`. With tracing on, a failing scene-parity case spent ~30s saving a trace of the shared 89-plot page, which was the "hangs to the 30s timeout" quirk noted in slice 2; the first control above took 23 minutes that way.

### What was extracted

| Source (fork `src/`) | Functions | → ours |
|---|---|---|
| `plots/cartesian/axis_autotype.ts`, `type_defaults.ts` | `autoType` (`moreDates`, `category`, `linearOK`, sampling), `getFirstNonEmptyTrace`; `lib#cleanNumber` | `scene.ts#autoType` |
| `plots/cartesian/set_convert.ts`, `plots.ts#doCalcdata` | `setCategoryIndex` / `makeCalcdata` registration, `getRangePosition` | `scene.ts#registerCategories`, `resolveRange` |
| `plots/cartesian/axes.ts` | `prepTicks` / `autoTicks` / `autoTickRound` category branches, `tickFirst` / `calcTicks` clamping, `formatCategory` | `ticks.ts` |
| `traces/bar/sieve.ts`, `axes.ts#minDtick` | category `minDiff`, no min-dtick | `bars.ts` |
| `plots/cartesian/axes.ts` | `makeLabelFns` (x bottom / y left), `drawLabels`' `positionLabels`, `fixLabelOverlaps`, `_adjustTickLabelsOverflow`, the automargin-redraw 90° guard, `calcLabelLevelBbox`, `drawOne`'s automargin push, `approxTitleDepth`, `getPxPosition` | `axisLabels.ts`, `scene.ts#axisScene` |
| `components/titles/index.ts` | `scootTitle` | `axisLabels.ts#titleScoot` |
| `plots/plots.ts`, `plot_api/plot_api.ts#_doPlot` | `autoMargin` (multi-push), `doAutoMargin`, `didMarginChange`; the marginPushers → drawAxes → final `doAutoMargin` → redraw loop, `maxNumberOfRedraws` | `margins.ts`, `scene.ts#layoutPasses` |
| `plot_api/subroutines.ts`, `plots.ts#supplyLayoutGlobalDefaults`, `lib/anchor_utils.ts` | `drawMainTitle`, `getMainTitleX/Y/Dy/TextAnchor`, title defaults | `scene.ts#mainTitle` |
| `lib/coerce.ts`, `lib/index.ts` | `angle` coercion (`modHalf`), `bBoxIntersect` | `scene.ts`, `axisLabels.ts` |

Sizes:
- Code lines (excl. blanks/comments): `axisLabels.ts` ~230, `margins.ts` ~85 (mostly moved from `legend.ts`), `scene.ts` +~250 (autotype, categories, the pass loop, `mainTitle`), `ticks.ts` +~25.
- `pltly/svg` bundled (esbuild 0.21, minified, React external): **102.9 KB min / 39.5 KB gz** (was 93.6 / 35.9).

### hhvs readiness

**All three of household-vehicles' views render strict under `<Plot backend="svg">`, with no `UnsupportedFeatureError`.** That's Explorer's exact props: `config: { displayModeBar: false, responsive: true }`, `style: { width: '100%', height: 540 }`, the theme `hoverlabel`, `hovermode` `'x unified'` / `'closest'` by view, `showlegend` by view. They're at structured parity with hhvs's own plotly build in the scene, hover and interaction harnesses.

What a hhvs migration would still hit or should check:
- **Bump its `pltly` pin**: hhvs pins a pltly tarball (`9238442…`) that predates the SVG backend.
- **plotly stays in the bundle** while `App.tsx`'s `<PlotlyProvider loader={() => import('plotly.js/lib/index-basic.js')}>` remains. Drop it once the chart flips: the SVG backend doesn't need a loader.
- **Dark mode**: not exercised here. Same code paths, with `DARK_THEME`'s `rgba` `annBg`.
- **Other data subsets are unverified**: fewer or crowded bars, e.g. `level: 'state'` (~52 names), or narrow/mobile widths where the −45° labels plus automargin can hit plotly's `minreducedheight` / `maxSpace` clamps. The algorithms are the same ones exercised here, but no fixture covers those subsets.
- **Pixel-level review is still manual**: scrns before/after, per the acceptance posture.

### Scope flags

- Outside labels on the default sides only: `side: 'top'/'right'`, `ticklabelposition`, `ticklabelshift`/`standoff`, `ticklabeloverflow`, `ticklabelstep`, `tickson: 'boundaries'`, `title.standoff`, `automargin` strings (`'left+right'` etc.) and `mirror` are all unsupported (schema errors).
- `categoryorder` other than `'trace'`, `categoryarray`, multicategory: unsupported. Explicit `type: 'category'` over numbers keeps plotly's semantics (categories are the strings).
- `title.automargin`, `title.subtitle`, and pseudo-HTML in titles beyond `<br>` and `<b>`: unsupported.
- Stock 2.35.3 hides overflowing labels with `opacity: 0`, and they then still count toward overlap and automargin (not modeled; the fork's `display: none` is).
- The keep-90° rule is exercised (`automargin x + auto angle 90`), but no fixture distinguishes it from re-checking.

## Dates as `Date`s and epoch ms

plotly reads a `Date` or an epoch-ms number on a date axis as its **local** wall-clock time (`set_convert.ts#dt2ms`), so `new Date(2024, 0, 1)` is Jan 1 in every timezone. `<SvgPlot>` read numbers as UTC, which moved points off their ticks by the timezone offset, and rejected `Date`s. `dateInputToMs` ([`ticks.ts`]) now handles both, in data, `range`, `tick0`, `tickvals` and templates. path passes `Date`s as `x`. Unlike plotly, `%{x|%b}` also formats epoch-ms numbers (plotly's template code can't parse them).

## crashes features, part 1: bar labels, `<b>`, `zorder`

From [crashes-gaps.md](./done/crashes-gaps.md): the attributes blocking the most crashes charts.

- **Bar labels** ([`barText.ts`], a port of `traces/bar/plot.ts#appendBarText` and the functions it calls): `text`, `texttemplate`, `textposition`, `textfont` (`size` / `color` per bar too), `textangle`, `constraintext`, `insidetextanchor`, `cliponaxis`. Each label is painted right after its bar, as in plotly, so later bars can cover it. Outside labels don't affect autorange (plotly's don't either), so they can be cut off at the plot's edge unless `cliponaxis: false`.
- **`cliponaxis: false` on one bar trace** also hides, on every bar trace, the labels of bars whose position or end is outside the axes' ranges (plotly's `_hasClipOnAxisFalse`).
- **`<b>`** works in all text ([`text.ts`]): bars, hover, tick labels, titles, legend. A `<b>` can span a `<br>`. Bold runs are measured with the bold font.
- **`zorder`**: paints by ascending `zorder`, and within one, bars before scatters (`marksInOrder`). Hover searches in the same order.
- **Parity**: 17 scene fixtures in path's and crashes' shapes, 5 hover fixtures. On the fork, every coordinate in the scene fixtures is within 0.05px of plotly's, except one fixture (date axis, per-bar font sizes) at 0.39px. Scene parity also compares paint order now.
- **Stock 2.35.3 differs**: template numbers print a hyphen for minus there (d3-format 1.4), and U+2212 in the fork (d3-format 3) and here.
- **Not covered**: `marker.cornerradius`, `insidetextfont` / `outsidetextfont`, per-bar `textposition` / `texttemplate`, other pseudo-HTML (`<i>`, `<a>`, `<sup>`, …), HTML entities.

## crashes features, part 2: `layout.shapes`

[`shapes.ts`], from plotly's `components/shapes/`: `type` `'line'` / `'rect'`, positioned on the axes or in `'paper'` fractions per coordinate, with `layer`, `opacity`, `fillcolor`, `line`, `visible`.

- **Layers**: `'below'` is under the gridlines (paper-referenced shapes first, then the ones on both axes), `'above'` over the traces and axes.
- **Clipping**: to the axes a shape refers to, so one on `x` + `paper` can run above and below the plot area but not past its sides.
- **Autorange**: both coordinates count, padded by half the line width; paper coordinates don't.
- **Category axes**: numbers are positions (`1.5` is between the second and third), names are their category's.
- **Default line color** is black: plotly declares none, so it isn't the `#444` of axis lines. It follows `--pltly-line` when set.
- **Differs from plotly**: a shape missing a coordinate (or naming an unknown category) isn't drawn; plotly puts it at 1/4 and 3/4 of the axis.
- **Parity**: 6 scene fixtures in crashes', path's and hbt's shapes; path data, clip rects, paints, layers and the stretched ranges match on both builds.
- **Not covered**: `circle`, `layer: 'between'`, `label`, `'x domain'` refs, `xshift`s, legend entries, editing. (Paths and pixel sizing came later, for hbt.)

## crashes features, part 3: `layout.annotations` and their events

[`annotations.ts`] (layout, from plotly's `components/annotations/`) and [`AnnotationLayer.tsx`] (rendering, events):

- **Text boxes** on the axes or in `'paper'` fractions per coordinate: `xanchor` / `yanchor` (`'auto'` by thirds of the paper), `xshift` / `yshift`, `align`, `font`, `bgcolor`, `border*`, `opacity`, `<br>` and `<b>`. Painted over everything but hover labels. One outside its axis's range isn't drawn.
- **Lines to points**: `showarrow` with `arrowhead: 0`, with `ax` / `ay` in pixels or on the axis, `standoff`, `arrowcolor`, `arrowwidth`. That's what hbt and pltly's `useRepelLabels` use. `showarrow` defaults to `true` as in plotly, so an annotation that sets neither `showarrow: false` nor `arrowhead: 0` throws, naming `arrowhead`. The exception is a fully transparent `arrowcolor`: plotly draws the arrow at its color's opacity, so no head shows and any `arrowhead` passes. hbt's UnifiedChart boxes are like this, with zero-length arrows in `rgba(0,0,0,0)` and the default head. That arrow isn't drawn (plotly hides a line shorter than its head with dashes), but it still pads the autoranges, as plotly's does. The scene-parity config "annotations: boxes on a hidden arrow (hbt Unified)" matches stock and the fork.
- **Autorange** makes room for the text on the axes it refers to.
- **An `undefined` attribute is unset**, as in plotly's `coerce`: hbt's UnifiedChart passes `font: { size: narrow ? 10 : undefined }`, which drew its boxes `NaN` tall until annotations (and their `font` and `hoverlabel.font`) took defaults through [`core/defined.ts`]. `mergePlotLayouts` does the same on both backends, so a user layout's `undefined` keeps the theme's value, as plotly's templates fill in unset attributes. The scene-parity config "annotations: an `undefined` font size is unset (hbt Unified)" matches stock and the fork.
- **Events**: `onClickAnnotation`, `onHoverAnnotation`, `onUnhoverAnnotation` on `<SvgPlot>` and `<Plot>`, for annotations with `captureevents` (default: with `hovertext`). The others let the plot hover through. `fullAnnotation` is the annotation plus plotly's defaults. Clicking an annotation doesn't dismiss a pinned trace.
- **`hovertext`** shows plotly's label beside the box, styled by `layout.hoverlabel`.
- **Parity**: 8 scene fixtures (boxes, text, lines, stretched ranges) on both builds. [`annotation-events.spec.ts`] runs the same gestures on both backends and compares the `hovertext` labels.
- **Plotly backend bug found on the way**: `useAnnotationEvents` listened to `touchstart` and `mousedown`, so one tap clicked twice, and a scroll starting on an annotation clicked too. It uses pointer events now.
- **Not covered**: arrowheads, fixed `width` / `height`, `clicktoshow`, per-annotation `hoverlabel`, `'x domain'` refs, editing. Also, text reaching past the paper's edge stays visible here; plotly cuts it off.

## crashes features, part 4: a second y axis

`layout.yaxis2` with `overlaying: 'y'`, for crashes' FatalitiesPerYear and Homicides.

- **Two scales, one plot area**: `y2` takes every attribute `yaxis` does, and either axis can go on either `side`. A trace picks one with `yaxis: 'y2'`, a shape or annotation with `yref: 'y2'`. Without `overlaying: 'y'`, `y2` is a stacked panel of its own (see "Stacked panels" below).
- **Drawn when used**: an axis appears when a trace (even a hidden one), shape or annotation is on it. With everything on `y2`, `y` isn't drawn at all. `Scene.yaxis2` is `null` when unused.
- **Per axis**: autorange, axis type, categories, tick formats and bar groups / stacks. Bars on `y` and bars on `y2` therefore overlap at full width, as in plotly. Within a `zorder`, `y2`'s traces are painted over `y`'s.
- **Hover**: each trace is measured on its own axis, and its spike goes to that axis's side.
- **`title.standoff`** on every axis, **`domain`** on `xaxis` and `yaxis` (`yaxis2` has `yaxis`'s).
- **`fadeInactiveAxis`** works on `<Plot backend="svg">`: with an active trace, the other axis's labels, title and gridlines dim to 0.2.
- **Parity**: 16 scene, 8 hover and 3 interaction fixtures, none with accepted differences on the fork. On stock, two scene fixtures differ, because stock reserves `automargin` room for tick labels it has hidden past the figure's edge.
- **Two plotly-backend bugs found on the way**, both fixed:
  - The fade pins axis ranges while it restyles, but only `xaxis` and `yaxis`. An `activeStyle` that changes the autorange (e.g. a larger `marker.size` on a `y2` trace) rescaled the right axis on hover.
  - With `soloMode: 'hide'`, soloing a `y2` trace left `yaxis` empty, and pltly's forced autorange gave it plotly's default `[-1, 4]`. An axis that solo empties now keeps its range, on both backends (`soloEmptiedYAxes`).
- **Not covered**: `visible: false` on an axis, `anchor: 'free'` / `position`, `matches`, `tickmode: 'sync'`, more than two y axes. `themedLayout` doesn't color `yaxis2` on either backend, so in the dark theme its gridlines are plotly's light default unless the layout sets `gridcolor` or `showgrid: false`.

## crashes features, part 5: hatching, steps, marker opacity, `barnorm`

- **`bar.marker.pattern`** ([`pattern.ts`], from plotly's `drawing#pattern` and `coercePattern`; drawn by [`PatternFill.tsx`]): all seven shapes, `size`, `solidity`, `fillmode`, `fgcolor`, `bgcolor`, `fgopacity`, each per bar too (except `fillmode` and `fgopacity`). Legend and unified-hover swatches are hatched as well. Bars with the same pattern share one `<pattern>` element.
- **plotly rule worth knowing**: when `marker.color` is an array, it wins over `fgcolor` / `bgcolor`.
- **`scatter.line.shape`**: `'hv'`, `'vh'`, `'hvh'`, `'vhv'` (not `'spline'`). Hover still goes to the points.
- **`scatter.marker.opacity`**: one value per trace. In the legend it's at least 0.2, as in plotly.
- **`layout.barnorm`**: `'percent'` / `'fraction'`, for every `barmode` but `'overlay'`. Hover shows the shares. As in plotly, `%{y}` in a bar's `texttemplate` is still the raw value.
- **Parity**: 11 scene and 5 hover fixtures, none with accepted differences on the fork.
- **Not covered**: `marker.opacity` arrays and per-bar opacity (since added, in [App gaps, part 1](#app-gaps-part-1-bar-base-and-offset-groups-per-bar-opacity-hidden-axes)), `marker.cornerradius`, `pattern.path`, `line.smoothing`, `line.simplify` (points are never dropped).

## crashes features, part 6: tall legends

- **`legend.maxheight`**: px, or up to 1 a share of the plot's height (the figure's, for a horizontal legend or one above / below the plot). A value over the figure's height, like crashes' `2000`, shows every entry, running past the figure's bottom. The `<svg>` has `overflow: visible`, so no CSS is needed for that.
- **Scrolling** ([`LegendLayer.tsx`]): an entry list taller than that is cut off and gets plotly's scrollbar. It scrolls by wheel, swipe, or dragging the bar. A swipe doesn't click, so it neither pins nor dismisses.
- **Differs from plotly**: entries follow the wheel and finger 1:1 (plotly scales the distance by the scrollbar's travel, so long legends move slowly). At either end, a new wheel or swipe scrolls the page.
- **Parity**: 4 scene fixtures at rest. [`legend-scroll.spec.ts`] checks on both backends that the last entries can be reached by wheel and by dragging the bar, and on SVG the swipes and the hand-over to the page.
- **Fork bug found on the way**: in the plotly fork (3.3.1), clicking an entry of a scrolling legend does nothing: no `plotly_legendclick`, so no pin on `<Plot>`'s plotly backend. `legend/draw.ts`'s `scrollBoxTouchDrag` is meant for touch, but d3-drag 3 also takes over mouse gestures and swallows their `mouseup`. Stock 2.35.3 is fine. The fix belongs in the fork: `.filter(event => event.type === 'touchstart')` on that drag.
- **Not covered**: keeping the scroll position when the entries change by more than fits, and scrolling on keyboard focus.

## crashes features, part 7: a hover box that stays put

`unifiedHoverY` on `<Plot>` and `<SvgPlot>`: with `hovermode: 'x unified'`, the box's top stays that many px from the figure's top, instead of bobbing with the hovered points. Its horizontal position is unchanged. plotly has no such option.

- On the plotly backend, [`useUnifiedHoverY.ts`] overrides the box's `transform` with a CSS one whenever plotly moves it. A `MutationObserver` runs before paint, so the box never shows elsewhere: an e2e test samples every frame on both backends.
- It's taken literally: a box too tall for the space below runs past the figure's bottom.

## crashes features, part 8: crowded labels and tall legends on phones

From the user's review of crashes' charts on a phone ([`crowded-labels-and-legends.md`]). Each is opt-in through a layout key plotly doesn't have (and ignores, so the plotly backend draws as before); the SVG schema takes them.

- **`layout.annotationoverlap: 'hide'`**, with a `priority` per annotation (default 0): from the highest priority down (ties: the earlier annotation), each annotation that overlaps one already kept is dropped. Text counts, or the whole box when it has a background or border; lines to points don't. It runs on every layout, so as the plot narrows, fewer labels stay.
  - **`layout.bartextpriority`** (2026-12-27, from crashes, whose stack totals covered the next bar's top label on a Pixel 7): bar labels take part too, all at this priority, each weighed by its box as drawn (`barTextBox`: scaled, turned, and with `bartextpad: 'scaled'` its glyphs' height). An annotation that overlaps a label of higher priority gives way, and the reverse; labels give way to each other too (the later trace's stays, as it's drawn over the earlier's; in a trace, the earlier point's), and ties go to annotations. `-1` under totals ranked by `interestPriority` (0 and up) keeps the totals and drops the labels they cover; unset, labels take no part. Tests: `bartextpriority` in `scene.test.ts`, e2e `svg-bartext-priority.spec.ts` (`crowded-bars-labels`: no label a total covers, measured in the browser), the gallery's `bars-crowded-totals` / `bars-crowded-labels`.
  - **`layout.bartextlayer: 'above'`** (2026-12-27, [`bar-text-above-shapes.md`]): bar labels draw in their own layer, over `layer: 'above'` shapes and images (and every bar), under the legend, colorbars and annotations, each trace's with its bars' opacity and clip. Default `'traces'`, plotly's: each label right after its bar. For value labels over a reference line, which `layer: 'below'` would hide under the bars. `barLabels` sets it. Tests: `SvgPlot.test.tsx`, e2e `svg-bar-coverage.spec.ts`.
  - **`layout.bartextminsize`** (px, 2026-12-27, [`bar-label-coverage.md`]): with `bartextpriority`, a label that overlaps one kept shrinks first, in 0.5px steps down to this size, keeping its anchor (`rescaled`, as `uniformtext` does), and gives way only if it still overlaps. For `barLabels`' `all` on dense charts (26 years × 12 months). Tests: `bartextminsize` in `scene.test.ts`, e2e `svg-bar-coverage.spec.ts`, the gallery's `bars-coverage-all-26`.
- **`interestPriority(ys)`** / **`interestOrder(ys)`** (`pltly/core`, [`interest.ts`]): which points most deserve a label. The last point, the max, the min (the latest, on ties), the first; then the other peaks and troughs, most prominent first (scipy's `peak_prominences`); then the rest from the last back. Missing values are left out (priority -1). crashes passes its totals' priorities to their annotations.
- **`layout.bartextpad: 'scaled'`**: inside bar labels are padded by at most a tenth of the bar's thickness (not plotly's 3px), and fitted by how far their glyphs reach (canvas `actualBoundingBox*`; `glyf` bounds in `fontMeasureText`), not their line, and centered on them. In an 11px bar a turned label's digits fill about 80% of its width, where plotly's leave about 5px of line. With `uniformtext: { mode: 'hide', minsize: 7 }` the labels share a size and the short segments drop theirs. Bars 30px or more across keep plotly's padding. A CFF (`OTTO`) font file has no `glyf`, so `fontMeasureText` falls back to the line there.
- **`layout.barautoangle: -90`**: an inside label `textangle: 'auto'` turns reads bottom to top, like a y axis title, rather than plotly's top to bottom (`90`, the default). Labels that fit across, and explicit `textangle`s, are as they were (crashes' review, [`crashes-plot-polish.md`] §3).
- **`yaxis2.tickmode: 'sync'`** (plotly's, ≥ 2.13): an overlaying y2 puts its ticks where y's are, labeled with its values there (plotly's path: y's tick → its pixel, to 0.01px → y2's value), and draws no grid of its own. `dtick` / `tick0` are ignored, and `'sync'` on an axis that overlays none is `'auto'`, as in plotly. A scene-parity case (crashes' population line) matches plotly exactly.
- **`yaxis2.syncround: true`** (pltly), with `tickmode: 'sync'`: an autoranged linear y2 stretches its range until the values at y's ticks are round: multiples of the smallest step of 1, 2, 2.5 or 5 × 10ⁿ its data fits in (`syncRoundRange` in [`ticks.ts`]). Its data and markers have to fit, not autorange's 5% padding, which could double the step for a few px. When both axes show a zero and it's one of y's ticks, the zeros line up; otherwise the data sits as near the middle as the steps allow. Labels are formatted for the step, and the values snap to it. A fixed range (or `scaleanchor`) keeps plain sync. The older `alignDualAxes` / `useAlignedDualAxes` (`pltly/plotly`, `pltly/react`) aligns two axes from the app instead, on either backend, choosing both axes' `range` and `dtick` (so `y`'s ticks can move too); `syncround` keeps `y`'s, needs nothing from the app, and refits on every layout (height, automargin). crashes' review, [`crashes-plot-polish.md`] §4. Tests: `syncRoundRange` cases in `ticks.test.ts`, the scene's labels, positions and ranges in `scene.test.ts`, the gallery's three y2 charts (own ticks, sync, syncround), and `svg-interact.html`'s `dual-axis-sync` (both backends) and `dual-axis-syncround`.
- **`scatter.line.segments`** (pltly): `[{ x, color?, dash?, width? }]`, each restyling the line from its `x` on (in data order), unset attributes the line's own. The line is cut at a point on it at each `x`, so seams are continuous, and drawn as one run per style (`ScatterMark.line.runs`). Markers that take the line's color, hover labels and unified-hover swatches take the segment's color; the legend shows the line's own style. One trace still, for hover, the legend and pins, where plotly needs a trace per style and hovers a row for each at the seam. Not with `stackgroup`, nor on `scattergl`. crashes' review, [`crashes-plot-polish.md`] §5. Tests: `scene.test.ts`, e2e `svg-line-segments.spec.ts`, the gallery's `lines-segments`, and `svg-interact.html`'s `line-segments`.
- **`legend.overflow: 'shrink'`**: a vertical legend taller than `maxheight` first loses the space between its rows (plotly's 16px floor and 3px), then its font, down to 9px (`LEGEND_SHRINK_MIN_FONT`, or the legend's own size if smaller), and scrolls only past that. Horizontal legends already pack by width.
- **`legend.scrollstart: 'end'`**: a scrolling legend starts at its last entries (the latest year), and stays there as it changes until scrolled by hand.
- **Tests**: unit tests for each (`interest.test.ts`, `annotationoverlap` in `scene.test.ts`, `barText.test.ts`, `legend.test.ts`, glyph bounds against fontTools in `fontMeasure.test.ts`); e2e for the legend's start and shrinking (`legend-scroll.spec.ts`). `svg-interact.html` has `crowded-bars` (Car Crash Deaths at 360px: totals that give way, filled inside labels), `crowded-bars-labels` (and the labels they cover, `bartextpriority`) and the two legend fixtures, beside plotly drawing the same props without them.
- **Not covered**: the same hiding for bar labels with `textposition: 'outside'` (crashes' HomicidesComparisonPlot; its labels can be annotations meanwhile), and hiding annotations that overlap bar labels or other text.

## crashes features, part 9: a total on the hover box's title line

From crashes ([`unified-hover-title-from-points.md`]): Car Crash Deaths' unified box listed the year's total as a row, from an invisible "Total" scatter. The user wanted it on the title line (`'17 · 26 total`).

- **`hoverplacement: 'title'`** on a trace (pltly's; default `'row'`): in a unified box the trace gets no row, and its hover text (the evaluated `hovertemplate`, without `<extra>`) follows the title, after the x label or `unifiedhovertitle`'s text and a `' · '`. Several such traces join in trace order. The box still sits by all the hovered points, as it did with the row. Outside unified boxes the trace's label is like any other's.
- **Why a trace attribute, not a title function** (the spec's other option): the figure stays plain data (`figureOf`, `toImage`, `pltly/svg/static`), the template formats the number as rows do (`%{y:,.0f}`, per-capita `.2f`), and plotly ignores the attribute, so the plotly backend shows the total in a row as before instead of losing it.
- **Tests**: `hover.test.ts`: the title line with and without `unifiedhovertitle`, the row without the attribute, and `'x'` mode's labels.

## Group means: a line at each group of bars' mean

From crashes' Fatalities by Month and path's month-by-year charts ([`group-mean-lines.md`]): crashes drew each month's mean over the years as shapes, redoing bar geometry by hand (`1 - bargap` of the slot), and path wanted the same.

- **`layout.groupmeans`** (pltly's): at each position, a flat line from its group's first bar's start to its last's end (`p0` / `p1` from `barCrossTraceCalc`, so wherever `bargap`, `bargroupgap`, `width`, `offset` and `offsetgroup` put them), at the mean of the drawn bars' values there. A `legendonly` trace and a missing value are left out of the mean (a missing value's slot is still spanned); a bar trace with `groupmean: false` is left out of the mean but still spanned. Drawn over the shapes above (`scene.groupMeans.lines`, `.pltly-groupmeans`), under bar labels with `bartextlayer: 'above'`; no hover rows, no legend items, no effect on autorange. Default colors: the font's over the paper's at 0.8, 3px over 6px (bolder since path found 2px trailing-mean segments hard to see over dark bars in light mode), so they follow the theme (`--pltly-text`, `--pltly-paper-bg`). Horizontal bars get vertical lines. Not with `barmode` `'stack'` / `'relative'`.
- **`groupmeans.window: n`**: a trailing n-trace mean instead (crashes' "Avg: 3 / 5 / 10"): for each drawn bar, the mean of its value and those of the `n - 1` bar traces before it at its position, as a point at its bar's center, joined to the next drawn trace's point there. The windows run over the bar traces in data order that count (not `visible: false`, not `groupmean: false`), `legendonly` ones too, so the years before the first one drawn can be supplied as `legendonly` traces with `showlegend: false`. A missing value, or too few traces before, leaves no point, which breaks the line. A bar trace's `%{groupmean}` is then its own trailing mean (each row's, in a unified box), and the title's stays the position's flat mean.
- **Hovering or pinning a legend item leaves the lines alone**: `<SvgPlot>` passes the unstyled layout's lines (`LayoutSceneOpts.groupMeans`) to the styled one, and with `soloMode: 'hide'`, every trace's, so an `activeStyle` that narrows the active year's bars, or hiding the others, doesn't move them.
- **Hover**: `groupmeans.hovertemplate` (e.g. `'avg %{groupmean:.1f}'`) joins a unified box's title after the x label and a `' · '`, where the position has a mean. `%{groupmean}` is the mean in `xaxis.unifiedhovertitle.text` too, and in a bar trace's `hovertemplate` its point's; hover events' points carry it as `groupmean`.
- **Pure helpers** ([`groupMeans.ts`]): `groupMeans(data, { xaxis, yaxis, orientation })` → `{ pos, mean, n }[]` over a figure's data, for a table or a subtitle; `trailingGroupMeans(data, window, opts)` → per counted trace `{ trace, means }` (`null` where there's none); `groupMeanCalc` (the lines over laid-out bars), and under them `positionMeans` and `trailingMeans`, which live in `pltly/core` (`core/means.ts`, re-exported here) so a Worker's card computes the same numbers.
- **A mean picker** ([`mean-picker.md`], from path): `pltly/core`'s `MeanMode` (`'all'`, `'off'` or a window, `'5'`), `MEAN_MODES` (`'all'`, `'10'`, `'5'`, `'3'`, `'off'`, crashes' order), `meanParam` (`a` / `0` / `5`), `resolveMeanMode`, `meanLabel` (`'avg'`, `'5-yr avg'`), and the values-level `seriesMeans` (per series, per point, as `groupmeans` draws them) and `meanLine` (the lines mode's line); `pltly/react`'s `meanToggleOptions` ("All yrs" / "5 yr" / "Off", with tips); and `pltly/plotly`'s `withMeans(traces, { mode, plot, prior })`, a figure for a mode. Grouped bars: `'all'` sets `groupmeans` with the mean on the hover title; a window sets `groupmeans.window` and adds the `n - 1` years before as `legendonly` / `showlegend: false` traces; `'off'`, `groupmeans.visible: false`. Lines: a dotted line through each month's mean, or the latest `n` years' there (reaching past a year still in progress), with its own hover row, in `theme.font` unless given. With a window, each year's rows get their trailing means as per-point `hovertemplate`s (`' (5-yr avg 47.4)'` before any `<extra>`, none where there's no mean), so they show on plotly too, where no `%{groupmean}` substitution exists; this replaces crashes' `customdata` workaround without a new template feature.
- **Plotly backend**: plotly ignores both keys, so it draws no lines.
- **Tests**: `groupMeans.test.ts` (the means; the lines with `bargap` / `bargroupgap`, `legendonly`, `groupmean: false`, missing values, horizontal bars, colors; hover's title, rows and events; trailing windows, one broken by a gap, over a `legendonly` year), `SvgPlot.test.tsx` (paint order; pinned with `activeStyle`, and `soloMode: 'hide'`), e2e `svg-group-means.spec.ts` (`by-month-means`: hover and pin leave the lines alone, hiding a year moves them, the title's mean; `by-month-trailing`: the segments, pinned, and each row's mean); for the picker, `core/means.test.ts`, `plotly/means.test.ts`, `withMeans`' figures through the scene and hover (`groupMeans.test.ts`), `plot-toggles.test.tsx`, both backends' types and schema (`backend-types.test.ts`), e2e `means.spec.ts` (`demo/means.html`: each backend's rows with a window, from a later year, in lines mode; the picker and `?ma`), and the gallery's `means-window-bars` / `means-window-lines`; crashes' by-month fixtures and gallery charts use it.

## Stack totals: each stack's total past its end

From crashes' town pages ([`stack-totals.md`]): its two stacked charts drew totals as annotations it summed itself, so a year with one death read "1" inside its bar and "1" above.

- **`layout.stacktotals`** (pltly's, [`stackTotals.ts`]): with `barmode` `'stack'` / `'relative'`, each stack's total (its drawn segments' values as given, before `barnorm`; `legendonly` traces left out) `pad` px past its far end, where positive. The value axis's autorange leaves room for it. `texttemplate` over `%{total}` (default: the value axis's hover format), per-stack `text` and `font.color`. Painted after the bar labels, unclipped (`.pltly-stacktotals`). Per-stack arrays follow the order positions first appear over the group's bar traces, `legendonly` ones too.
- **`soletext: 'hide'`** (default): a stack with one nonzero drawn segment drops that bar's label while its total shows; by segments, not by text.
- **Overlap**: under `annotationoverlap: 'hide'`, totals take part at `priority` (`'interest'` by default, or per stack). A lone segment's label is weighed right after its total (`Overlapping.unless`), so it comes back only where the total gives way.
- **Legend**: totals follow what's drawn, so `soloMode: 'hide'` sums the pinned trace alone, and its labels go (each its stack's only segment).
- **Tests**: `stackTotals.test.ts`, e2e `svg-stack-totals.spec.ts` (`stack-totals`), the gallery's `bars-stack-totals`.

## `uniformtext`, rotated annotations

What `seriesTraces` ([plot-kit.md](done/plot-kit.md)) emits beyond the above. ctbk's `SmgByHour` uses `uniformtext` too.

- **`layout.uniformtext`** ([`barText.ts`]`#uniformBarTexts`, from `traces/bar/uniform_text.ts`): bar labels all take the size of the one that shrinks most to fit. With `mode: 'hide'`, those that would be smaller than `minsize` are dropped and don't count; with `'show'`, they're drawn at the common size, past their bars. A label keeps its edge by the bar's end (or its center) in place as it shrinks. plotly computes the common size per subplot but applies the last one's to all; here, it's over all bar traces. That only shows with bars on both `y` and `y2`. With `'show'` and no label at `minsize` or more, they're drawn at `minsize` (plotly's common size is then infinite).
  - **`uniformtext.scope`** (pltly, 2026-12-27, [`uniformtext-scope.md`]): which labels share a size. `'plot'` (default, plotly's): all of them. `'trace'`: each trace's, so a stack's series of short labels in tall segments isn't shrunk to another's long ones. `'label'`: each its own fitted size, as with `mode: false`, but `minsize` still hides (or, with `'show'`, sets the size of) the smallest. Labels under `minsize` count toward no size. For crashes' NJ DOT stacks, by severity (3 series) and by county (21). Tests: `uniformtext.scope` in `scene.test.ts`, e2e `svg-uniformtext-scope.spec.ts`, the gallery's `bars-uniform-*`.
- **Annotations' `textangle`**: the box turns about its center. Without a line, anchors and autorange use the turned box's extent; with one, the anchors are the unturned box's, as in plotly. `hovertext` labels sit beside the turned box.
- **Parity**: 12 scene fixtures, 6 of them `seriesTraces` + `legendBelow` figures.

## `linkedTraces`

For path's `BridgeTunnel`, whose average line follows the active legend item. `SvgPlot` takes `linkedTraces(active, data)`, and `<SvgBackend>` passes `<Plot>`'s through.

- As on the plotly backend, the linked traces are drawn after `data`, and recomputed when `data` or the active trace changes. A new function alone doesn't re-run them. `soloMode: 'hide'` doesn't hide them, and the y axis autoranges over them. The fade treats them as any other trace, so a `showlegend: false` line with `hoverinfo: 'skip'` keeps its opacity.
- **Tests**: interaction-parity fixtures `linked-fade` and `linked-hide` (mouse and touch). Another test checks on both backends that the line moves to each hovered trace's mean, read in y units from its height in the plot area. It fails on the SVG backend when the line isn't recomputed on hover.

## `onTraceReorder`

For path's `HourlyPlot` and `StationPage`, whose legends reorder by drag. `<SvgBackend>` uses the plotly backend's `useLegendDragReorder`, which now takes the legend's selectors (`PLOTLY_LEGEND`, `SVG_LEGEND`). It re-attaches after each scene renders, and swallows the click that ends a drag.

- **Touch** (both backends): an item drags only after a long-press (`LEGEND_LONG_PRESS_MS`, 400 ms, within 10 px). A swipe before that is the browser's, so it scrolls the page, in any direction and on any legend. Before, the first `touchmove` decided: a swipe along the legend reordered, and one across it scrolled. Legends that weren't one row counted as columns, so on phones a vertical swipe from a wrapped horizontal legend (path's rides chart) or a vertical one never scrolled the page.
- **Drops** follow the legend's shape: by x in one row, by y in one column, and in reading order (row, then x) when it wraps. Before, a wrapped legend dropped by y alone, so an item dragged within a row stayed put.
- **Tests**: [`legend-drag-click.spec.ts`] runs on both backends (`demo/index.html`'s `drag-reorder` and `drag-reorder-svg`, plus `drag-reorder-v[-svg]` with a vertical legend and `drag-reorder-wrap[-svg]` with one in two rows):
  - Click pins; a drag reorders without pinning; a drag that ends on its own item does neither; no text selection.
  - A wrapped legend drops in reading order.
  - Touch: a tap pins; a quick swipe along the legend does nothing; a long-press then a swipe reorders; a vertical swipe scrolls the page from row, column and wrapped legends.
  - Stock and fork; the new tests fail on the old hook.

## Drag-pan

For ctbk, awair, apvd and tomat, which pan by drag. First, the plotly schema those apps already use (the controlled API came after: [Controlled x range](#controlled-x-range-xrange--onxrangechange)). `layout.dragmode: 'pan'` pans the axes without `fixedrange` (x, y, and an overlaying `y2`), and `onRelayout` gets plotly's update ([`pan.ts`], [`usePan.ts`]).

- **The drag** previews each move. At the end, `onRelayout` gets `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per panned axis: numbers, or on date axes plotly's full-precision `Lib.ms2DateTime` strings (`'2024-01-03 12:34:56.789'`, zero parts dropped).
- **The panned ranges stay**, per axis, until that axis's `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). That's plotly's behavior with a truthy `uirevision`, here always: plotly scopes it per axis, so a new `yaxis.uirevision` leaves a panned x alone (ctbk's StationDetail; it snapped x back here until `pan-uirevision`). An app that feeds the ranges back into `layout` gets the same view.
- **A double-click** on the plot area is plotly's default `'reset+autosize'`: after a pan, back to the layout's ranges (`{ 'xaxis.range': [a, b] }`, or `'xaxis.autorange': true` for an axis it gives none); otherwise autorange (`{ 'xaxis.autorange': true }`). `config.doubleClick` takes plotly's other values: `'reset'` always goes back to the layout's ranges, `'autosize'` always autoranges, `false` keeps the ranges (but `onRelayout` gets `{}`, as plotly's `plotly_relayout` does).
- **No hover** during a drag; no text selection; the cursor is plotly's (`move`, `ew-resize`, `ns-resize`). Touch drags don't pan unless the app opts in (see box zoom's **Touch**, below).
- **Date ranges** go back into the layout as date strings (`layoutRange`), as plotly keeps them: a number in a date axis's `range` reads as local time (plotly's `dt2ms`). The fade's pinned ranges had the same bug: in any zone but UTC, hovering a legend item moved a date x axis by the zone's offset. `tz.test.ts` runs in `America/New_York`, and so does the e2e browser (`timezoneId`), since CI runs in UTC.
- **Not yet**: axis-end drags. Box zoom, wheel zoom and pinch: below.
- **Tests**: `pan.test.ts` (range math, `ms2DateTime`, the update's keys). Interaction-parity fixtures `pan-x` (`yaxis.fixedrange`) and `pan-date`, in the mouse and touch parity runs. A test runs on both backends: drag, then check the update and the drawn ranges, then double-click. Plotly gives the same update and ranges, so the expected values hold for both.

## Box zoom

plotly's default `dragmode`, `'zoom'` (also when unset), for crashes and path (until now, a drag there did nothing on SVG). `dragAxes` names the axes a drag moves in either mode, and `usePan` runs both drags ([`pan.ts`], [`usePan.ts`]).

- **The box** is plotly's (`dragbox#zoomMove`, `zoomBox`). A drag mostly along x zooms x only, and the box spans the plot's height; mostly along y, y only; long enough both ways, both. Under 8 px (`MINDRAG`) in x, and too short to count in y, it zooms nothing. Past 20 px (`MINZOOM`) both ways, both. The end is clamped to the plot area. A fixed axis makes the drag zoom the other direction only.
- **Drawn as plotly's**: the plot area outside the box dimmed (`rgba(0,0,0,0.4)` over a plot background with luminance above 0.2, else `rgba(255,255,255,0.3)`), and plotly's corner marks (`zoomCorners`), over the scene, with hover paused. The cursor is `crosshair`.
- **At the end**, each zoomed axis's range shrinks to the box's part of it (`zoomRanges`; y from the bottom), and `onRelayout` gets plotly's update, as a pan's (`xaxis.range[0]` …, date axes as date strings). A drag that zooms nothing calls no `onRelayout` (nor does plotly's: no `plotly_relayout`).
- **Zoomed ranges stay** as panned ones do (per-axis `uirevision`), and merge: a zoom along x keeps an earlier zoom's y. The double-click is the pan's (`'reset+autosize'` by default).
- **Touch**: a swipe over the plot always scrolls the page; only the mouse and pen pan or zoom. That's on every device, and whatever the app's `dragmode` / `fixedrange`. plotly's touch drags pan or zoom where `dragmode` allows (its `preventDefault` keeps the page still), which is why `<Plot>`'s mobile layout sets `dragmode: false` on touch-primary devices. Not enough on its own: an app's own `dragmode` overrides it, a bare `<SvgPlot>` doesn't get it, and touchscreen laptops report `(hover: hover)`. Asked for via path: a vertical swipe on a phone must scroll, never zoom. `config.touch: 'drag'` (pltly's; `touchDrag: true` is the same, kept as an alias) brings back plotly's behavior: touch drags pan or zoom, the container takes `touch-action: none`, and `<SvgBackend>` leaves out the mobile layout (which made `touchDrag` a no-op on phones unless the app set `dragmode` and `fixedrange: false` itself). `'scrub'` is below ([Touch scrub and pinch](#touch-scrub-and-pinch-touch-scrub)). Pinch, otherwise: none of the plot's own, so a pinch over the plot zooms the page. [`svg-touch-scroll.spec.ts`]: with `dragmode: 'zoom'` and both axes zoomable (fixture `zoom-touch`), a swipe scrolls the page and sends no update; with `touchDrag` and plotly's default layout (`zoom-touch-drag`), it zooms y and the page stays.
- **Tests**: `pan.test.ts` (`dragAxes`, `zoomBox`, `zoomRanges`, the corner paths). Interaction-parity fixtures `zoom`, `zoom-date` and `zoom-y2`: on both backends, a box zooms both axes, a drag along x zooms only x (y stays zoomed), a double-click autoranges; a 5 × 4 px drag zooms nothing and sends no update; a date x range comes as date strings; with `yaxis` and x fixed, a vertical drag zooms `yaxis2` only. Fixtures `dblclick-{default,reset,autosize,off}` (x ranged in the layout, y autoranged): each `config.doubleClick` value after a zoom and again, on both backends. The expected ranges come from the drag's px over the plot area's box, so they hold for both backends; both give the same update to every digit, on stock plotly 2.35.3 and the fork (3.3.1). That first fork run of the interaction parity found a harness bug: the fork hides an overflowing tick label with `display: none` (stock: `opacity: 0`), which `svg-interact.tsx` counted as drawn (`svg-compare.ts` already didn't).
- **Not covered**: shift-drag to pan, plotly's zoom-box transitions, axis-end and corner drags, `scaleanchor` / constrained zoom, `'select'` / `'lasso'` (no-ops).

## Wheel zoom (`scrollZoom`)

For awair, whose desktop zoom is ctrl+wheel through plotly's `config.scrollZoom` (which the SVG backend rejected), and a prerequisite of its move to the SVG backend ([`touch-scrub-and-pinch.md`]). `config.scrollZoom: true` on `<SvgBackend>`, `scrollZoom` on `<SvgPlot>` ([`pan.ts`] `wheelZoom` / `zoomAbout` / `zoomAxes`, [`usePan.ts`]).

- **plotly's math** (`dragbox#zoomWheel`): each wheel event scales the hovered panel's axes without `fixedrange` by `exp(deltaY / 200)`, `deltaY` clamped to ±20 (down zooms out), about the pointer: the value under it stays. Raw `deltaY`, whatever its `deltaMode`, as plotly. Whatever the `dragmode`, as plotly attaches its wheel handler to every drag cover.
- **Each step shows at once**; the zoom is kept (as a pan's, per-axis `uirevision`) and `onRelayout` gets plotly's update 50 ms after the last wheel event (plotly's `REDRAWDELAY`). Steps within that window build on each other, not on the scene drawn last. A controlled x asks for its range (`onXRangeChange`), as after a drag.
- **Off by default**, as plotly's in pltly (`mobileSafeConfig`). A modifier gate (awair zooms only with ⌘ / ctrl) stays the app's: its own `wheel` listener, ahead of pltly's.
- **Tests**: `pan.test.ts` (the factor, `zoomAbout`, `zoomAxes`). Interaction-parity fixtures `zoom-wheel` (both axes: in about a point a quarter in, then out about another) and `zoom-wheel-x` (`xRange`, y `fixedrange`): both backends give the same updates and ranges, to 1e-6. Negative control: zooming about the plot's center fails `zoom-wheel` (svg).
- **Not covered**: plotly's corner and axis-end drag covers (which zoom one axis), `plotly_relayouting` events during the zoom, `layout._enablescrollzoom`, `scrollZoom` flag strings (`'cartesian'`: only booleans).

## Touch scrub and pinch (`touch: 'scrub'`)

awair's phone gestures ([`touch-scrub-and-pinch.md`]): read values by dragging a finger along the plot, pan and zoom x with two, and still scroll the page past the plot. Not plotly's (it has no such mode): pltly's `config.touch` (`<SvgPlot touch>`; `TouchMode` in [`pan.ts`]), `'scroll'` by default, `'drag'` above.

- **One finger sideways** moves the hover with it ([`HoverLayer.tsx`]), with `onHover` events (a tap's hover has none, as plotly's), and the hover stays when it lifts (`listenHoverDismiss`'s `keepDrag`). Nothing pans. The container takes `touch-action: pan-y`, so the browser keeps vertical swipes: one that starts mostly vertical scrolls the page, and its `pointercancel` clears any hover.
- **Two fingers** pan and pinch x, whatever the `dragmode`, unless x is `fixedrange` ([`usePan.ts`], `pinchRange`): the x under the fingers' midpoint stays under it, and the span scales by their starting spacing over their current spacing (horizontal only; under 24 px apart at the start, they only pan). Each move previews; when either finger lifts, the range is kept and `onRelayout` (and a controlled x's `onXRangeChange`) told, as after a drag. A second finger clears the hover. y never moves (awair fixes it).
- **A double tap** (two taps within 300 ms, each within the tap threshold of the other) is a double-click (`config.doubleClick`), on the axes a drag, the wheel or a pinch moves. Chrome fires its own `dblclick` after one; pltly ignores it.
- **The mobile layout steps aside**, as for `'drag'`: the app has opted into gestures.
- **A gesture that had two fingers down is never a tap** (`touchSequence`, in `interaction/tap.ts`), wherever a finger lifts: neither a tap's hover (`HoverLayer`) nor the hover dismissal's tap (`listenHoverDismiss`, both backends) count it. They compared the latest finger's landing point with the first finger's lift, and Chrome sends a finger per event, so awair's two-finger pan, whose first finger lifted where the second landed, left a hover there (it showed once awair's data for the new range arrived).
- **A tap's hover survives the mouse events that follow it.** Browsers follow a touch tap with compatibility mouse events; Linux Chrome sends `mousemove`, `mousedown`, `mouseup` and `click` at the tap, then `mouseleave` up the tree, which cleared the hover (awair's CI, on ubuntu; macOS Chrome sends no `mouseleave`). Those mouse events have no pointer events of their own, while a real mouse's `pointermove` precedes its `mousemove`, so `HoverLayer` counts mouse events only after a pointer event that isn't a touch's: a tap's hover is only `onTouchEnd`'s, and silent (the `mousemove` would also have hovered again, emitting `onHover`). It stays on mouse events, as plotly does: `pointermove`'s coordinates are fractional, theirs whole px, and the hover parity tests' half-px insets hovered elsewhere on pointer events. Tested by replaying Linux's events after a tap (`svg-touch-scroll.spec.ts`).
- **Tests**: `pan.test.ts` (`pinchRange`). [`svg-touch-scroll.spec.ts`], fixture `touch-scrub` (`xRange`, y fixed, `'x unified'`), by CDP touch input (real touch events, so `touch-action` applies): a sideways drag hovers x 4, 5, 6, 7 (`onHover`) and the box stays on 7 after lift, nothing pans and the page stays; a vertical swipe scrolls, with no hover; two fingers spread apart zoom x about their midpoint, and moved together pan it, to the range computed from the touch points (1e-9), asked once after lift, with no hover; taps 500 ms apart do nothing, a double tap asks for `null` once; no hover after two fingers whose first lifts where the second landed (failed before `touchSequence`). `tap.test.ts`: one finger, two in one event or one per finger, a finger off the target. Negative controls: without `keepDrag` the hover is gone after lift; without the `dblclick` dedupe a second reset arrives; with the mobile layout kept, `touchDrag` zooms nothing.
- **Not covered**: y pinch (and two-axis pinch), momentum after a pan, a pinch's `plotly_relayouting`-style previews to the app, a finger left down after a pinch doing more, scrubbing with a pen.

## Controlled x range (`xRange` / `onXRangeChange`)

The spec's controlled `xDomain` / `onDomainChange`, for x, on both backends ([`x-range.ts`], `PlotBaseProps`, `SvgPlotProps`). Named after plotly's `xaxis.range`: its `xaxis.domain` is where the axis sits on the page. For ctbk, awair and tomat, which keep the x range in app state (URL params) and put it back with `uirevision` bumps (ctbk's `snapCounter`) and echo guards.

- **`xRange`** (incl. `null`: autorange) is what the x axis shows, over `layout.xaxis`'s `range` / `autorange`. On a date axis: `Date`s, plotly's date strings or epoch ms, read as local time as plotly reads them (`Date`s go into the layout as `ms2DateTime` strings, which both backends read as the same wall clock); numbers on others (category positions on a category axis). `xRangeKey` memoizes on its value, so an app passing a new array each render doesn't redraw.
- **`onXRangeChange(range)`**: a pan or box zoom along x, once the drag ends (the drag previews as before), or a double-click, asks for a range other than `xRange` (`sameXRange`: numbers exactly, dates to the ms). `Date`s on a date axis (`wallClockDate`: the local `Date` with plotly's wall clock), numbers on others, `null` to autorange. `xRangeOf` reads it from the relayout update, which both backends build the same way; one end alone (plotly's axis-end drags) takes the other from the shown range. `onRelayout` still gets the update.
- **The axis then shows `xRange`**, whatever the app passed back: the range asked for, one it snapped or clamped, or its old one. SVG: `usePan` keeps no x pan or zoom while x is controlled (`XControl`), and drops any kept from before. Plotly: the x axis' `uirevision` is pltly's (`pltly-x-range:<n>`), and changes after each relayout that touches x, so the next `Plotly.react` puts `xRange` back. With an unchanged `uirevision`, plotly keeps the user's pan when the layout's range hasn't changed, which is ctbk's bug that `snapCounter` works around. The change happens in the same render as the app's own, so it's one react.
- **Double-click**: x has no range of its own to go back to, so it asks for `null`, unless `config.doubleClick` is `false`. The other axes it moves reset as plotly's `'reset+autosize'` does, with x counted as moved unless it autoranges. That's plotly's rule for an axis without an initial range: pltly clears plotly's (`_rangeInitial0` / `_rangeInitial1`, saved on the first draw and kept through reacts) after each react while x is controlled. Without that, plotly's reset would go back to the first draw's x range. The SVG backend's `usePan` reads it the same way.
- **pltly's own relayouts aren't pans**: `applyFadeSolo` pins autoranged axes with `Plotly.relayout` before a fade's restyle. With an autoranged controlled x, that update read as a pan to the autoranged range. pltly notes each pin, and plotly's `plotly_relayout` update for it (a deep copy of the request) is skipped.
- **Fitted ticks** fit `xRange` (the layout's x range) on both backends, and no longer follow relayouts while x is controlled.
- **Tests**: `x-range.test.ts` (in `America/New_York`): `xRangeOf`, `wallClockDate`, `sameXRange`, `withXRange`, `xRangeKey`. Interaction-parity fixtures (the panel keeps `xRange` in its state, through the fixture's `snap`, and logs `onXRangeChange`), each on both backends:
  - `x-range`: a pan asks for its range, and the axis shows the app's whole-number snap of it. A double-click asks for `null` and autoranges; a second double-click asks for nothing (`onRelayout` gets `{ 'xaxis.autorange': true }` both times).
  - `x-range-kept`: the app keeps `[2, 8]`. After each of two pans the axis is back at `[2, 8]`, and each pan starts there.
  - `x-range-y`: y pans and has a range in the layout. A double-click without a pan gives `{ 'xaxis.autorange': true, 'yaxis.range': [0, 20] }` and asks for `null`.
  - `x-range-auto` (`null`): hovering the legend fades (plotly pins the ranges) and asks for nothing.
  - `x-range-date`: `Date`s in; a box zoom along x asks for `Date`s at the box's ends (to the ms), which the axis shows.
  - The six fixtures also run through the mouse and touch parity loops. All pass on stock plotly 2.35.3 and the fork (3.3.1).
- **Negative controls**, each failing only its own test(s):
  - Plotly without the `uirevision` change: `x-range-kept` (the pan stays).
  - Plotly without clearing the initial range: `x-range` (the double-click asks for `[2, 8]`, the first draw's) and `x-range-y` (y autoranges).
  - Plotly without skipping its own relayouts: `x-range-auto`.
  - SVG with x counted as moved only when kept: `x-range-y`.
  - SVG keeping the drag's x and not dropping kept ones: `x-range-kept`. (Either one alone holds it: dropping kept ones covers a pan from before x was controlled, not keeping one covers going back to uncontrolled.)
- **Not covered**: a controlled y (`yRange`); previews reported during the drag. Wheel zoom and pinch ask as a drag does (`zoom-wheel-x`, `touch-scrub`).

## Without plotly.js

An app whose charts are all on the SVG backend needn't install plotly.js. Before, the SVG path never loaded plotly, but `plotly.js` was a required peer, so pnpm installed it in every app (stock 4.3.1, 97 MB of `node_modules`), and `<SvgBackend>`'s props were `<Plot>`'s, typed by plotly's `Data` / `Layout` / `Config`. Without plotly.js, those types quietly became `any` (or, with `skipLibCheck: false`, 10 "Cannot find module 'plotly.js'" errors).

- **`plotly.js` is an optional peer.** The apps that draw with plotly all list it themselves.
- **`SvgBackendProps`**: `<Plot>`'s props, with `pltly/svg`'s `Trace` / `Layout` in place of plotly's, `SvgConfig` (the `config` keys it ignores), and without `SVG_UNSUPPORTED_PROPS`. So an attribute or prop the SVG backend doesn't draw is a type error, not only a throw at render. The props both backends share, with no plotly types, are `PlotBaseProps` ([`plot-props.ts`]); `PlotProps` extends them. Through `<Plot backend={SvgBackend}>`, it gets `<Plot>`'s props and checks them at render, as before.
- **`useTheme`** is exported from `pltly/react/svg` too, as `pltly/react`'s types import plotly's. The theme colors moved to `core/theme.ts`, so `useTheme`'s types don't reach `plotly/theme.ts`'s `themedLayout`.
- **The helpers too.** Flipping every chart still left apps on plotly.js, as `pltly/plotly`'s helpers (`seriesTraces`, `repelLabels`, `legendBelow`, `themedLayout`, …), `pltly/mobile`'s, and hooks like `useCustomHover` and `useTraceHighlight` were typed by plotly's `PlotData` / `Annotations` / `Layout`. Without plotly.js those became `any`; with it, their outputs didn't type-check as `<SvgBackend>`'s props.
  - Each helper returns its own type, of what it sets (`SeriesTrace`, `RepelAnnotation`, `LegendBelowLegend`, `ThemedLayout`, `MobileSafeConfig`, …), which both backends' props take. `mergePlotLayouts` is generic; `useCustomHover`, `HoverBox` and `fadeTraces` are generic over the trace type.
  - Where `@types/plotly.js` disagrees with plotly, the type has to fit both: `seriesTraces`' stack totals give `textangle` as a numeric string (`'-90'`), which plotly reads as a number and `@types` types as a string. The SVG backend takes numeric-string annotation angles too, as plotly does.
  - [`backend-types.test.ts`] checks each helper's output against both backends' types, and runs it through the SVG schema and `checkSvgProps`, which also catch keys the types let through. That found `config.doubleClick`, which `mobileSafeConfig` sets and the SVG backend rejected; it now takes it (`DoubleClick`, on the pan).
  - `pltly/react/svg` exports `pltly/react`'s hooks and components that work with either backend: aggregation, `useContainerWidth`, `useBreakpoints`, `useMatchMedia`, `useTraceHighlight`, `useCustomHover`, `HoverBox`, `useAlignedDualAxes`, `useRepelLabels`, `useLegendPin`, `LegendItem`, `LegendRow`, `usePlotAreaWidth`, `SeriesIcon`, `mergePlotLayouts`. The ones that reach into plotly's DOM (`usePinnedLegend`, `useTraceLegend`, `useSoloTrace`, `useLegendHover`, `useAnnotationEvents`, `usePlotlyBrush`, …) stay in `pltly/react` only.
  - Only `pltly/react` and `pltly` (whose root exports the plotly `<Plot>` and `PlotlyProvider`; awair imports them from there) keep plotly's types.
- **Checks**: `pnpm check-dist` follows each entry's imports but `pltly/react`'s and `pltly`'s, in its code and its `.d.ts` files (`import("…")` types too), and fails on any plotly.js import. (It caught `useActiveTrace`'s inferred return type, which tsc wrote as `import("../index.js").LegendClickEvent`, via the root.) `pnpm check-no-plotly <dir>` packs pltly and installs it into a copy of [`test/no-plotly`], an app on the SVG entries, `pltly/plotly`'s helpers and `pltly/react/svg`'s hooks, in a directory outside the repo (whose `node_modules` has plotly.js). It checks that pnpm installed no plotly.js, that `tsc` passes with `skipLibCheck: false`, and that Vite builds it. The app's `@ts-expect-error`s check that `data`, `seriesTraces`' traces and `repelLabels`' annotations aren't `any`, and that `brush` isn't a prop. CI runs both.
- **Negative controls**: with `plotly.js` a required peer again, `check-no-plotly` fails ("pnpm installed plotly.js"). With `SvgBackend` taking `PlotProps` again, `check-dist` fails (`react/svg.d.ts → react/SvgBackend.d.ts → react/Plot.d.ts`), and `check-no-plotly`'s `tsc` fails: five "Cannot find module 'plotly.js'" errors, and the `brush` `@ts-expect-error` goes unused.
- **`pnpm check-consumer <app> <scratch>`**: the type errors an app would get from this build that it doesn't get on its pinned pltly. It copies `dist` into a scratch `node_modules/pltly` beside links to the app's other packages, and runs the app's own `tsc` on both. A negative control (`SeriesTotal.textangle` typed `number` in the copied `.d.ts`) gives hbt four errors, one per chart passing `seriesTraces`' annotations as plotly's. All 8 apps (hbt, path, crashes, awair, njt, 380nwk, ctbk, cdf) get none.
  - **Unit tests too** (unless `--no-unit`): a change to what a function returns can fail an app's test without a type error. Dist `21c7963` added `inkAscent` / `inkDescent` to `fontMeasureText`'s result, and ctbk's `server/home-card.test.ts`, which asserts the whole result, failed its deploy. For an app with a Vitest config, `check-consumer` runs its tests twice, on its pinned pltly and on this build, and prints the tests that fail only on the build. Each run's config is the app's, extended in the scratch dir: the build run aliases each of `pltly`'s entries (`package.json` `exports`) to the copy, whose own dependencies (`d3-format`, `d3-time-format`) link to this checkout's. Peers (`react` …) resolve to the app's, so there's one React. Caches go in the scratch dir. Negative control: an extra field in the copied `fontMeasureText`'s result fails exactly ctbk's `home-card` test as new. ctbk (`wt/alerts-cas`, 241 tests), hbt (36) and crashes (`wt/svg`, 246) get none new from `8fb135a`.

## App gaps, part 1: bar `base` and offset groups, per-bar opacity, hidden axes

What crashes' and path's charts threw on in strict mode (surveyed against dist `1c790de`).

- **`bar.base`** (crashes' homicides, where a hatched estimate sits on the counted bar): where bars start on the value axis, per bar or for all. As in plotly, a trace with a `base` isn't stacked (`stack` / `relative` lay it out as in `overlay`), autorange reaches down to the base instead of zero, and the hover value is where the bar ends. plotly ignores a `base` on a category value axis, as we do; on a date value axis plotly reads the sizes as durations, which we don't, so that throws.
- **`offsetgroup`, `alignmentgroup`** (from the fork's `scatter/grouping_defaults.ts`): traces in one offset group share a slot at each position. Slots are counted per alignment group, over the bar traces that aren't `visible: false`, so hiding one from the legend leaves a gap, as in plotly. In `group` mode only traces with an `offsetgroup` make one; in the other modes, those without share `''`, so offset groups stack side by side. Stock plotly 2.35.3 reads `offsetgroup` in `group` mode only.
- **`group` mode leaves a trace with an `offset` out of the group**, as plotly does (it's placed as in `overlay`). We used to group it, which split the others' width.
- **`bar.marker.opacity`**: per bar, or for all, on the bar and its outline and pattern. `null`, or past the end of an array, is opaque. The legend swatch stays opaque, as in plotly.
- **`axis.visible: false`** (crashes' `yaxis2` when a town has no ratios): no ticks, labels, lines, grid or title, and no automargin for them. The range, hover formatting and panning stay.
- **Parity**: 5 scene fixtures, none with accepted differences on the fork; on stock, the stacked offset groups differ as above. The harness now compares each bar's own opacity. It also skips a hidden axis's ticks, which plotly computes but doesn't draw, and the color of a line with no drawn segments, which plotly has no path to read from.

## App gaps, part 2: scatter fills

crashes' ratio band (`mode: 'none'`, `fill: 'toself'`, a run per span of years) and awair's ±σ bands (a transparent lower line, then a `tonexty` upper one), from plotly's `scatter/plot.ts`, `link_traces.ts` and `calc.ts`.

- **`fill`**: `toself` closes each run of points. `tozeroy` / `tozerox` run from zero under the last point to zero under the first, then along the trace, straight across gaps. `tonexty` / `tonextx` fill to the trace before (to zero if there's none), joining the ends; `tonext` adds the trace before's path, reversed, so a trace inside it leaves a hole. The paths are plotly's, built the same way.
- **Linking**: a `tonext*` trace links to the last trace shown before it on its y axis and `zorder` (plotly links within a subplot's `zorder` layer; `legendonly` traces are skipped). Its fill is drawn with that trace, under its line and in its opacity, so fading that trace fades the fill, as in plotly. A trace before it with neither a line nor a fill leaves it unfilled.
- **`fillcolor`**: by default the line's color (with lines), else the marker's, else the trace's, at half opacity. A transparent line gives black at half opacity, as in plotly; awair sets its own.
- **Autorange**: a fill reaches zero on its axis (for `tonext*`, only the first scatter on its axes), unless the trace ends where it starts. Across it, it's tight; x is also tight without markers.
- **Legend**: a 30×6 swatch under the line, raised 2px without markers, 3px without a line either. As in plotly, a `tonextx` / `tonexty` fill reverses the legend by default, even on a trace not in it (awair's bands). The unified hover box shows the same swatch.
- **Hover**: a trace with no visible line or marker hovers in its fill's color. Hovering on fills isn't supported: `hoveron` defaults to `'fills'` for `toself` and `tonext`, which throws unless `hoverinfo: 'skip'` (crashes), `hoveron: 'points'`, or `hovermode: false`. Without `strict`, such a trace drops out of hover. `mode: 'lines'` with `fill: 'toself'` hovers only on fills by default, so it has no point hover either way.
- **Also fixed**: a line without a color takes a scalar `marker.color`, as in plotly (`scatter/line_defaults.ts`); it took the trace color.
- **Parity**: 10 scene fixtures (crashes' band on `y2`, awair's bands on both axes with date x, every mode, legend swatches, linking past `legendonly` and within `zorder`) and 2 hover fixtures, none with accepted differences on the fork. The harness compares each fill's subpaths by bounding box and signed area, which tolerates plotly dropping near-collinear points. It now reads lines' `stroke-opacity`, which only transparent lines have. Stock 2.35.3 draws the trace before a `tonexty` trace in another `zorder` layer twice, so that case is skipped there.
- **Not covered**: `fillpattern`, `fillgradient`, `line.shape: 'spline'`, hover on fills. (`stackgroup`: [part 6](#app-gaps-part-6-stacked-areas-marker-symbols-hbt).)

## App gaps, part 3: scatter labels, marker outlines

path's last strict-mode throws: HourlyPlot's peak / trough labels on lines (`lines+text`, `texttemplate: '%{text}'`, `top center`, `cliponaxis: false`), and EntriesVsExits' ratio line (`lines+markers+text`, `marker.line`, labels in the line's color). From plotly's `drawing#textPointStyle` / `textPointPosition`, `scatter/plot.ts`, `scatter/marker_defaults.ts` and `legend/style.ts`.

- **`mode`** is plotly's flaglist: `lines`, `markers` and `text`, each at most once, in any order, or `'none'`.
- **Labels**: `text` (one, or per point), `texttemplate` (over `x`, `y`, an array `text`, `customdata`; `%{x}` / `%{y}` without a format read as on hover), `textposition` (the nine `top left` … `bottom right`, one or per point; default `middle center`), `textfont` (`size` and `color` per point; defaults `layout.font`'s). A label's first baseline starts 0.75 of its font size below the point; `top` / `bottom` move it up / down by the marker's radius / 0.8 + 1 (0 without markers), and up by the label's height (`top`) or half of it (`middle`), at 1.3 em per extra line (`textPointPosition`). `left` / `right` anchor it at its end / start, that far to the side. Blank labels aren't drawn; nor are those whose template comes out empty (plotly keeps an empty `<text>`).
- **Autorange**: x is padded with labels, as with markers (plotly's `calcAxisExpansion`); labels don't otherwise widen it.
- **`cliponaxis: false`**: markers and labels aren't clipped (lines and fills still are). As in plotly, a subplot (per y axis) with such a trace, scatter or bar, hides the markers and labels at points outside the ranges, on all of its traces. This rule was global and for bars only before, and counted only `visible: true` traces; plotly counts `legendonly` ones too.
- **`marker.line`**: an outline, `width` 0 by default; `color` defaults to an explicit `line.color` that differs from the marker's, else `#444`. In the legend and unified hover box it's at most 5px. A transparent marker's hover color is its outline's.
- **Legend**: a trace with labels and nothing else (no markers, line or fill) shows plotly's "Aa", at its first label's position and font, size 10; the unified hover box too. `LegendLayer` and `HoverLayer` now share one symbol component.
- **Also fixed**: `hoveron` defaults to points with labels as with markers, so a labelled `toself` fill hovers on its points without `strict`.
- **Parity**: 5 scene fixtures (path's two charts, all nine positions with and without markers, out-of-range points with `cliponaxis: false` across traces and `y2`, legend samples and outlines on a date axis) and 2 hover fixtures, none with accepted differences on the fork. The harness compares labels by baseline, anchor, lines and font, and markers' outlines.
- **Not covered**: `textfont` `weight` / `style` / `variant`, `texttemplate` arrays, `marker.symbol` beyond those in [part 6](#app-gaps-part-6-stacked-areas-marker-symbols-hbt), `marker.size` arrays, `selectedpoints`.

## App gaps, part 4: ctbk

ctbk's strict-mode throws: SmgByHour's `yaxis.ticksuffix: '%'` and `textfont.shadow` (a halo on labels over hatched bars), and YmrgtbChart's inactive-span notes, whose `hovertext` has its own `hoverlabel`. From plotly's `axes.ts#tickText`, `show_dflt.ts`, `drawing#font`, `svg_text_utils#makeTextShadow` and `annotations/common_defaults.ts`.

- **`tickprefix` / `ticksuffix`** on every axis, with `showtickprefix` / `showticksuffix` (`all`, `first`, `last`, `none`; one unset defaults to the other's value). Tick labels get them per `show*`; hover labels (and `%{x}` / `%{y}` in templates) unless `none`. Neither goes on `ticktext`, nor on array-mode ticks without it (plotly passes `noSuffixPrefix` there). Label widths, and so automargins, include them.
- **`textfont.shadow`** on bar and scatter labels, one or per point: CSS `text-shadow` as given, `'auto'` for a 1px outline in the contrast of the text color, `'none'`. A labels-only trace's legend "Aa" takes its first point's.
- **Annotation `hoverlabel`** (`bgcolor`, `bordercolor`, `font`): over `layout.hoverlabel`, field by field. **Also fixed**: the default background is the annotation's `bgcolor` made opaque (plotly's `Color.rgb`); it was blended with white.
- **Parity**: 4 scene fixtures (SmgByHour's hatched stacked percents with haloed labels and `uniformtext`; affixes on dates, linear and array ticks; shadows on labels and the legend sample; an inactive-span note) and 2 hover fixtures, none with accepted differences on the fork. The harness compares labels' `text-shadow` as the browser serializes it. Annotation hover labels only show on hover, which the scene harness doesn't drive: unit tests and a manual check cover them.
- **Per-axis `uirevision` in pan** (StationDetail): see `dragmode: 'pan'` above. Unit-tested (`panKeys` / `keptRanges`) and an interaction-parity case on both backends.
- **Not covered**: `labelalias`, `showexponent`.

## App gaps, part 5: exporting an image (ctbk, awair)

ctbk's PlotDownload exports the chart as shown, at a social-card size, with a title block: `Plotly.toImage({ data: gd.data, layout: exportLayout(gd.layout) })`, the title's credit line in a `<span style="font-size: 15px; color: …">`. awair's chart download also calls `toImage`.

- **`<span style>`** in any text (titles, legend names, annotations, labels, hover): `font-size` (px), `color`, `font-weight`, `font-family`, as plotly's `buildSVGText` applies them to a `<tspan>`. Spans and `<b>` carry across `<br>`; lines stay `LINE_SPACING` em of the text's own font apart; runs are measured in their own fonts. Other CSS, attributes or units throw in strict mode. The harness compares lines as runs (bold, size, color) from both DOMs; a fixture with ctbk's export title, span legend names and a span note matches plotly, the note's box included.
- **`figureOf(el)`** (`pltly/svg`): what the `<SvgPlot>` in or around `el` last drew, as plotly's `gd.data` / `gd.layout`: `data` with linked traces, no legend fades; `layout` with any pan and the plot's size; and the CSS theme colors (`THEME_VARS`) as `themeColors`, since an image has no CSS.
- **`toImage(figure, { format, width, height, scale })`** (`pltly/svg/static`, imported when exporting): `png` / `jpeg` / `webp` through an `<img>` and a canvas, or the `sceneToSvg` document; data URLs, as plotly's. As with plotly, rasters draw text in installed fonts, not the page's web fonts. Unit tests for the SVG; `e2e/export.spec.ts` for a PNG at another size and scale in CSS theme colors, and ctbk's title.

## App gaps, part 6: stacked areas, marker symbols (hbt)

hbt's HistoryChart: people entering the Hub by mode, as stacked areas (`stackgroup: 'one'`, `groupnorm: ''` or `'percent'`), with a `line-ns` tick at y = 0 for each survey year (`mode: 'markers'`, `marker.line`, `hoverinfo: 'skip'`, `cliponaxis: false`). From plotly's `scatter/stack_defaults.ts`, `calc.ts`, `cross_trace_calc.ts`, `link_traces.ts`, `hover.ts` and `drawing/symbol_defs.ts`.

- **[`stack.ts`]** ports the stacking: each group's options (`groupnorm`, `stackgaps`, `orientation`) come from the first of its traces that sets them, among those not `visible: false`. Points are sorted by x. Each trace gets a point at every other trace's x, and each x's values add up in data order. `groupnorm` `'fraction'` / `'percent'` divides by that x's sum (by 1 if it's 0). At an added x, or a missing y, `stackgaps: 'infer zero'` (the default) adds 0 and draws a marker there; `'interpolate'` interpolates along the trace and draws none.
- **In the scene**: a group is its traces with one `stackgroup` on one linear y axis, shown ones only (`legendonly` ones drop out of the sums). `fill` defaults to `tonexty`, and the first trace fills to zero. Fills link within the group only, so an unstacked `tonexty` after a stack starts over. `mode` defaults to `lines`, even below 20 points, where other scatters add markers. The y autorange reaches 0. Text labels sit at the stack's top.
- **Hover** shows each trace's own value (plotly's `sNorm || s`), with labels and templates over the trace's data point. A point the stack added hovers too, as in plotly: its value is 0 (or interpolated), it has no marker radius, and its `pointNumber` / `pointIndex` in events are `null`.
- **`marker.symbol`** ([`symbols.ts`]): `circle` (the default), `square`, `diamond`, `cross`, `x`, `triangle-up` / `-down` / `-left` / `-right`, `star`, `line-ns` and `line-ew` (also hbt's CrowdingChart), as plotly's paths at the same rounding; a unit test compares each, at several radii, with plotly's `symbol_defs.js`. A line symbol shows only `marker.line` (width 0 by default). The same in the legend and unified hover box. Other symbols, plotly's numbers and `-open` / `-dot` variants throw in strict mode. Rendered markers now have class `pltly-marker`.
- **Parity**: 6 scene fixtures (hbt's chart in counts and percents, with its gap shading and notes; `'infer zero'` and `'interpolate'` gaps; two stacks with a `legendonly` member, then an unstacked fill and `line-ew` markers; every symbol, with and without outlines) and 3 hover fixtures (hbt's two, and the added points). None has accepted differences on the fork. On stock 2.35.3, hbt's two charts have the horizontal legend toggle widths, and the gaps hover fixture the unified box's background, as other fixtures already accept. The harness compares a circle marker by radius and another symbol by its path.
- **Not covered**: `orientation: 'h'`, stacks on log or date y axes (plotly stacks on log ones; the SVG backend has none yet), symbols beyond those above. Traces of different stacks interleaved in `data` draw in data order here; plotly draws each stack's traces together.

## App gaps, part 7: HTML entities, `clickmode` (hbt)

- **Entities**: plotly decodes `&lt;` `&gt;` `&amp;` `&nbsp;` `&mu;` `&times;` `&plusmn;` `&deg;` and numeric ones (`&#946;`, `&#x3b2;`) in all its text, after reading the tags, so `&lt;b&gt;` shows as text; others stay as written. `convertEntities` ([`text.ts`]) does the same in `lineRuns`, `measureLine` and `TextLines`, so labels, legend entries, titles and hover text all get it. hbt's annotations showed `&lt;` as written. Scene fixture "annotations: HTML entities (hbt)"; its rendered text matches plotly's.
- **`layout.clickmode`**: `'event'` (plotly's default, which hbt sets) and `'none'` (plot-area clicks don't call `onClick`, as plotly's `'none'` sends no `plotly_click`). The `'select'` flag throws in strict mode.
- **`highlight`** (`useTraceHighlight`, for custom legends: hbt's UnifiedChart and NycBubbleChart) is no longer in `SVG_UNSUPPORTED_PROPS`. As on `<Plot>`'s plotly backend, the plot's own legend stops hovering, pinning and soloing, and the traces take `highlight.fadeTraces`' styles: faded line colors, and 0.7 opacity for a trace hovered while another is pinned. `fadeInactiveAxis` follows `highlight.activeTrace`, and so do `linkedTraces` (which the plotly backend's don't). Interaction-parity fixtures `custom-legend` and `custom-legend-axis` drive HTML legend buttons on both backends: hover, pin, preview while pinned, unpin. Their traces and axes match at every step, and the SVG side's fades are pinned in a test. Not covered: raising the active trace above the others, which the plotly backend does and the SVG backend doesn't do with its own legend either.
- **Bubbles** (hbt's NycBubbleChart and UnifiedChart): `marker.size` takes one size per point, scaled as plotly does (`make_bubble_size_func`): by `sizeref` (default 1), as a diameter (`sizemode: 'diameter'`, the default) or an area (`'area'`), and at least `sizemin`. A missing or non-positive size draws no marker. Each point's radius sets its autorange pad (`calcMarkerSize`), its label's offset, and its hover distance, so a point inside a big bubble hovers that bubble. Bubble traces take plotly's bubble defaults: `marker.opacity` 0.7 and a 1px `#fff` outline. The legend and unified-hover symbols draw the sizes' mean, bounded to 16 (`legend/style.ts#boundVal`). Scene-parity configs "bubbles: per-point `marker.size` (hbt)" and "bubbles: `sizemode: 'area'`, `sizeref`, `sizemin`" cover it, as do hover fixtures `closest-bubbles` and `x-unified-bubbles`; both kinds match the fork exactly. Stock 2.35.3 differs only where it already does for other configs: legend toggle widths and the unified box's background.
- **`layout.images`** (hbt's UnifiedChart: a mode's icon past each line's end), in `images.ts`. Positions are on an axis or the plot area (`'paper'`, the default), and `sizex` / `sizey` are in the same units. `xanchor` / `yanchor` offset the box and align the picture in it (`preserveAspectRatio`). `sizing` is `contain`, `fill` or `stretch`, and `opacity` is supported. An image clips to the axes it sits on. Images are drawn where plotly draws them: `below` on paper under the `below` shapes; `below` on both axes over those shapes and under the gridlines; `above` over the traces and axes and under the `above` shapes. As in plotly, images don't widen autorange, and an image without a `source` isn't drawn. A non-`data:` source is linked as is, where plotly inlines it as a PNG. `* domain` refs throw, as for shapes. Scene-parity configs "images: icons at line ends (hbt UnifiedChart)" and "images: paper, layers, sizing" compare every image's box, alignment, opacity and clip rect, per layer.
- **`legend.itemwidth`** follows plotly (lines and fills span the slot; squares and markers are centered; text 10px past it). It goes down to 8 as pltly's extension below plotly's minimum of 30, with squares and markers shrinking to fit. **`legend.itemtextgap`** (pltly-only) measures the text's distance from each symbol as drawn. In a vertical or grouped legend the texts line up at the farthest. From crashes' `specs/done/legend-items.md` (part 1).
- **`legend.xref` / `yref: 'container'`** follow plotly: figure fractions, with the legend reserving its side of the margins (`margins.ts` ports `doAutoMargin`'s `reservedMargin`). **`legend.rows`** (pltly-only): `'balanced'` spreads plotly's per-row count evenly over the rows, and `'fill'` also justifies each row. On a container-referenced legend, rows may span the figure. From crashes' `specs/done/legend-items.md` (part 2). As in plotly, a legend with only one ref on the container reserves that ref's side: `xref: 'container'` with `yref: 'paper'` reserves the left or right (by `x`), even for a horizontal legend below the plot. plotly doesn't bound reserved margins, and a full-width row then left the plot 0px wide, so its x range came out NaN and threw (crashes' YTD chart). pltly now shrinks reserved margins, in proportion, to leave the plot area 64px, the minimum the pushes leave it (`minreducedwidth` / `minreducedheight`).
- **Custom legend items** (`<SvgPlot legendItem={{ size, render }}>`, pltly-only): `size(entry)` declares each item's box, which layout uses in place of plotly's symbol and text. `render(entry, state)` draws it, given the trace's kinds, colors, dash and opacity, and whether it's hovered, pinned, active or dimmed. Hover, pin and drag stay pltly's; `toImage(figureOf(el))` and `sceneToSvg(…, { legendItem })` draw them too. From crashes' `specs/done/legend-items.md` (part 3).
- **Path shapes and pixel sizing** (hbt's CrowdingChart: a zigzag "tear" across the plot, 5px tall at a paper y). `type: 'path'` (the default when a `path` is given) takes plotly's absolute commands `M L H V Q C T S Z`, each param on the x or y of its command (`shapes/constants.js`); params past a command's count are dropped, and dates may use `_` for the space. `xsizemode` / `ysizemode: 'pixel'` make `x0` / `x1` (`y0` / `y1`, or a path's values) px right of `xanchor` (up from `yanchor`), which sits on the shape's axis or the plot area. Autorange follows `calcPaddingOptions`: a path counts its drawn points, not its control points; a px-sized shape counts its anchor, padded by the px it reaches each way plus half the line. Fill is `fillcolor` even for an open path, as in plotly. A path with a param that isn't a number on its axis isn't drawn. Scene-parity config "shapes: paths, and sizes in px (hbt Crowding tear)" matches stock and the fork.
- **Stacked panels** (hbt's CrowdingChart: 2020's outliers in a band above a break). A `yaxis2` without `overlaying` is a panel of its own over its `domain`, sharing `x`, with its own background, clip, gridlines and zeroline; `x`'s gridlines and zeroline are drawn in each panel, and a y axis's `side` defaults to `'left'`, as plotly's. `Scene.subplots` lists the panels (`xy`, `xy2`) and the axes on each; `Scene.plot` is the main one. Shapes and images clip to their panel. Hover follows plotly's `hoversubplots`: `'overlaying'` (the default) searches the panel under the pointer, `'single'` only its main axis, and `'axis'` (in `x` modes) every panel along `x`, the hovered panel's points first and only they get spikes; each label sits at its own panel, and `'across'` spikes span every panel. Nothing hovers in the gap between panels. Scene-parity configs "yaxis2: stacked, a band above (hbt Crowding)" and "yaxis2: stacked below, with lines, ticks and shapes", and hover fixtures `stacked-x-unified-axis`, `stacked-x-unified`, `stacked-x-spikes` and `stacked-closest` match the fork exactly (stock: only the unified box's background). Pan and zoom work per panel, as plotly's per-subplot drag covers do: a drag in a panel pans or box-zooms `x` and that panel's y axes, by that panel's size, and a double-click resets just those, leaving the other panels' zooms. Interaction-parity fixtures `zoom-stacked` and `pan-stacked` give the same `onRelayout` updates on both backends, on stock and the fork.
- **An invalid `range` autoranges** (hbt's CrowdingChart, when no series matches its filters: an empty `Math.min` / `max` gives `[Infinity, -Infinity]`, or `[0, -Infinity]` from 0). As plotly's `getAutorangeDflt`, a `range` that isn't two finite values (or `[null, null]`) defaults `autorange` to `true`; strict mode threw on it. With an explicit `autorange: false`, plotly's `cleanRange` fallbacks (the other end ×10 / ×0.1, or the default range) aren't modeled, so that still throws. Scene-parity configs "invalid range […] autoranges" match stock and the fork.
- **Partial autorange** (awair's "≥400" CO₂ floor: `autorange: 'max'`, `range: [400, null]` on `yaxis` and `yaxis2`). A `range` with one `null` end autoranges that end (`autorange` defaults to `'max'` / `'min'`, plotly's `getAutorangeDflt`), and the other end is `range`'s. As plotly's, the axis autoranges as usual (padding from the data's whole span) and the fixed end then replaces its end (`applyAutorangeOptions`, with the `autorangeoptions.minallowed` / `maxallowed` that `range` sets). `'max'` with no `null` end, or a `null` end with `autorange: true`, drops the range and autoranges both ends (`handleRangeDefaults`). Scene-parity configs "partial autorange: …" (a floor on y and y2; implied by a `null` end; `'max'` with a whole range) match plotly's ranges exactly; `scene.test.ts` pins them, and a date end. Not modeled: `'min reversed'` / `'max reversed'` (no reversed axes at all yet), `autorangeoptions` itself (`clipmin`, `include`, …).

## `onError`: a chart that can't draw

A render error unmounts the whole React root, so one chart the SVG backend couldn't draw (strict mode's `UnsupportedFeatureError`, or a layout bug) blanked crashes' page, and then hbt's. pltly contains it, by default ([`PlotErrorBoundary.tsx`], [`on-error-default.md`]):

- **SVG**: an error boundary around the plot catches the error, and a box the plot's size (`data-pltly-error="<name>: <message>"`) stands in, so the page doesn't reflow: "This chart couldn't be drawn", and the error below it, muted, in `layout.font`'s color and family. `errorFallback` (on `<SvgPlot>`, and in `<Plot>`'s props) replaces those contents: content, a function of the error, or `null` for an empty box. The plot draws again when `data`, `layout`, `config` or `strict` changes (`<SvgPlot>`'s: `data`, `layout`, `width`, `height`, `strict`, `measureText`, `legendItem`). Under `<SvgBackend>`, `<SvgPlot>`'s boundary catches the plot's failures (so the app's `legendRow` stays), and `<SvgBackend>`'s own its unsupported props (`SVG_UNSUPPORTED_PROPS`).
- **Logged**: React logs an error its boundary caught, in production builds too (`console.error`: React 18's `logCapturedError`, React 19's `defaultOnCaughtError`; or a React 19 root's `onCaughtError`), so pltly doesn't log it again. Containing a strict-mode gap doesn't hide it: an app's e2e that fails on console errors (hbt's) still fails.
- **`onError`**, if passed, is called with each failure too. **`onError={false}`** turns this off: the error throws, as any component's, to the app's error boundary (or React unmounts the page).
- **Plotly backend**: loading plotly.js, or `Plotly.react`, rejecting goes to `onError` (as react-plotly.js's `onError`), else to `console.error`; with `onError={false}` the rejection goes unhandled. plotly draws what it can, so there's no box, and `errorFallback` doesn't apply.
- **Once per failure**: a failure like the last one reported (same name and message) isn't reported again until the plot draws ([`errors.ts`]'s `errorReporter`). An `onError` that sets the app's state re-renders it, which, with `data` or `layout` written inline, retries the plot; without this, it reported and re-rendered without end. "Draws" means a laid-out scene, not a successful render: a plot remounted after an error renders once before it has a size, and fails only after. (React logs each failed retry: there's none without a re-render.)
- **In dev**, React also reports a caught render error to `window`, twice (it retries the render once).
- **Tests**: [`svg-on-error.spec.ts`], on `svg-interact.html`'s `on-error*` fixtures. `on-error`: `error_y` (`<SvgPlot>`'s boundary), drawable data, an unsupported prop (`<SvgBackend>`'s), drawable data and `error_y` again, with the app re-rendering on each report and passing `data` inline (plotly draws all four). `on-error-default`, beside a plot that draws: no `onError` (the box's text, React's one log per failure), then `errorFallback` as content and as a function. `on-error-throw`: `onError={false}` reaches the app's boundary. [`errors.test.ts`], [`PlotErrorBoundary.test.tsx`].

## Log axes (apvd, tomat)

`type: 'log'` on x, y and y2 ([`ticks.ts`], [`scene.ts`]). A log axis holds its data as log10 (plotly's `c2l`, `toLog`), so ranges, pixels, autorange padding, pan and zoom work as on a linear axis:

- **Units, as plotly's**: `range`, and annotations' and images' positions, are log10 (`r2l`); shapes' are data (`shapePositionToRange` is `d2r`), and so are `tickvals`. `rangemode` (`tozero`, `nonnegative`) and the zero line are linear-only. A fill to zero goes `LOG_CLIP` (10) range lengths below the middle (`c2p(0, true)`), off the plot. A trace without `x` / `y` has its point indices, in data units (the first, 0, is invalid).
- **Ticks**: plotly's log `autoTicks` (`D1`: every digit; `D2`: 2s and 5s; `L<f>` under a decade; else whole decades), `tickIncrement` / `tickFirst`'s `L` and `D` branches (`roundLog1` / `roundLog2`, `d3Round`), and `formatLog`. A `D` tick that isn't a power of 10 shows its digit alone, at 0.75 size, and the powers move aside (on y left by a quarter of the size; on x down by half, and sideways); with `D1`, y labels also move up a sixth. Each label carries its size and offsets (`Ticks.styles`), which tick-label placement uses ([`axisLabels.ts`]). Axes with `D` ticks don't auto-angle their labels (plotly's `drawLabels`). `exponentformat` `B`, `SI`, `e`, `E`, `none` and `power` (below).
- **Hover**: labels through `formatLog` (and `hoverformat`). Events report the data as given (plotly keeps a log axis's calcdata in data units; the hover model carries it beside the log10 values, `xData` / `yData`), and `xvals` / `yvals` as data (`p2c`).
- **Unsupported, reported**: bars on a log position axis, and `stackgroup`s on a log axis (`UnsupportedFeatureError`; plotly sums their sizes in data units). Bars on a log size axis are supported ([below](#bars-on-a-log-size-axis)).
- **Points at or below zero** are gaps here; plotly runs its line far off the plot to them (`line_points`' `LOG_CLIP`). Scene parity's "log y: data at zero or below" accepts it.
- **Parity**, on stock plotly and the fork: 23 tick-parity cases ([`svg-tick-parity.spec.ts`]: `D1` / `D2` autorange, powers, `L`, reversed, `dtick` 1 / `'D1'` / `'D2'` / `'L…'`, with `tick0`, `exponentformat`s, `tickformat`, `ticksuffix`, array ticks), values, labels and their styles exact; 8 scene-parity configs (an error curve like apvd's, `D1` / `D2` on overlaid y and y2, x with the powers moved aside, reversed, under a decade, shapes and annotations, a fill to zero, data at zero); hover parity's `log-x-mode` and `log-x-unified`. `hover.test.ts` pins the event values (data whose log10 doesn't round-trip) and a log axis without `x`.

### `exponentformat: 'power'`, and `<sup>` / `<sub>`

- **Labels**: a linear axis's exponent as `×10<sup>p</sup>` (`numFormat`); a log axis's powers of 10 as `1`, `10`, `10<sup>p</sup>`, at 1¼ size (`formatLog`; the fork's `<m>x10<sup>p</sup>` for other mantissas, from numeric `dtick`s; stock 2.x writes `10<sup>p</sup>` from `round(x)`, the same at powers of 10). `SI` and `B` past SI's prefixes (10^-15 to 10^14) switch to `power`, as plotly does, where they threw before. Hover values (extra precision) too. Not the fork's `'SI extended'`.
- **`<sup>` / `<sub>` in any text** ([`text.ts`], `TextLines.tsx`), as plotly's `svg_text_utils`: a tspan at 70% size, its baseline moved by `dy` (−0.6em / 0.3em of its own size), then a zero-width space moving back (0.42em / −0.21em of the size around it). Measured at 70%, their reach above or below the baseline moved with them, so label boxes, automargin and hover boxes count them. Strict mode allows them in `hovertext` and `hovertemplate`.
- **Parity**: 11 tick-parity cases (linear `power`, small and large; `SI` and `B` past their prefixes; log `dtick: 1`, decades, `D1` on y and x, `D2`, under a decade); scene parity's apvd config (`power` on its y) and "exponentformat 'power': superscripts on a linear y and a log x (automargin)", whose left margin the superscripts' widths set (measured at full size, it fails: the plot area, grid and label boxes move); hover parity's `power-x-mode` and `power-x-unified`. The harness reads a `<sup>` / `<sub>` tspan by its `dy` on both sides, and drops zero-width spaces; stock 2.x's `1` label is the number 1. On CI's Linux Chrome, whose label deviations are mostly whole pixels (as if each run of text rounded), the superscript labels deviate up to 1.5px (0.02px on macOS); hover parity allows them 2px there.

### Minor ticks and gridlines (`minor`)

- **Values** ([`ticks.ts`], `Ticks.minor`): plotly's `calcTicks` minor pass, with `prepMinorTicks`. `'auto'` aims for `nticks` (default 5) in one major interval (the range's first fifth, under `'array'` major ticks; on log axes, a 1.5× rougher step), then fits the dtick to the major one's: numbers that don't divide it fall back to it (to half of it, for 2.5×); days under weeks (unless `nticks` is set); months under months, quarters under years; `'D1'` under powers of 10; no `'D2'` under steps of more than a decade. Its `tick0` is the major ticks'. `'linear'` (`dtick`, `tick0`) and `'array'` (`tickvals`) as for major ticks. None at the major ticks, unless either is `'array'` (plotly's). Two plotly quirks kept: an axis with minor ticks that aren't `'array'` doesn't give `'array'` major ticks their ×100 auto count (which sets their labels' precision), and `'array'` minor ticks on a log axis switch its labels to full numbers (`arrayTicks` sets the axis's `'L'` dtick). One not: plotly halves an `'L'` major dtick as a string, getting `NaN`; here it's `L<f/2>`.
- **Styles** ([`scene.ts`]), with plotly's defaults: minor ticks are drawn when `ticks` is `'outside'`, which `ticklen`, `tickwidth` or `tickcolor` implies; 0.6× the major ticks' length (3px without major ticks), their width and color (#444 without them). Gridlines when `showgrid`, which `gridcolor`, `gridwidth` or `griddash` implies: the grid color 67% of the way to the background (black's, without a major grid), themeable as `--pltly-minor-grid` (`themeColors.minorgrid`) when the grid's is; the grid's width and dash. Minor gridlines go under the major ones, and minor tick marks under the major ones. Also the major grid's `griddash`, and tick widths crisp-rounded, as plotly's `drawTicks` does.
- **Parity**, on stock plotly and the fork: 21 tick-parity cases (linear `'auto'`, reversed, `nticks` 0 / 2 / 3, `dtick` with `tick0`, `tickvals`, under `'array'` major ticks; log `dtick: 1` with `'D1'` and `'auto'`, every other power, `D2`, `L`, `tickvals`; dates: quarters under years, months, days under weeks, weeks with `nticks`, hours, `M1` under `M12`, weekly with `tick0`), exact; scene parity's apvd config, now like `ErrorPlot.tsx` (`minor: { dtick: 'D1', gridcolor, gridwidth }` on y; a log `y2` with clear grids; axis lines, legend), and 4 more (defaults; styled, with dashes; without major ticks or grid; a date x). The harness tells plotly's minor tick paths by their datum (`d.minor`), reads `.minor-gridlayer`, and reads strokes with their `stroke-opacity` (plotly's `Color.stroke` splits a transparent color). Negative controls: without the dtick fit and dropping minors at major ticks, 23 of the 28 tick runs fail; with the major grid's color and width and full-length minor ticks, all 5 scene configs. `scene.test.ts` pins the default minor grid color and its theme hooks.

### Bars on a log size axis

For tomat's histograms' log y ([`bars.ts`], [`scene.ts`], [`hover.ts`]). As plotly's, bars stack and sum in data units (`BarInput.size`), and their extremes are taken in log10 (`findExtremes` of `c2l`: sizes at or below zero drop out; no `tozero`). Pixels come from `c2p(v, true)`: a size at or below zero clips to `LOG_CLIP` (10) range lengths below the middle (`clipC2l`, in [`ticks.ts`]), so a bar from zero runs from off the plot, and its inside label's box starts at the axis end. Hover compares sizes in data units, and labels them from the data: `formatLog` of the log, `0` for zero, `−` and the absolute value's label for negatives (plotly's `hoverLabelText`, `logOffScale`; `dataHoverLabelText`).

- **Parity**, on stock plotly and the fork: scene parity's "bars on a log y: zeros, a stack, labels" and "horizontal bars on a log x, labels inside and out"; hover parity's `log-bars-x` and `log-bars-closest`. Negative controls: sizes as their logs (no clipping) fail both scene configs; without data-unit hover sizes, `log-bars-closest` fails, and without data-unit labels both do.

## Phase 3: histograms (tomat)

`type: 'histogram'` ([`histogram.ts`], [`schema.ts`], [`scene.ts`]): plotly's bins, which the scene then draws as bars (stacking, grouping, labels, legend and hover as bars'). Ported from plotly's `histogram/` (`cross_trace_defaults`, `calc`, `bin_functions`, `norm_functions`, `average`, `bin_label_vals`) and `axes.ts#autoBin` / `autoShiftNumericBins`, numeric only:

- **Which bins**: outside `overlay` mode, histograms on one pair of axes with one orientation share bins (in `group` mode, those with an `alignmentgroup` do per position axis); others by `bingroup`. A group's `start`, `end` and `size` (or `nbinsx` / `nbinsy`) come from the first member that sets each; the rest are fitted to all the members' data (`'legendonly'` ones too): `nbins` of them, or about 2σ over n^0.4 but no smaller than the data's smallest step, rounded to a tick spacing; whole numbers then sit mid-bin, and other data sitting on the edges move half a bin. A member with its own `start` / `end` keeps them, aligned to the group's bin edges. An overlaid histogram of one value is a bin around it, as wide as the others'. A trace's empty bins at the ends are dropped.
- **Labels**: bars' text attributes (`BarTextAttrs`: `text`, `texttemplate`, `textposition`, …), by bin from the first nonempty one, as plotly's `arraysToCalcdata`; `%{label}` is the bin's center, `%{value}` its value. (Every trace type having `text` also keeps apps' `Partial<Trace>` code, e.g. crashes' `barTraces[0].text = undefined`, typechecking.)
- **Values**: `histfunc` (`count`, and `sum`, `avg`, `min`, `max` over the other coordinate), `histnorm` (`percent`, `probability`, `density`, `probability density`), `cumulative` (`direction`, `currentbin`: `include`, `exclude`, `half`; a density's integral is the count's). `bargap` defaults to 0 with a histogram on a non-category position axis, unless `group` mode puts two bar traces on one subplot. A histogram's count axis is linear by default.
- **Hover**: a bin's position label is its span, `a - b`, rounded at the largest digit that changes across the gaps between the group's data and its bins' edges, the right edge a digit in (plotly's `getBinSpanLabelRound`), or its one value when all its data share it; none for cumulative histograms. A template's bare `%{x}` is that label; `%{x:fmt}` formats the bin's center. Events report `binNumber` (from the trace's first kept bin), `pointNumbers` and `pointIndices` (the data in the bin), not `pointNumber`, and `fullData.type: 'histogram'`.
- **Unsupported, reported**: histograms on a date, category or log position axis (plotly's log bins are in log10 at the ends but data units in size), month-sized bins, `histogram2d`. `marker.color` / `marker.opacity` arrays apply by bin too, as plotly's do (no parity config yet). Not ported: the deprecated `autobinx` / `autobiny`.
- **Two stock 2.35.3 differences** (the fork, 3.3.1, is what `pltly/svg` follows): stock forces no min dtick on stacked bars (so `nbinsx: 8`'s ticks fall between bins there; scene parity accepts it), and stock emits no hover event moving between two empty bins of a trace (its `hoverChanged` doesn't compare `binNumber`; the unified fixture bins over the data's bulk).
- **Parity**, on stock plotly and the fork (all pass on both): 9 scene-parity configs (labels: a `texttemplate` outside, `text` by bin inside; automatic bins; stacked, sharing bins, with `nbinsx`; overlaid with `xbins` and `histnorm`; tomat's atom counts in unit bins on a log y; whole numbers in automatic bins; tomat's voxel counts in 250k bins on a log y; horizontal, `histfunc` `avg` / `max`, grouped; cumulative, increasing and decreasing by halves) and 5 hover fixtures (`histogram-x`, `histogram-closest-log` and `histogram-template-spans` / `-format`, tomat's templates, and `histogram-x-unified-stack`). Negative controls: without the edge shift, the whole-number config fails; without shared bins, the stacked one; without `cdf` or `avg`, theirs; without histograms' labels, the labels config; without bin-span labels, `histogram-template-spans` (and not `-format`, whose `%{x:,}` formats the center); without histogram event fields, all 5 hover fixtures. [`histogram.test.ts`] pins `autoBin`, bins and their spans, `width1`, `histnorm`, `cumulative`, `avg` and shared vs. lone bins.

[`histogram.ts`]: ../src/svg/histogram.ts
[`histogram.test.ts`]: ../src/svg/histogram.test.ts

## Phase 3: `scattergl` (tomat)

`type: 'scattergl'` ([`schema.ts`], [`scene.ts`], [`hover.ts`], [`GlCanvas.tsx`]): tomat's atoms-vs-voxels chart (~70k markers, size 3 at 0.35 opacity, a `hovertemplate`, a log y), and any scatter too big for SVG. It resolves to the same scatter marks as `scatter` (lines and markers; legend and fades as a scatter's), with plotly's WebGL differences ported from `scattergl/` (`calc`, `convert`, `hover`, `scene_update`):

- **Drawn** on a 2D canvas in a `<foreignObject>` over the plot (above every SVG trace, the axes and shapes, below the title, legend, annotations and hover, as plotly's WebGL canvas sits between its two SVG layers), each trace clipped to its subplot: its line, then its markers, as copies of one drawn marker per size, at device pixel ratio. Markers' opacity is theirs times the trace's (plotly multiplies them), lines' the trace's. Redrawn only when the scene changes (fades, pans and zooms do; hover doesn't). `sceneToSvg` / `toImage` draw them as SVG, in the same place.
- **Sizes**: a WebGL marker's `size` goes through `make_bubble_size_func` at factor 1 even when single: a diameter (an area's square root), divided by `sizeref`, at least `sizemin` (an SVG bubble's `sizemin` bounds its radius), `|| 10`; a single size's outline width too. Lines: dashes are `DASHES` (`'dash'`: 4w on, w off) times the width; a `line.shape`'s corners stop at gaps, then `connectgaps` sets each gap's vertices to the one before, so a stepped line crosses a connected gap straight.
- **Autorange**: `calcMarkerSize`'s pad below 1e5 points (`TOO_MANY_POINTS`); from there, the markers' mean diameter, or the diameter, at least 3.
- **Hover** (`glHover`): the distance to a point's center, without the SVG marker's kink: in `x` mode along x, ties to the first point (a scatter's to the last); otherwise (`closest`, and `y`) straight, ties to the last; labels 1px either side of the point. From 1e5 points on linear axes plotly searches a quad tree, whose `x`-mode box spans the y range shown, so points outside it don't hover; its order for tied points is its own (not ported; the fixture avoids ties). Events: `fullData.type: 'scattergl'`.
- **Not supported** (the schema leaves them out, so strict mode reports them): `text` mode (WebGL labels), `fill`, `zorder`, `cliponaxis` (always clipped), `selected` / `unselected`, error bars, per-point colors. Not ported: regl-scatter2d's level-of-detail `snap`, which draws fewer of 1e5+ points when zoomed out.
- **Harness**: stock plotly's cartesian bundle has no `scattergl`, so the default is now its full dist; the fork's `basic-plus.js` registers `scattergl` from its `lib/` too (whose WebGL deps read Node's `global`: the demo's Vite defines it for them). Plotly's WebGL draws nothing in the SVG DOM, so scene parity reads its subplot's regl scene (`_scene.lineOptions` / `markerOptions`: positions, sizes, colors, opacity; thickness and dashes over `plotGlPixelRatio`), split at NaN gaps, into `gl`; the DOM check counts the canvas's traces.
- **Parity**, on stock plotly and the fork: 5 scene-parity configs (tomat's 5,000 markers on a log y; lines with dashes, a gap and trace opacity, a connected `hv` gap, a legend; over SVG bars and a scatter; bubbles with `sizeref` / `sizemin`, a symbol and outline, on y2; 100,000 points padding by the diameter) and 4 hover fixtures (`scattergl-closest-log`, tomat's template; `scattergl-x` and `-x-unified` beside an SVG scatter, with a tied x; `scattergl-tree-x`, 1e5 points under a y range; it's `test.slow()`: plotly's tree takes ~3s at each plot edge). Negative controls: without the 1e5 pad, the 100,000-point config fails; with SVG bubble sizes, the bubbles; with SVG line vertices or dashes, the lines; with the canvas traces left in the SVG marks, all 5 DOM checks; with scatter hover, the three smaller hover fixtures; without the tree's y range, `scattergl-tree-x`. Unit tests ([`scene.test.ts`], [`hover.test.ts`], [`static.test.ts`]) pin the stepped gap, sizes and dashes, the pad, ties, the distance, label anchors, the tree, and the SVG fallback.

[`GlCanvas.tsx`]: ../src/svg/GlCanvas.tsx
[`scene.test.ts`]: ../src/svg/scene.test.ts
[`hover.test.ts`]: ../src/svg/hover.test.ts
[`static.test.ts`]: ../src/svg/static.test.ts

## Phase 3: `heatmap` and colorbar (tomat)

`type: 'heatmap'` ([`heatmap.ts`], [`colorscale.ts`], [`colorbar.ts`], [`schema.ts`], [`scene.ts`], [`hover.ts`]): tomat's `JointHistPlot`, `log10(count + 1)` on a custom scale (`zauto: false`) whose colorbar labels counts (`tickvals` / `ticktext`). Ported from plotly's `heatmap/` (`clean_2d_array`, `make_bound_array`, `calc`, `plot`, `hover`, `style`), `components/colorscale/` and `components/colorbar/`:

- **Cells**: `z` rows (numbers or numeric strings; anything else is a gap), `transpose`d, on category axes one column (row) per category in the axis's order. Their bounds come from `x` / `y` centers (half a step past each end, geometrically on log axes), or bounds as given (one more value than cells), or every `dx` / `dy` from `x0` / `y0`. Axes autorange to the bounds, unpadded. A heatmap is in no legend (`showlegend` defaults to false), and its axes' ticks default to `'outside'` (plotly's `outerTicks` for `2dMap` traces).
- **Color**: the range is the values' extent unless `zmin` < `zmax` are both set (`zauto` defaults to whether they aren't), `zmid` centering an automatic one; the named scales (`RdBu` by default, plus the other 17 plotly has), or a stops array, `reversescale`; a value's color as d3 v3's clamped polylinear scale over tinycolor's rounded stops.
- **Drawn** under bars and scatters (plotly's `heatmaplayer`), clipped to the plot: evenly spaced cells with no gaps, or `zsmooth: 'fast'`, as plotly's `'fast'` image (a pixel a cell, in a box rounded to whole pixels; smoothed by the browser with `zsmooth: 'fast'`); otherwise each cell at whole screen pixels, less `xgap` / `ygap`. In a browser, cells are painted on a canvas at device pixel ratio with their edges on whole device pixels, so there are no seams and no `image-rendering: pixelated` (which Safari lacks for SVG images). Without a canvas (SSR, `sceneToSvg`), they're `crispEdges` rects.
- **Colorbar** (`showscale`): vertical, on the paper; `thickness` / `len` in pixels or fractions, `x` / `y` (plotly's −2 to 3) and their anchors, `xpad` / `ypad`, outline, border and background, a title above or below, and its own tick axis (`tickmode`, formats, prefixes and suffixes, `tickangle`, `ticks`). Sized from the plot area, then pushing the margins after the legend, as plotly's `drawColorBar`. The gradient's stops are at plotly's precision (d3 `~f` percents).
- **Hover**: the cell under the pointer (plotly's `findBin` over the bounds; nothing past them), labeled `x: …<br>y: …<br>z: …` plus its `text` (`z` formatted by `zhoverformat` as on a linear axis), in `#444`, with no common axis label when every point has a `z`. A missing cell hovers (`z: NaN`, the event's `z` the data's `null`) unless `hoverongaps: false`. Events: `pointNumber` / `pointIndex` `[row, column]` (`HoverEventPoint.pointNumber` widens to `number | [number, number] | null`), `z`, `fullData.type: 'heatmap'`.
- **Number formats d3 rejects**: plotly's `adjustFormat` makes any format with a sign one (`'+.1f'` → `'~+.1f'`), and its `numberFormat` then shows the number as is (`noFormat`). The same now holds for axis, hover and template formats here; before, they threw.
- **Unsupported, reported**: `zsmooth: 'best'` (interpolated), unified hover over a heatmap (its rows are a legend, which heatmaps aren't in), horizontal colorbars, `contour` / `histogram2d`, and `xtype` / `ytype` `'scaled'`. Date axes go through the same `d2c` (no parity config yet).
- **Harness**: scene parity decodes plotly's heatmap `<image>` (a PNG, in `g.heatmaplayer`) to pixels and compares run-length rows with the scene's cells painted the same way; colorbars are read from plotly's `g.colorbar` (background, gradient stops, outline, tick marks, labels, title) by absolute position. The DOM check counts heatmaps and colorbars (labels, tick lines, title) on both sides.
- **Parity**, on stock plotly and the fork (3.3.1): 7 scene-parity configs (tomat's joint histogram with log counts, and with the colorbar where tomat's marginals put it; the default scale and colorbar; categories, gaps, missing cells and `zmid`; `x0` / `dx`, `zsmooth: 'fast'` and colorbar options; on log axes under a line; two heatmaps with two colorbars, `opacity`, `transpose`), every pixel row identical, and 6 hover fixtures (`heatmap-closest-template`, tomat's; `heatmap-closest`; `heatmap-categories-gaps`; `heatmap-no-hover-gaps`, with `zhoverformat: '+.1f'`; `heatmap-x-line`, beside a scatter; `heatmap-log`). Negative controls: gaps rounded up fail the configs with gaps on their pixel rows; a colorbar `ypad` of 11 fails its box and labels; flat `pointNumber`s fail all 6 hover fixtures; `'+.1f'` without the fallback crashes `heatmap-no-hover-gaps`. [`heatmap.test.ts`] pins bounds, the image (fast, smooth and gapped), the color range, paint order, `outerTicks`, the colorbar's layout and its `x` / `y` range, and hover cells, labels and events.

[`heatmap.ts`]: ../src/svg/heatmap.ts
[`heatmap.test.ts`]: ../src/svg/heatmap.test.ts
[`colorscale.ts`]: ../src/svg/colorscale.ts
[`colorbar.ts`]: ../src/svg/colorbar.ts

## Phase 3: `xaxis2` panels and `scaleanchor` (tomat)

tomat's `JointHistPlot` with its marginals: the heatmap on `x` / `y` (domains `[0, 0.78]`, `yaxis.scaleanchor: 'x'`), counts along x above it (bars on `x` / `y2`) and along y beside it (horizontal bars on `x2` / `y`), each marginal's count axis over `[0.82, 1]` ([`schema.ts`], [`scene.ts`], [`constraints.ts`], [`hover.ts`], [`hoverLabels.ts`], [`pan.ts`], [`usePan.ts`], [`SvgPlot.tsx`]):

- **Panels**: a subplot for each pair of axes a trace is on, plus one for an axis on none (with its `anchor`), as plotly's `finalizeSubplots`; ordered `xy`, `xy2`, `x2y`, `x2y2`, the main one (`findMainSubplot`) first. Each axis spans its own `domain` (an overlaying `yaxis2` takes `yaxis`'s), and is drawn along its `anchor` (by default the first axis of the other letter in use), not along its panel: on a 2×2 grid with nothing on `x2` / `y`, `x2`'s labels sit below `y`'s domain, under the empty corner, as plotly's. `Scene.xaxis2`, panels' `xaxis`; marks, shapes, images and annotations on `x2` (`xref` / `axref`), clipped to their panel (`x2y`, or `x2` alone across its panels).
- **`scaleanchor` / `scaleratio`** ([`constraints.ts`]): constraint groups as plotly's `handleDefaults` / `updateConstraintGroups` (an anchor of the same type, not already in the group, so no loops; `scaleratio` 0 or unset is 1; an anchored axis in another group joins it at that scale). After autorange, as on plotly's first draw, each group's axes with more px per (scaled) unit widen their ranges about their `constraintoward` until all match (within 1e-6). Only `constrain: 'range'`; `'domain'` is unsupported, reported. A `fixedrange` axis fixes its whole group.
- **Pan and zoom** (plotly `dragbox`, `calcLinks`): a box on a panel whose x and y are constrained to each other keeps the plot's aspect: past `MINZOOM` (20px) either way it zooms both, the box stretched along the shorter direction (unclamped, as plotly's); under it, nothing. Axes constrained to the dragged ones but outside the panel zoom by as much, about their centers (tomat's marginals: a box on the x marginal zooms `y` too). A pan moves the panel's axes only, but its update names the linked axes too, as they are. A double-click reset resets the linked axes as well, to the ranges first drawn (after the constraints: plotly's `_rangeInitial`), not the layout's; `'reset+autosize'` counts an axis kept at that range as not moved. The wheel zooms the panel's axes about the pointer and their links by as much about their centers (plotly's `updateSubplots` scales them by the scroll's view box); two-finger pinch zooms x's links too (and the panel's y, when constrained).
- **Hover**: the panel under the pointer (both its x and y); `hoversubplots: 'axis'` searches the panels along its x axis. Each trace's labels, spikes and event positions use its own axes (`placedEventPoint`, which also fixes stacked `y2` panels' event `ypx`). Nothing hovers in the gaps between panels.
- **Unsupported, reported**: axes past `x2` / `y2`, `matches`, `constrain: 'domain'`.
- **Harness**: scene parity reads plotly's `xaxis2` (an overlaying axis's line is under `.overlines-above`) and each trace's own axes; hover targets probe every panel, not just the main one; the interaction state has `x2`. The interaction-parity cases here run the same gestures on both backends and compare their `onRelayout` updates and axis ranges after each (numbers to 1e-6 of their size).
- **Parity**, on stock plotly and the fork (3.3.1), all passing on both: 5 scene-parity configs (tomat's heatmap with marginals and the colorbar beside them, 0.005px; side by side sharing `y`, with a shape and an annotation on `x2`; the 2×2 grid; `scaleanchor` `x` to `y` at `scaleratio` 2 toward `'left'`; `y` to `x` toward `'top'`), exact but tomat's; 4 hover fixtures (`subplots-tomat`, `subplots-side-x-spikes`, `subplots-grid-x-unified-axis`, stock differing only in the unified box's background, and `subplots-grid-x`); 4 interaction-parity cases (`zoom-joint`: boxes in the main panel, mostly along x, and in each marginal, then a reset; the wheel in each panel; `pan-joint`; `zoom-linked`, `xaxis2` anchored to `xaxis` side by side). Negative controls: each axis along its panel's first counter axis (not its anchor) put the grid's `x2` labels 189px high, and fails its unit test; without `enforce`, the constraint and mark unit tests fail; without the initial ranges and the pan's links, `zoom-joint` and `pan-joint` fail on exactly those updates; without the wheel's links, the wheel case fails on the linked axes. [`constraints.test.ts`] pins groups, `enforce`, `scaleZoom`, `linkedZoom`, `dragLinks` and `fixedAxes`; [`pan.test.ts`] the constrained box and linked zoom ranges; [`scene.test.ts`] the panels, anchors, marks and hover.

[`constraints.ts`]: ../src/svg/constraints.ts
[`constraints.test.ts`]: ../src/svg/constraints.test.ts
[`pan.test.ts`]: ../src/svg/pan.test.ts

## Modules: what an app that doesn't draw it doesn't bundle (path)

path's main chunk grew 74 KB (27 KB gzip) on the bump from `41db4b1` to `ed6fa51`, past its JS budget. Bundling path's own pltly imports from each build gives 176.8 → 247.3 KB minified. About a third of that is code for what path never draws (histograms, heatmaps with their colorscales and colorbars, `scattergl`, `scaleanchor`, `layout.images`), which the scene imported whether or not a figure used it. The rest is growth in what path does reach (second axes and panels, minor ticks, the zoom box, wheel and pinch, the error box).

- **[`modules.ts`]** (`pltly/svg/modules`): `histogram`, `heatmap` (with colorscales and the colorbar), `scattergl` (its canvas), `scaleanchor` and `images`, each an object of the functions the scene calls. Apps pass the ones a figure needs in `modules` (`<SvgPlot>`, `<SvgBackend>`, `<Plot backend={SvgBackend}>`, `layoutScene`, and `figureOf`'s figure for `toImage`). It's props, not plotly's `register`: no global state, and typed. `scene.ts`, `hover.ts` and `SvgPlot.tsx` only `import type` from these files.
- **A figure that needs one it wasn't given** throws `UnsupportedFeatureError` naming the import (`heatmap traces (needs \`heatmap\` from 'pltly/svg/modules', in \`modules\`)`). With `strict: false` it's a warning, and the feature is left out; `scattergl` traces are drawn as SVG instead. Hidden traces (`visible: false`) need nothing.
- **The schema** checks `colorscale` names against a list ([`colorscale-check.ts`]), not the scales' colors, which only the `heatmap` module brings.
- **Guard**: `pnpm check-dist` fails if `SvgBackend`, `SvgPlot`, `layoutScene` or `pltly/svg/static` statically reaches any of the optional files. Negative control: an import of `histogram.js` put back into the built `scene.js` fails it, naming the chain.
- **Result**: path's imports bundle to 225.9 KB minified (86.6 KB gzip), from 247.3 (95.2): 21.5 KB saved. The heatmap / histogram glue left in `scene.ts`, `SvgPlot` and `hover.ts` is maybe 4–6 KB more.
- **Tests**: each module's absence throws, naming it; each figure needs only its own module; `strict: false` warns and leaves it out (`scattergl` as SVG); with the module the same figures draw it, and `scaleanchor` widens y to x's scale only with it. The unit tests and demo pages pass every module. `test/no-plotly` draws a heatmap through `pltly/svg/modules`.

### Gestures: the `pan` module

Dragging (pan, box zoom), wheel zoom, `touch: 'drag'`, `'scrub'`'s two-finger pan and pinch, and the double-click reset are the `pan` module ([`usePan.ts`], [`pan.ts`], [`ZoomLayer.tsx`]). Without it nothing moves the plot; hover, tap and scrub still work. That makes plotly's default box zoom opt-in, which suits apps that never wanted it (path and hbt fix every axis anyway).

- **What's reported**: only an explicit request, on an axis that could move (not `fixedrange`): `layout.dragmode` `'pan'` / `'zoom'`, `scrollZoom`, `touch: 'drag'`. plotly's implicit `'zoom'` asks for nothing, so a plain figure draws, and a drag doesn't zoom; a development build (`process.env.NODE_ENV` isn't `'production'`) notes that with `console.info`, once per page, since a plot that zoomed before `pan` was a module stops silently (`dragmode: false` drops the note). It waits for a plot with data (a loading state's empty plot is none of the app's charts), names it (its title, else its first traces), and logs its element after, which DevTools highlights. `strict` throws to the error boundary (`onError` names the import); `strict: false` warns once.
- **On every device**: `<Plot>`'s mobile layout (`dragmode: false`, `fixedrange` axes on touch-primary devices) used to hide the request, so a phone drew a chart a desktop said was missing `pan`, and someone testing on a phone never saw it. `<SvgBackend>` now leaves the mobile layout out for a plot that asks for gestures without `pan`; nothing moves it either way, and `<SvgPlot>` reports it as on a desktop. (`gestureAsks` in [`movable.ts`] is the one list of requests, for both.)
- **Zoom box shade**: plotly shades outside the box dark over a light `plot_bgcolor` and light over a dark one, and counts a transparent one as dark. Themed layouts leave both backgrounds transparent for the page to show through, so on a light page the light shade didn't show. `lightBehind` ([`ZoomLayer.tsx`]) reads the plot background, else the paper's, else the opposite of the text color.
- **Hooks**: `usePan` is a hook, so `<SvgPlot>` reads the module when it mounts; later `modules` changes don't add or remove it.
- **[`movable.ts`]**: which axes a drag or the wheel could move (`dragMode`, `dragAxes`, `zoomAxes`), and what a plot asks for (`gestureAsks`), out of `pan.ts` so `<SvgPlot>` and `<SvgBackend>` can check without importing the gestures.
- **Guard**: `check-dist` now also fails if the core reaches `pan.js`, `usePan.js`, `ZoomLayer.js` or `constraints.js`.
- **Result**: path's imports bundle to 214.2 KB minified (82.3 KB gzip), another 11.7 KB. From the 247.3 KB (95.2) before the split, 33.1 KB saved; 37.4 KB over the old pin's 176.8 remains, in code path reaches: the scene (second axes and panels, +13 KB), `SvgPlot`, ticks (minor ticks), hover, the schema and the legend, the error box.
- **Who needs it**: ctbk (`dragmode: 'pan'`, `onXRangeChange`) and awair (`dragmode: 'pan'`, `scrollZoom`, `touch: 'scrub'`). 380nwk's `'pan'` charts too, once they're on the SVG backend.
- **Tests**: unit (each request reported, named; plotly's default, `dragmode: false`, fixed axes and `'scrub'` not; `strict: false` warns; with `pan`, all draw), with negative controls (no report; the implicit `'zoom'` reported). e2e ([`svg-modules.spec.ts`]): without `pan` a drag shows no zoom box and moves nothing, with it the same drag box-zooms; `dragmode: 'pan'` without it calls `onError` naming the import and shows the error box. Negative control: the real `usePan` without the module fails the first. On a touch device (`SvgBackend.test.ts`, rendered in Node, which has no `(hover: hover)`): `dragmode: 'pan'` and `scrollZoom` without `pan` report as on a desktop (negative control: the mobile layout always applied). The zoom box's shade: `lightBehind` unit cases, and e2e dark on the light page and light under `?theme=dark` (negative control: plotly's `plot_bgcolor`-only rule).

[`movable.ts`]: ../src/svg/movable.ts
[`ZoomLayer.tsx`]: ../src/svg/ZoomLayer.tsx
[`svg-modules.spec.ts`]: ../e2e/svg-modules.spec.ts

[`modules.ts`]: ../src/svg/modules.ts
[`colorscale-check.ts`]: ../src/svg/colorscale-check.ts

[`stack.ts`]: ../src/svg/stack.ts
[`interest.ts`]: ../src/core/interest.ts
[`svg-touch-scroll.spec.ts`]: ../e2e/svg-touch-scroll.spec.ts
[`crowded-labels-and-legends.md`]: done/crowded-labels-and-legends.md
[`unified-hover-title-from-points.md`]: done/unified-hover-title-from-points.md
[`touch-scrub-and-pinch.md`]: done/touch-scrub-and-pinch.md
[`symbols.ts`]: ../src/svg/symbols.ts
[`legend-drag-click.spec.ts`]: ../e2e/legend-drag-click.spec.ts
[`plot-props.ts`]: ../src/react/plot-props.ts
[`backend-types.test.ts`]: ../src/plotly/backend-types.test.ts
[`test/no-plotly`]: ../test/no-plotly
[`pan.ts`]: ../src/svg/pan.ts
[`usePan.ts`]: ../src/svg/usePan.ts
[`x-range.ts`]: ../src/core/x-range.ts
[`useUnifiedHoverY.ts`]: ../src/react/useUnifiedHoverY.ts
[`pattern.ts`]: ../src/svg/pattern.ts
[`PatternFill.tsx`]: ../src/svg/PatternFill.tsx
[`LegendLayer.tsx`]: ../src/svg/LegendLayer.tsx
[`legend-scroll.spec.ts`]: ../e2e/legend-scroll.spec.ts
[`annotations.ts`]: ../src/svg/annotations.ts
[`core/defined.ts`]: ../src/core/defined.ts
[`AnnotationLayer.tsx`]: ../src/svg/AnnotationLayer.tsx
[`annotation-events.spec.ts`]: ../e2e/annotation-events.spec.ts
[`shapes.ts`]: ../src/svg/shapes.ts
[`axisLabels.ts`]: ../src/svg/axisLabels.ts
[`barText.ts`]: ../src/svg/barText.ts
[`text.ts`]: ../src/svg/text.ts
[`margins.ts`]: ../src/svg/margins.ts
[`hhvs-fixtures.ts`]: ../demo/src/hhvs-fixtures.ts
[`on-error-default.md`]: done/on-error-default.md
[`PlotErrorBoundary.test.tsx`]: ../src/svg/PlotErrorBoundary.test.tsx
[`PlotErrorBoundary.tsx`]: ../src/svg/PlotErrorBoundary.tsx
[`errors.ts`]: ../src/core/errors.ts
[`errors.test.ts`]: ../src/core/errors.test.ts
[`svg-on-error.spec.ts`]: ../e2e/svg-on-error.spec.ts
[`crashes-plot-polish.md`]: done/crashes-plot-polish.md
[`bar-label-coverage.md`]: done/bar-label-coverage.md
[`bar-text-above-shapes.md`]: done/bar-text-above-shapes.md
[`uniformtext-scope.md`]: done/uniformtext-scope.md
[`group-mean-lines.md`]: done/group-mean-lines.md
[`mean-picker.md`]: done/mean-picker.md
[`groupMeans.ts`]: ../src/svg/groupMeans.ts
[`stack-totals.md`]: done/stack-totals.md
[`stackTotals.ts`]: ../src/svg/stackTotals.ts
