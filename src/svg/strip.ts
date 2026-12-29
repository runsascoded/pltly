/**
 * `legend.placement: 'x'` (the `strip` module, `pltly/svg/modules`): which tier of the strip each item goes in, and
 * whether it flips (`stripTiers`). `layoutLegend` places them.
 */
import type { PoleGeometry } from './legend'

const { max, min } = Math

/** px between an item's pole and an item it passes */
const POLE_CLEAR = 2

/** An item in the strip: its box (`left`–`right`), what's drawn of it (`drawn`: nothing outside), its pole's x (`null`:
 *  none), its tier (0: nearest the plot), and whether it's `flip`ped (its text first, its symbol after, the pole at the
 *  symbol's right end) */
export interface StripSlot {
  left: number
  right: number
  drawn: [number, number]
  pole: number | null
  poleTop: number
  poleColor: string
  tier: number
  flip: boolean
}

/** Items with an x up to which every choice of flips is tried (2ⁿ layouts); past it, each split (n + 1): those left of
 *  it unflipped, the rest flipped */
const STRIP_SEARCH = 8

export type StripItem = { width: number, x: number | null, pole: PoleGeometry }
export type StripBounds = { lo: number, hi: number, gap: number, start: number, fromRight: boolean }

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
export function stripTiers(items: readonly StripItem[], b: StripBounds, prior?: readonly ({ tier: number, flip: boolean } | undefined)[]): StripSlot[] {
  const placed = items.map((it, i) => ({ it, i })).filter(({ it }) => it.x !== null)
  const n = placed.length
  const rank = placed.map(({ it }) => it.x!).sort((p, q) => p - q)
  const choices = n <= STRIP_SEARCH
    ? Array.from({ length: 2 ** n }, (_, mask) => placed.map((_, k) => !!(mask >> k & 1)))
    : Array.from({ length: n + 1 }, (_, split) => placed.map(({ it }) => split < n && it.x! >= rank[split]))
  let best: { slots: (StripSlot & { i: number })[], score: [number, number, number] } | null = null
  for (const flips of choices) {
    const r = stripGreedy(placed, flips, b)
    const score: [number, number, number] = [r.crossings, max(0, ...r.slots.map(s => s.tier + 1)), flips.filter(Boolean).length]
    if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && (score[1] < best.score[1] || (score[1] === best.score[1] && score[2] < best.score[2])))) {
      best = { slots: r.slots, score }
    }
  }
  const kept = best && prior && stripKept(placed, placed.map(({ i }) => prior[i]), b)
  const slots = kept && kept.crossings <= best!.score[0] && max(0, ...kept.slots.map(s => s.tier + 1)) <= best!.score[1] ? kept.slots : best?.slots ?? []
  const free = stripFree(slots, b.gap)
  items.forEach((it, i) => {
    if (it.x !== null) return
    const w = it.width
    for (let k = 0; ; k++) {
      let left = max(b.lo, min(b.fromRight ? b.start - w : b.start, b.hi - w))
      const put = () => slots.push({ i, left, right: left + w, drawn: [left, left + w], pole: null, poleTop: 0, poleColor: '', tier: k, flip: false })
      // (a tier with nothing in or above it takes it as is)
      if (k >= max(0, ...slots.map(s => s.tier + 1))) return put()
      for (let guard = 0; guard <= 2 * slots.length + 1 && left >= b.lo - 0.5 && left + w <= b.hi + 0.5; guard++) {
        const item = free.overlaps(left, left + w, k)
        const pole = free.poleThrough([left, left + w], k)?.pole ?? null
        if (!item && pole === null) return put()
        left = b.fromRight
          ? min(item ? item.left - b.gap : Infinity, pole !== null ? pole - POLE_CLEAR - 1 : Infinity) - w
          : max(item ? item.right + b.gap : -Infinity, pole !== null ? pole + POLE_CLEAR + 1 : -Infinity)
      }
    }
  })
  return slots.sort((p, q) => p.i - q.i).map(({ i: _, ...s }) => s)
}

