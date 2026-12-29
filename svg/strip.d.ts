/**
 * `legend.placement: 'x'` (the `strip` module, `pltly/svg/modules`): which tier of the strip each item goes in, and
 * whether it flips (`stripTiers`). `layoutLegend` places them.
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
