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
- **Parity target — verified against stock *and* every fork build in use.** The harness's plotly is selectable: `PLOTLY_UNDER_TEST=<ESM entry>` (default: the demo's stock `plotly.js@2.35.3` basic dist). The fork's `dist/*.min.js` are classic scripts with no exports, so point it at the entry consumers actually import, `plotly.js/basic` → `<pkg>/lib/index-basic.js`. All 82 checks (54 configs + 26 `Pacific/Chatham` date re-runs + tz sanity) pass against stock 2.35.3 and against each consumer's installed fork build, all on plotly **3.3.1**: `3.3.1-dist.217af44` (path, crashes, awair), `f302eb6` (hbt, household-vehicles), `0fb4141` (tomat) and `d447632` (ctbk). A probe confirmed the loaded `Plotly.version` (`3.3.1`), so a silent fallback to stock can't fake a pass. So the tick logic is unchanged across plotly 2.35→3.3.1 and the fork's TS port, for every config covered.
- **Label encoding**: labels keep plotly's `<br>` line breaks (matches `ticktext` consumers already write, e.g. `generateDateTicks`); the renderer will split on it. An alternative is `string[][]` lines — decide when the axis component lands.
- **Quirks reproduced, not fixed**: `.2s` renders zero as `0.0` (d3-format behavior, identical in plotly). If a chart wants divergence (e.g. suppress), it goes in `EXPECTED_DIFFS` with a reason.

[`ticks.ts`]: ../src/svg/ticks.ts
[`ticks.test.ts`]: ../src/svg/ticks.test.ts
[`svg-tick-parity.spec.ts`]: ../e2e/svg-tick-parity.spec.ts

## Phase 1 progress: static cartesian renderer (slice 1)

*(2026-09-24, branch `svg`.)* First rendering piece: **static** charts (no hover, legend, or interaction) at structured parity with plotly.

### What landed

- **`layoutScene(data, layout, { width, height, strict? }) → Scene`** ([`scene.ts`]): pure layout pass, no DOM/React. `Scene` is plain data: plot area, per-axis range + ticks (value, pixel position, raw label, label anchor point / `text-anchor` / lines), tick-mark / gridline / zeroline / axis-line segments with stroke color + width, axis titles, bar rects (per trace, with fills and outline), scatter polylines (split at gaps) and marker centers/radius/color. Colors are resolved; ones the layout leaves unset are `var(--pltly-*, <plotly default>)` (`THEME_VARS`: paper/plot bg, text, grid, line, zeroline), explicit layout colors win.
- **`<SvgPlot data layout width? height? strict? />`** ([`SvgPlot.tsx`]) renders a `Scene` 1:1 as plain SVG (also exported: `SceneSvg`). Size: props → `layout.width/height` → container via `ResizeObserver` (height falls back to plotly's 450). Multi-line labels/titles become `<tspan>`s with plotly's `x`/`y`/`dy = i·1.3em` scheme. Marks are clipped to the plot area.
- **Schema + validation** ([`schema.ts`]): the supported attribute paths are explicit spec trees (`SCATTER_SPEC`, `BAR_SPEC`, `LAYOUT_SPEC`, incl. allowed values). Anything else throws `UnsupportedFeatureError` naming the path (`bar.textposition`, `scatter.line.shape`, `layout.xaxis.type (value "log")`, `heatmap (trace type)`); `strict={false}` warns and ignores. Non-visual attributes consumers already pass (hover, `name`, `legendgroup`, `fixedrange`, `uirevision`, …) are listed as `IGNORED`.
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
| `set_convert.ts`, `subroutines.ts#lsInner`, `axes.ts` (`drawOne`, `clipEnds`, `makeTickPath`, `makeLabelFns`, `positionLabels`' multi-line shift, `drawGrid`, `shouldShowZeroLine`/`anyCounterAxLineAtZero`, `drawTitle`), `bar/plot.ts` pixel snapping, `drawing#dashStyle`/`crispRound` | pixel layout | in `scene.ts` |

Sizes: `scene.ts` ~640 code lines (of 815), `schema.ts` ~230, `SvgPlot.tsx` ~150, `autorange.ts` ~170, `bars.ts` ~280, `color.ts` ~80. `pltly/svg` bundled (esbuild, minified, React external, incl. `d3-format`/`d3-time-format`): **48.7 KB min / 19.1 KB gz**, vs plotly-basic's ~1 MB min / ~270 KB gz. No new dependencies (no `d3-scale`/`d3-shape`: value→pixel is plotly's two-line `setScale`/`l2p`, which also gives the exact rounding; paths are `<polyline>`/`<rect>`).

### Scope flags / decisions

- **Legend**: not rendered. plotly shows one when `showlegend: true` or by default with ≥2 legend-eligible traces, and it can push the right margin, so both cases throw `UnsupportedFeatureError: layout.showlegend` (warn with `strict={false}`). Every existing consumer chart will therefore need `showlegend:false` or `strict={false}` until the legend slice lands.
- **Tick-label auto-rotation** (`tickangle` default `'auto'`: plotly rotates x labels 30°/90° when they'd overlap, measured with real text) is not modeled; `tickangle` is rejected. Configs avoid overlapping labels. Same for title placement: we use `drawTitle`'s formula, *without* `Titles.draw`'s measured label-avoidance nudge; titles matched exactly in all configs here, but crowded labels could diverge.
- **`automargin`** rejected (only `false` accepted); margins are explicit or plotly's defaults.
- **Axis `type` autodetection** is simplified (all-numeric → linear, all-date-strings → date, else throws as category). Explicit `type` recommended.
- **Scatter line simplification** isn't reproduced (we keep every point); visually identical within plotly's own tolerance, and the harness compares at the calcdata level for exactly this reason.
- **Not covered**: `base`, `offsetgroup`/`alignmentgroup`, `barnorm`, bar text, `cornerradius`, `marker.size` arrays (bubbles), marker symbols/lines/opacity, `line.shape`, `fill`, `zorder`, `autorange: 'reversed'`, ticks `inside`, `tickangle`, `yaxis2`, category/log axes, named CSS colors in computations (a default grid color needs hex/rgb/hsl `color` + backgrounds; named colors elsewhere pass through).
- The default grid color is only themeable (a CSS var) when the background is plotly's white; a custom `plot_bgcolor` makes it a concrete mixed color, as plotly computes it.
- Test files under `src/` are emitted to `dist/` by `tsc` (pre-existing for all subpackages; now also `SvgPlot.test.js`). Vitest now also picks up `*.test.tsx`.

[`scene.ts`]: ../src/svg/scene.ts
[`SvgPlot.tsx`]: ../src/svg/SvgPlot.tsx
[`schema.ts`]: ../src/svg/schema.ts
[`autorange.ts`]: ../src/svg/autorange.ts
[`bars.ts`]: ../src/svg/bars.ts
[`svg-scene-parity.spec.ts`]: ../e2e/svg-scene-parity.spec.ts
[`svg-compare.ts`]: ../demo/src/svg-compare.ts