/** What a tier has room for, among `slots` */
function stripFree(slots: readonly StripSlot[], gap: number) {
  return {
    /** (a) An item in tier `k` within `gap` of `left`–`right` */
    overlaps: (left: number, right: number, k: number) => slots.find(s => s.tier === k && left < s.right + gap && right > s.left - gap),
    /** (b) A pole from above tier `k` through `drawn` */
    poleThrough: ([d0, d1]: [number, number], k: number) =>
      slots.find(s => s.tier > k && s.pole !== null && s.pole >= d0 - POLE_CLEAR && s.pole <= d1 + POLE_CLEAR),
    /** (c) Whether a pole at `x` from tier `k` passes nothing drawn below it */
    clearBelow: (x: number, k: number) => slots.every(s => s.tier >= k || x < s.drawn[0] - POLE_CLEAR || x > s.drawn[1] + POLE_CLEAR),
  }
}

/** An item standing over its x (flipped or not): its box, what's drawn of it, and whether its pole misses its symbol
 *  (moved in from an end: a crossing) */
function stripBox(it: StripItem, flip: boolean, b: StripBounds) {
  const x = it.x!
  const w = it.width
  const g = it.pole
  // (unflipped, the pole `at` from the left; flipped, as far from the right)
  const left = max(b.lo, min(flip ? x + g.at - w : x - g.at, b.hi - w))
  const right = left + w
  const drawn: [number, number] = flip ? [left, right - g.drawn] : [left + g.drawn, right]
  const [s0, s1] = flip ? [right - g.end, right - g.drawn] : [left + g.drawn, left + g.end]
  return { left, right, drawn, miss: x < s0 - 0.5 || x > s1 + 0.5 }
}

/** The items with an x at the tiers and flips they had (`prior`; empty tiers closed up), if every one has them and
 *  they give a layout with (a); and its crossings, as the search counts them (each item whose pole misses its symbol,
 *  and each whose pole passes through an item below: (b) and (c)) */
function stripKept(placed: readonly { it: StripItem, i: number }[], prior: readonly ({ tier: number, flip: boolean } | undefined)[], b: StripBounds) {
  if (prior.some(p => p === undefined)) return null
  // (a tier left empty, by an item gone, closes up)
  const used = [...new Set(prior.map(p => p!.tier))].sort((p, q) => p - q)
  const slots = placed.map(({ it, i }, k): StripSlot & { i: number, miss: boolean } => {
    const { tier, flip } = prior[k]!
    return { i, ...stripBox(it, flip, b), pole: it.x!, poleTop: it.pole.top, poleColor: it.pole.color, tier: used.indexOf(tier), flip }
  })
  const through = (s: StripSlot, o: StripSlot) => o.pole! >= s.drawn[0] - POLE_CLEAR && o.pole! <= s.drawn[1] + POLE_CLEAR
  let crossings = 0
  for (const s of slots) {
    // (a)
    if (slots.some(o => o !== s && o.tier === s.tier && s.left < o.right + b.gap && s.right > o.left - b.gap)) return null
    if (s.miss) crossings++
    // ((b) and (c): its pole through an item below it)
    if (slots.some(o => o.tier < s.tier && through(o, s))) crossings++
  }
  return { slots: slots.map(({ miss: _, ...s }) => s), crossings }
}

/** The items with an x, flipped as `flips` says: unflipped right to left, then flipped left to right, each in the
 *  lowest tier with (a), (b) and (c), else (a crossing) with (a) and (b) */
function stripGreedy(placed: readonly { it: StripItem, i: number }[], flips: readonly boolean[], b: StripBounds) {
  const slots: (StripSlot & { i: number })[] = []
  const free = stripFree(slots, b.gap)
  let crossings = 0
  const order = placed.map((p, k) => ({ ...p, flip: flips[k] }))
    .sort((p, q) => Number(p.flip) - Number(q.flip) || (p.flip ? p.it.x! - q.it.x! : q.it.x! - p.it.x!) || p.i - q.i)
  for (const { it, i, flip } of order) {
    const x = it.x!
    // (moved in from an end, its pole may miss its symbol)
    const { left, right, drawn, miss } = stripBox(it, flip, b)
    if (miss) crossings++
    const ks = Array.from({ length: max(0, ...slots.map(s => s.tier + 1)) + 1 }, (_, k) => k)
    const fits = (k: number) => !free.overlaps(left, right, k) && !free.poleThrough(drawn, k)
    let tier = ks.find(k => fits(k) && free.clearBelow(x, k))
    if (tier === undefined) {
      crossings++
      tier = ks.find(fits)!
    }
    slots.push({ i, left, right, drawn, pole: x, poleTop: it.pole.top, poleColor: it.pole.color, tier, flip })
  }
  return { slots, crossings }
}
