/**
 * `legend.placement: 'x'` (the `strip` module, `pltly/svg/modules`): which tier of the strip each item goes in, and
 * whether it flips (`stripTiers`); or, with `legend.poles: 'bent'`, which row, where in it, and the lane its pole runs
 * across to its x in (`stripBent`). `layoutLegend` places them.
 */
import type { PoleGeometry } from './legend.js';
/** An item in the strip: its box (`left`–`right`), what's drawn of it (`drawn`: nothing outside), its pole's x (`null`:
 *  none), its tier (0: nearest the plot), and whether it's `flip`ped (its text first, its symbol after, the pole at the
 *  symbol's right end) */
export interface StripSlot {
    left: number;
    right: number;
    drawn: [number, number];
    pole: number | null;
    poleTop: number;
    poleColor: string;
    tier: number;
    flip: boolean;
    /** `legend.poles: 'bent'`: the pole, from the item (`pole`), runs down to `y` (px below the top of the band of lanes
     *  over the plot), across to `to` (its x), then down */
    bend?: {
        y: number;
        to: number;
    };
}
export type StripItem = {
    width: number;
    x: number | null;
    pole: PoleGeometry;
};
export type StripBounds = {
    lo: number;
    hi: number;
    gap: number;
    start: number;
    fromRight: boolean;
};
/**
 * `legend.placement: 'x'`: each item's tier and box, in `items`' order.
 *
 * An item with an x stands over it, its symbol's left end at it (or, flipped, its right end), its pole down from
 * there. Each goes in the lowest tier where (a) it overlaps no item (within `gap`), (b) no pole from a higher tier
 * passes through what's drawn of it, and (c) its own pole passes through nothing drawn below it; where no tier has
 * all three (a crossing), the lowest with (a) and (b). Unflipped items go right to left, then flipped ones left to
 * right: each drawn from its pole away from those placed, the poles placed later clear them, so crossings come only
 * where items meet head on, or where one doesn't fit and moves to.
 *
 * An item that doesn't fit on its side of its x moves in from the end; where its pole then misses its symbol (through
 * its text, or off its end), that's a crossing too.
 *
 * Which items flip: with up to `STRIP_SEARCH` items, every choice; with more, each split, those left of it unflipped
 * and the rest flipped. The layout kept has the fewest crossings, then tiers, then flips. Items without an x then go
 * from `start` (or, `fromRight`, up to it), each in the lowest tier where (a) and (b) leave room.
 *
 * `prior`: each item's tier and flip in the last layout. Where every item with an x has one, and they still give a
 * layout with (a) (an empty tier closed up), with no more crossings or tiers than the search's, it stands: an x that
 * moves a little doesn't swap items' tiers.
 */
export declare function stripTiers(items: readonly StripItem[], b: StripBounds, prior?: readonly ({
    tier: number;
    flip: boolean;
} | undefined)[]): StripSlot[];
/**
 * `legend.poles: 'bent'`: the items in rows, each pole running from its item across a band over the plot, in a lane,
 * to its x. Slots in `items`' order, how many rows (`tier` 0: nearest the plot), and the band's height (px).
 *
 * Rows: with up to `ROW_SEARCH` ways to put the items with an x in rows, each (no row empty); past it, they take
 * turns, in the order of their x's, the first in the row nearest the plot. Rows are placed from the plot up: each item
 * as near standing over its x as it goes, in order, apart from the others in its row by `gap`, its pole clear of
 * what's drawn in the rows below it. Items without an x then go from `start`, as with straight poles.
 * Where an item below is in the way, the pole drops past its far end from its pole (or, tried too, the nearer end), so
 * its run back to its x doesn't cross that pole. Items from some x on can flip (their text before their x, their pole
 * at their right end), as with straight poles.
 *
 * Lanes: a pole that doesn't stand over its x runs across the band to it. Its lane is below those of the poles that
 * drop into the band within its run (so it doesn't cross them), and above those that leave it there; where those ask
 * for both (a run within another's, a pole straight down through one, or runs that meet going opposite ways), a
 * crossing. Poles whose runs are apart share a lane.
 *
 * Of the row counts, flips and ends tried, where each row fits between `lo` and `hi`, and the straight poles' layout
 * (`stripTiers`, with no crossings: no runs at all): the fewest crossings, then the least height (`rowH` a row,
 * `LANE_GAP` a lane, at least `minLanes` of them; any height up to `held` counts as `held`), then the shortest runs.
 * With none, an item to a row, past `hi` if need be.
 *
 * `prior`: each item's row and flip in the last layout. Where every item with an x has one, and they still give a
 * layout (an empty row closed up) with no more crossings or height than the search's, it stands: a pan, moving every
 * x, doesn't rearrange the rows.
 *
 * `held` (px): the strip's height so far (its rows and band). Layouts within it are as good as each other's height
 * (it stays: the plot doesn't move), so the last rows stand while they fit in it, and where they don't but others do,
 * those are taken.
 */
export declare function stripBent(items: readonly StripItem[], b: StripBounds, rowH: number, prior?: readonly ({
    tier: number;
    flip: boolean;
} | undefined)[], held?: number, minLanes?: number): {
    slots: StripSlot[];
    rows: number;
    band: number;
};
