# `pltly/controls`: reusable plot controls

**Superseded (2026-12-26): built in tk (`~/c/hccs/tk`), not pltly.** `tk-multi-select` (this spec's `MultiSelect`, with path's, ctbk's and hbt's changes; path uses it) and `tk-toggle` (the `Seg`) are built there, and tk's `specs/initial.md` says they replace this spec. pltly's plot toggles ([`plot-kit.md`](../plot-kit.md)) wrap `tk-toggle`. The rest of this spec is as it stood when put on hold:

**On hold (2026-12-19): the home is under review; don't implement in pltly yet.** None of these controls is plot-specific, and a general toolkit repo of reusable packages (UI, pipelines, IaC) is being planned from njt (`~/c/hccs/njt/specs/harmonize-pipelines.md`; `hudcostreets`, proposed name `data-tools`). The split: `MultiSelect` and `Seg` in its `ui` package; the codec as `codesParam` options in use-prms (`~/c/js/use-prms/specs/codes-param-default-groups.md`); pltly's plot toggles ([`plot-kit.md`](../plot-kit.md)) built on `ui`'s `Seg`.

Status: requested (2026-09-27) from the ctbk.dev session; the user approved `pltly/controls` as the home for reusable multi-select and related plot controls.

## Why

Several dashboards hand-roll the same plot-config widgets:

- **path** (`~/c/hccs/path/www/src/MultiSelect.tsx`, generalized from its `StationDropdown` on 2026-12-19 to this spec's API, so it's the reference implementation): a `<details>` multi-select with tri-state group checkboxes, color swatches, a "Select All" row, per-item "only" (solo) links, and optional per-item links. Five pickers use it: stations (rides and hourly plots, with Lines and Regions sections), crossings and vehicle types (`BridgeTunnel.tsx`), and day types (`DayTypeDropdown.tsx`, Weekend nested over Saturday and Sunday). `e2e/multi-select.spec.ts` there covers its behavior.
- **ctbk** (`~/c/hccs/ctbk/www`): a segmented radio toggle (`Seg` in `src/pages/MergeReview.tsx`), and (in progress, branch `sp-stats`) a day-of-week multi-select with Weekdays/Weekend groups for the station page's by-hour chart. ctbk is starting from a local port of path's dropdown (`www/src/components/MultiSelect.tsx`) and will switch to `pltly/controls` once it's published.

- **hbt** (`~/c/hccs/hbt/www`, added 2026-12-17): `src/components/FilterDropdown.tsx` is another local port of path's dropdown, used for the room-per-rider chart's Sectors and Modes filters on `/history`. Its `Toggle.tsx` is a `Seg` with per-option hover tooltips (`@floating-ui`). `sectorsParam` in `src/components/CrowdingChart.tsx` is a `setParam` whose default (4 of 6 sectors) isn't "all".

All three consumers already depend on pltly, so the controls live next to the plots they configure instead of in a new package.

### Why not a framework's tree-select

Ant Design's `TreeSelect` (`treeCheckable`), MUI X's `RichTreeView` (checkbox selection with `selectionPropagation`) and PrimeReact's `TreeSelect` cover a strict tree: each item under one parent. These pickers' groups overlap (Grove Street is on two lines and in a region), so they're a set of groups, not a tree; and the "only" links, swatches and URL codecs below aren't in any of them. A tree is the special case, served by `nestedGroups`.

### Packaging

