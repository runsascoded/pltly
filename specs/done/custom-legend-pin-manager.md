# Custom-legend pin manager + flush adjacency

Pltly exposes a custom-legend primitive (`<LegendItem>` + `<LegendRow>`) for
plots that can't use (or don't want) Plotly's native legend. Consumers are
currently left to own hover/pin state themselves, which keeps repeating the
same bugs:

1. **Re-click doesn't unpin**. Click a pinned item → consumer sets
   `pinnedType = null`, but the user's pointer is still over the item, so
   `hoverType` immediately re-solos it → user sees no visual change.
   Already fixed once in Plotly-native-legend land via
   `usePinnedLegend`'s `suppressRef`; custom-legend consumers still have
   to re-invent it.
2. **Hover flickers across item boundaries**. Any gap between items (flex
   `gap`, margin, whitespace) means moving the pointer from item A to item
   B briefly crosses "no item", firing a mouse-out/fade-in/fade-out cycle
   that flashes the full plot.

Both should be handled by pltly so consumers get correct behavior by
default.

## Proposed API

### `useLegendPin<T extends string>(items)`

A low-overhead hook for custom-legend consumers. Owns hover + pin state,
returns per-item props that can be spread onto `<LegendItem>`.

```ts
const { activeItem, pinnedItem, getItemProps, clear } = useLegendPin<Type>(items)

// then per-item:
<LegendItem
    label={type}
    color={COLORS[type]}
    {...getItemProps(type)}
/>
```

`getItemProps(name)` returns:

```ts
{
    active: boolean   // pinned OR (hovered && !suppressed)
    faded: boolean    // some other item is active AND this isn't it
    pinned: boolean
    onMouseEnter: () => void
    onMouseLeave: () => void
    onClick: () => void
}
```

Internally:

- Click toggles pin. When the currently-pinned item is re-clicked, set a
  `suppressRef` for that item — its hover state is ignored until pointer
  truly leaves.
- Hover-enter on a different item clears the suppress ref.
- Hover-leave clears the suppress ref.
- `clear()` force-unpins (for outside-click handlers / reset-all contexts).
- `activeItem` / `pinnedItem` are exposed as the effective name for
  downstream consumers (to e.g. fade traces in a `useMemo`).

### `LegendRow` / `LegendItem` flush-adjacency

By default, adjacent `<LegendItem>`s should sit flush against each other
(no gap) so crossing the boundary fires `mouseleave(A)` + `mouseenter(B)`
back-to-back without an intermediate "no item" moment.

Changes:

- `LegendRow`'s `center` slot (the only one that stacks legend items) sets
  `gap: 0` by default. Consumers can opt into a gap via a `gap` prop if
  they want visual separation, but the default is tight.
- `LegendItem`'s `baseStyle` already has `padding: 0 0.4em` — that padding
  provides visual separation *inside* each item without leaving an
  inter-item dead zone. Good; keep it.
- Consumers that render `<LegendItem>` outside a `LegendRow` should place
  them in an inline-flex container with `gap: 0`.

## Migration

- No breaking changes. Consumers that don't adopt `useLegendPin` keep
  working.
- `LegendRow` adds a `gap?: number | string` prop (default `0`). Consumers
  that relied on the implicit wrap-gap would need to set `gap="0.25em"`.
  Grep existing usages: `FatalitiesPerYearPlot`, `HomicidesComparisonPlot`.

## Implementation sketch

```ts
export function useLegendPin<T extends string>(items: readonly T[]) {
    const [hovered, setHovered] = useState<T | null>(null)
    const [pinned, setPinned] = useState<T | null>(null)
    const suppressRef = useRef<T | null>(null)

    const effectiveHover = hovered && hovered === suppressRef.current ? null : hovered
    const activeItem = pinned ?? effectiveHover
    const pinnedItem = pinned

    const getItemProps = useCallback((name: T) => ({
        active: activeItem === name,
        faded: activeItem !== null && activeItem !== name,
        pinned: pinned === name,
        onMouseEnter: () => {
            if (suppressRef.current && suppressRef.current !== name) suppressRef.current = null
            setHovered(name)
        },
        onMouseLeave: () => {
            suppressRef.current = null
            setHovered(prev => prev === name ? null : prev)
        },
        onClick: () => {
            setPinned(prev => {
                if (prev === name) {
                    suppressRef.current = name
                    return null
                }
                suppressRef.current = null
                return name
            })
        },
    }), [activeItem, pinned])

    const clear = useCallback(() => {
        suppressRef.current = null
        setPinned(null)
    }, [])

    return { activeItem, pinnedItem, getItemProps, clear, hovered: effectiveHover }
}
```

Generic over `T` so consumers keep their narrow item types (`'Cyclists' |
'Drivers' | ...`) instead of downcasting to `string`.

## Test plan

- Unit: click-to-pin, re-click-to-unpin, switch-pin-by-clicking-other,
  hover-solo, hover-leave clears solo, outside clear() unpins.
- Regression: after unpin-by-re-click while hovering same item, component
  reports `activeItem === null` (not the hovered item). This is the bug
  that motivated the hook.
- `LegendRow` gap default: 0. Hovering across two adjacent items never
  produces a `mouseleave` without a same-tick `mouseenter` on the next.

## Implementation notes

- `useLegendPin<T>` (`src/react/useLegendPin.ts`): generic hook matching
  the spec's implementation sketch. Returns `useMemo`-wrapped object with
  `activeItem`, `pinnedItem`, `hovered`, `getItemProps`, `clear`.
- `LegendRow`: added `gap` prop (default 0). In wide mode, center content
  now wrapped in an `inline-flex` container (was bare `{center}`). Gap
  applied to both wide and narrow center containers.
- Both exported from `pltly/react`.
