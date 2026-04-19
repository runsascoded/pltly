# Fix: pinned legend activeItem drops to null on mouseout

## Bug

In `usePinnedLegend`, when a legend item is pinned (clicked) and the mouse
leaves the legend area, `activeItem` goes null. This causes downstream
consumers (e.g. BridgeTunnel's rolling avg line) to lose their pinned state.

## Root cause

`usePinnedLegend.js` line 94:

```js
if (stripHover && legend.hoveredItem) {
```

When pinned + mouseout: `stripHover=true` (because `pinnedRef.current` is set)
but `legend.hoveredItem=null` (mouse left). The condition fails, falls through
to `return legend` which has `activeItem: null`.

## Fix

When `pinnedRef.current` is set, always return pinned state regardless of hover:

```js
if (pinnedRef.current) {
    const pinnedName = nameMap?.[pinnedRef.current] ?? pinnedRef.current;
    const noHoverFaded = (traceName) => {
        if (legend.isAllSelected) return false;
        const item = reverseNameMap ? reverseNameMap[traceName] : traceName;
        return item ? !selectedItems.includes(item) : !selectedItems.includes(traceName);
    };
    return {
        ...legend,
        activeItem: pinnedName,
        isFaded: noHoverFaded,
    };
}
if (suppressRef.current && suppressRef.current === legend.hoveredItem) {
    // suppress hover on just-unsoloed trace (existing logic)
    ...
}
return legend;
```

## Also

Consider a `linkedTraces` or `traceGroup` API so secondary traces (like
"12mo avg") can be associated with a legend item and get the same
solo/fade treatment automatically. Currently consumers must manually check
`legend.activeItem` and conditionally style these traces.

## Implementation notes

Split the single `if (stripHover && legend.hoveredItem)` into two
separate branches:
1. `if (pinnedRef.current)` — always returns pinned state with
   `activeItem: pinnedName`, regardless of hover
2. `if (suppressRef.current && ... === legend.hoveredItem)` — suppress
   hover on just-unpinned trace (prevents highlight flash before mouseout)