`pltly/controls` stays a subpath of pltly, with no plotly.js import, so apps that use it pay nothing for the plots. Make `plotly.js` an optional peer (`peerDependenciesMeta: { "plotly.js": { optional: true } }`) so an app without plots (a paginated table's row filters, say) can install pltly for its controls without a missing-peer warning; [`svg-backend.md`](../svg-backend.md) needs it optional anyway. Split it into a workspace package of its own only if a consumer ever needs to version the controls apart from the plots.

## Scope

A new entry point `pltly/controls` (`src/controls/`, added to `package.json` `exports` beside `./react` etc.). React only, no plotly.js dependency, no router dependency.

### `MultiSelect<T extends string>`

Generalizes path's `StationDropdown`, as path's `src/MultiSelect.tsx` now does:

```ts
interface Item<T> { value: T; label?: string; color?: string; href?: string }
interface Group<T> { label: string; values: readonly T[]; color?: string }

interface MultiSelectProps<T> {
  items: readonly Item<T>[]
  selected: readonly T[]
  onChange: (next: T[]) => void
  /** Plural noun: the summary's "All Stations", "No Stations", "3 Stations"; the item list's heading, under group
   *  sections. */
  label: string
  /** Group sections rendered above the items, each with a heading. Groups may overlap. */
  groupSections?: readonly { heading: string; groups: readonly Group<T>[] }[]
  /** Groups shown in the item list itself: each one's checkbox where its first member would be, its members indented
   *  under it (Weekend over Saturday and Sunday). For groups that partition some items. */
  nestedGroups?: readonly Group<T>[]
  /** Summary override, e.g. "Weekdays" when exactly a named group is selected. */
  summary?: (selected: readonly T[]) => string | undefined
  disabled?: boolean
  /** Render an item's link (lets the app use its router's `Link`); default `<a>`. */
  renderLink?: (item: Item<T>) => ReactNode
  className?: string
}
```

Changes from the first draft, from path's five pickers: a plain plural `label` instead of `noun: { one, many }` (the one-item summary is that item's label, so `one` was never shown); `nestedGroups`, new; `hideSingletonGroupItems` dropped (no consumer has a one-item group; add it back if ctbk's port needs it).

Behavior to keep from path:
- A `<details>/<summary>` dropdown that closes on an outside click.
- A tri-state group checkbox (`indeterminate` when partially selected); toggling a group adds or removes all of its values.
- "only" solo links on groups and items; clicking a swatch also solos.
- "Select All" / "Deselect All".
- The item list's heading only when group sections precede it; alone, it repeats the summary.
- Summary text: all, none, a single item's label, or a count.

Improvements over path:
- **Keyboard support:** Escape closes the dropdown, and focus stays visible.
- **Theming via CSS variables** instead of path's global `.station-dropdown` SCSS. Match `THEME_VARS` conventions from the `svg` branch if they're settled.
- **No project imports** (path's `MultiSelect.tsx` already has none; its `station-dropdown` / `station-list` class names are the last station-specific trace).
- **Flip near the viewport edge** (from hbt's port): position the list with `@floating-ui` (`flip`, `shift`), so controls at the foot of a page open upward. Pass elements through `useFloating({ elements })` held in state: `ref={refs.setFloating}` trips eslint's `react-hooks/refs` rule.
- **Never empty** (from hbt's port, optional): where an empty selection means "all", lock the last checked row and make "Select All" a one-way reset, so the UI can't produce a selection that silently means its opposite.

### `Seg<T extends string>`

A segmented single-select (radio group), from ctbk's `MergeReview.tsx`:

```ts
interface SegProps<T> { label: string; options: readonly (readonly [T, string])[]; value: T; set: (v: T) => void; size?: 'sm' | 'md' }
```

`role="radiogroup"` / `role="radio"` / `aria-checked`, and arrow-key navigation.

### `use-prms` codecs (optional peer dependency on `use-prms`)

- `setParam<T>(all, codes, default, { groups })`: a set-of-enums `Param<T[]>` with single-char codes, omitting the default. This generalizes path's `dayTypesParam` (`src/dayTypes.ts`), including its group code: `e` stands for Saturday + Sunday, written whenever both are selected and read back as both. That kept older links working when path's single Weekend became two day types (an old `?d=weh` still means weekday, weekend and holiday), and shortens the param.
- `DOW` helpers: `DOWS = ['mon',…,'sun']`, `WEEKDAYS`, `WEEKEND`, and `dowParam` (codes `m t w r f s u`, default all).

## Non-goals

- MUI replacements beyond `Seg` (path's other `ToggleButtonGroup`s can migrate later).
- Anything that renders plots.

## Validation

- Vitest plus Testing Library for group tri-state, solo, select-all and the summary text, and a codec round-trip for `setParam` / `dowParam`.
- A demo page under `demo/` beside the `svg` demos.
- Downstream: path swaps its local `src/MultiSelect.tsx` for `pltly/controls` (an import change; its e2e selectors use the `.station-dropdown` class, which moves to pltly's own). ctbk swaps its local `MultiSelect` / `Seg` ports.

## Consumers to notify when published

- ctbk (`www/src/components/MultiSelect.tsx`, `Seg` in `MergeReview.tsx` and the station page's by-hour panel).
- path (`src/MultiSelect.tsx`, `src/DayTypeDropdown.tsx`, `src/dayTypes.ts`).
- hbt (`www/src/components/FilterDropdown.tsx` + `.scss`, `Toggle.tsx`, `sectorsParam` in `CrowdingChart.tsx`).
