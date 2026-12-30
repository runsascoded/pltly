/**
 * `legend.placement: 'x'` (the `strip` module, `pltly/svg/modules`): which tier of the strip each item goes in, and
 * whether it flips (`stripTiers`); or, with `legend.poles: 'bent'`, which row, where in it, and the lane its pole runs
 * across to its x in (`stripBent`). `layoutLegend` places them.
 */
import type { PoleGeometry } from './legend'

const { abs, max, min } = Math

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
  /** `legend.poles: 'bent'`: the pole, from the item (`pole`), runs down to `y` (px below the top of the band of lanes
   *  over the plot), across to `to` (its x), then down */
  bend?: { y: number, to: number }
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
  return stripLoose(slots, items, b).sort((p, q) => p.i - q.i).map(({ i: _, ...s }) => s)
}

/** `slots` with the items without an x (`items`' others) added, from `start` (or, `fromRight`, up to it), each in the
 *  lowest tier where (a) and (b) leave room */
function stripLoose<S extends StripSlot & { i: number }>(slots: S[], items: readonly StripItem[], b: StripBounds): (S | StripSlot & { i: number })[] {
  const out: (S | StripSlot & { i: number })[] = [...slots]
  const free = stripFree(out, b.gap)
  items.forEach((it, i) => {
    if (it.x !== null) return
    const w = it.width
    for (let k = 0; ; k++) {
      let left = max(b.lo, min(b.fromRight ? b.start - w : b.start, b.hi - w))
      const put = () => out.push({ i, left, right: left + w, drawn: [left, left + w], pole: null, poleTop: 0, poleColor: '', tier: k, flip: false })
      // (a tier with nothing in or above it takes it as is)
      if (k >= max(0, ...out.map(s => s.tier + 1))) return put()
      for (let guard = 0; guard <= 2 * out.length + 1 && left >= b.lo - 0.5 && left + w <= b.hi + 0.5; guard++) {
        const item = free.overlaps(left, left + w, k)
        const pole = free.poleThrough([left, left + w], k)?.pole ?? null
        if (!item && pole === null) return put()
        left = b.fromRight
          ? min(item ? item.left - b.gap : Infinity, pole !== null ? pole - POLE_CLEAR - 1 : Infinity) - w
          : max(item ? item.right + b.gap : -Infinity, pole !== null ? pole + POLE_CLEAR + 1 : -Infinity)
      }
    }
  })
  return out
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

/** px between the lanes bent poles run across in (`legend.poles: 'bent'`) */
const LANE_GAP = 4
/** px between bent poles' runs that share a lane */
const LANE_CLEAR = 3
/** Bent poles up to which every order of their lanes is weighed (over subsets: 2ⁿ·n²); past it, each goes in where it
 *  crosses fewest */
const LANE_SEARCH = 10
/** Ways of putting items in rows up to which every one is tried (rowsⁿ); past it, they take turns */
const ROW_SEARCH = 512

type Entry = { it: StripItem, i: number, flip: boolean, want: number }
/** A slot as `stripBent` works on it: its item's index and x */
type BentSlot = StripSlot & { i: number, x: number | null }
/** What's drawn of an item in a row below (with `POLE_CLEAR` each side), and which end its pole is at */
type Block = { lo: number, hi: number, poleAt: 'left' | 'right' }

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
export function stripBent(items: readonly StripItem[], b: StripBounds, rowH: number, prior?: readonly ({ tier: number, flip: boolean } | undefined)[], held = 0, minLanes = 0): { slots: StripSlot[], rows: number, band: number } {
  const poled = items.map((it, i) => ({ it, i })).filter(({ it }) => it.x !== null).sort((p, q) => p.it.x! - q.it.x! || p.i - q.i)
  const loose = items.map((it, i) => ({ it, i })).filter(({ it }) => it.x === null)
  const n = poled.length
  const most = max(1, n)
  type Kept = { slots: BentSlot[], rows: number, score: [number, number, number] }
  let best: Kept | null = null
  const better = (p: Kept['score'], q: Kept['score']) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]
  /** A layout's height, as it's scored */
  const height = (rows: number, lanes: number) => max(held, rows * rowH + max(lanes, minLanes) * LANE_GAP)
  // (straight, where that crosses nothing)
  const straight = stripTiers(items, b)
  if (!straightCrossings(straight, items, b)) {
    const rows = max(1, ...straight.map(s => s.tier + 1))
    best = { slots: straight.map((s, i) => ({ ...s, i, x: items[i].x })), rows, score: [0, height(rows, 0), 0] }
  }
  const turns = (rows: number) => poled.map((_, k) => k % rows)
  for (let rows = 1; rows <= most; rows++) {
    // (more rows: no less height; as much, and shorter runs than none, never)
    const least = height(rows, 0)
    if (best && best.score[0] === 0 && (least > best.score[1] || least === best.score[1] && !best.score[2])) break
    for (const rowOf of rows ** n <= ROW_SEARCH ? rowSplits(n, rows) : [turns(rows)]) {
      // (fewest flips first: ties keep them)
      for (let split = n; split >= 0; split--) {
        for (const away of [true, false]) {
          const placed = bentRows(poled, poled.map((_, k) => k >= split), rowOf, rows, b, away, false)
          const r = placed && scored(placed)
          if (r && (!best || better(r.score, best.score) < 0)) best = r
        }
      }
    }
  }
  if (!best) {
    const slots = withLoose(bentRows(poled, poled.map(() => false), turns(most), most, b, true, true)!)
    best = { slots, rows: max(...slots.map(s => s.tier + 1)), score: [0, 0, 0] }
  }
  const kept = prior && bentKept(prior)
  if (kept && kept.score[0] <= best.score[0] && kept.score[1] <= best.score[1]) best = kept
  const { lanes } = bentLanes(best.slots, true)
  return { slots: best.slots.sort((p, q) => p.i - q.i).map(({ i: _, x: __, ...s }) => s), rows: best.rows, band: max(lanes, minLanes) * LANE_GAP }

  /** The items with an x in the rows and flips they had (`prior`; empty rows closed up), if each has them and they fit */
  function bentKept(prior: readonly ({ tier: number, flip: boolean } | undefined)[]): Kept | null {
    const was = poled.map(({ i }) => prior[i])
    if (!n || was.some(p => p === undefined)) return null
    const used = [...new Set(was.map(p => p!.tier))].sort((p, q) => p - q)
    const rows = used.length
    let out: Kept | null = null
    for (const away of [true, false]) {
      const placed = bentRows(poled, was.map(p => p!.flip), was.map(p => used.indexOf(p!.tier)), rows, b, away, false)
      const r = placed && scored(placed)
      if (r && (!out || better(r.score, out.score) < 0)) out = r
    }
    return out
  }

  /** A layout of the items with an x, with the others added, and its score */
  function scored(placed: BentSlot[]): Kept {
    const slots = withLoose(placed)
    const rows = max(...slots.map(s => s.tier + 1))
    const { lanes, crossings } = bentLanes(slots, false)
    const runs = slots.reduce((t, s) => t + (s.x === null || s.pole === null ? 0 : abs(s.pole - s.x)), 0)
    return { slots, rows, score: [crossings, height(rows, lanes), runs] }
  }

  function withLoose(placed: BentSlot[]): BentSlot[] {
    return loose.length ? stripLoose(placed, items, b).map(s => 'x' in s ? s : { ...s, x: null }) : placed
  }
}

/** A straight layout's crossings: poles that miss their symbols (moved in from an end), or pass through an item below */
function straightCrossings(slots: readonly StripSlot[], items: readonly StripItem[], b: StripBounds): number {
  return slots.reduce((t, s, i) => s.pole === null ? t : t
    + Number(stripBox(items[i], s.flip, b).miss)
    + slots.filter(o => o.tier < s.tier && s.pole! >= o.drawn[0] - POLE_CLEAR && s.pole! <= o.drawn[1] + POLE_CLEAR).length, 0)
}

/** Every way to put `n` items in `rows` rows, none empty (the first item's row nearest the plot, on a tie) */
function rowSplits(n: number, rows: number): number[][] {
  const out: number[][] = []
  const rowOf: number[] = []
  const go = (k: number) => {
    if (k === n) {
      if (new Set(rowOf).size === rows) out.push([...rowOf])
      return
    }
    for (let r = 0; r < rows; r++) { rowOf[k] = r; go(k + 1) }
  }
  go(0)
  return out
}

/** The items with an x in `rows` rows (`rowOf`; see `stripBent`), flipped as `flips` says; null if a row doesn't fit
 *  (`force`: it does, past `hi` if need be) */
function bentRows(
  poled: readonly { it: StripItem, i: number }[],
  flips: readonly boolean[],
  rowOf: readonly number[],
  rows: number,
  b: StripBounds,
  away: boolean,
  force: boolean,
): BentSlot[] | null {
  const byRow: Entry[][] = Array.from({ length: rows }, () => [])
  poled.forEach(({ it, i }, k) => byRow[rowOf[k]].push({ it, i, flip: flips[k], want: flips[k] ? it.x! + it.pole.at - it.width : it.x! - it.pole.at }))
  const out: BentSlot[] = []
  const blocks: Block[] = []
  for (let r = 0; r < rows; r++) {
    // (in the order of their x's)
    const row = byRow[r].sort((p, q) => p.it.x! - q.it.x! || p.i - q.i)
    const lefts = bentRow(row, blocks, b, away, force)
    if (!lefts) return null
    const placed = row.map(({ it, i, flip }, k): BentSlot => {
      const left = lefts[k]
      const g = it.pole
      const right = left + it.width
      const pole = flip ? right - g.at : left + g.at
      return {
        i, x: it.x, left, right,
        drawn: flip ? [left, right - g.drawn] : [left + g.drawn, right],
        // (within half a px of its x: over it, unbent)
        pole: abs(pole - it.x!) < 0.5 ? it.x! : pole,
        poleTop: g.top, poleColor: g.color, tier: r, flip,
      }
    })
    out.push(...placed)
    for (const s of placed) blocks.push({ lo: s.drawn[0] - POLE_CLEAR, hi: s.drawn[1] + POLE_CLEAR, poleAt: s.flip ? 'right' : 'left' })
  }
  return out
}

/** One row's lefts, in order, each as near its `want` as it goes: apart by `gap`, between `lo` and `hi`, its pole
 *  outside `blocks` (`away`: past a block's far end from its pole, where that's the way on). Null if they don't fit
 *  (`force`: they do, ignoring the blocks, then `hi`) */
function bentRow(row: readonly Entry[], blocks: readonly Block[], b: StripBounds, away: boolean, force: boolean): number[] | null {
  /** Where an item's pole is, from its left */
  const poleAt = ({ it, flip }: Entry) => flip ? it.width - it.pole.at : it.pole.at
  // (the lefts from `lo` up to `top` where an item's pole misses every block)
  const allowed = (e: Entry, top: number): [number, number][] => {
    let free: [number, number][] = [[b.lo, top]]
    if (force) return free
    const at = poleAt(e)
    for (const { lo, hi } of blocks) {
      const [a1, c1] = [lo - at, hi - at]
      free = free.flatMap(([p, q]): [number, number][] => c1 <= p || a1 >= q ? [[p, q]] : [
        ...a1 > p ? [[p, a1] as [number, number]] : [],
        ...c1 < q ? [[c1, q] as [number, number]] : [],
      ])
    }
    return free
  }
  // (left to right: each the nearest its want from where the last one ends, past `hi` if need be)
  const lefts: number[] = []
  let from = b.lo
  for (const e of row) {
    const at = allowed(e, Infinity).filter(([, q]) => q >= from).map(([p, q]) => min(max(e.want, p, from), q))
    if (!at.length) return null
    // (in a block's way: past its far end from its pole, if it can)
    const pole = e.want + poleAt(e)
    const block = away ? blocks.find(k => pole > k.lo && pole < k.hi) : undefined
    const side = block ? at.filter(l => block.poleAt === 'left' ? l >= e.want : l <= e.want) : []
    lefts.push((side.length ? side : at).reduce((p, q) => abs(q - e.want) < abs(p - e.want) ? q : p))
    from = lefts[lefts.length - 1] + e.it.width + b.gap
  }
  // (right to left: each past `hi`, or the next, back to the last left that's allowed)
  let until = Infinity
  for (let k = row.length - 1; k >= 0; k--) {
    const e = row[k]
    const cap = min(b.hi - e.it.width, until)
    if (lefts[k] > cap) {
      const at = allowed(e, cap).filter(([p, q]) => p <= q)
      if (!at.length) {
        if (!force) return null
        lefts[k] = cap
      } else lefts[k] = at[at.length - 1][1]
    }
    until = lefts[k] - b.gap - (k > 0 ? row[k - 1].it.width : 0)
  }
  if (!force && lefts[0] < b.lo - 0.5) return null
  return lefts
}

/** Each bent pole's lane (`bend`), how many lanes there are, and the crossings in the band (`exact`: every order of up
 *  to `LANE_SEARCH` lanes weighed; else each goes in where it crosses fewest) */
function bentLanes(slots: BentSlot[], exact: boolean): { lanes: number, crossings: number } {
  const poles = slots.filter((s): s is BentSlot & { x: number, pole: number } => s.x !== null && s.pole !== null)
  const bent = poles.filter(s => abs(s.pole - s.x) >= 0.5)
  const span = (s: { x: number, pole: number }): [number, number] => [min(s.pole, s.x), max(s.pole, s.x)]
  const within = (v: number, [a, c]: [number, number]) => v > a + 0.5 && v < c - 0.5
  // (a straight pole through a run: a crossing, whatever the lanes)
  let crossings = 0
  for (const s of poles) if (abs(s.pole - s.x) < 0.5) crossings += bent.filter(o => within(s.x, span(o))).length
  const n = bent.length
  if (!n) return { lanes: 0, crossings }
  // `above[j][k]`: j's lane should be above k's (j drops into the band within k's run, or k leaves it within j's)
  const above = bent.map(() => bent.map(() => false))
  bent.forEach((sj, j) => bent.forEach((sk, k) => {
    if (j === k) return
    if (within(sj.pole, span(sk))) above[j][k] = true
    if (within(sj.x, span(sk))) above[k][j] = true
  }))
  const order = exact && n <= LANE_SEARCH ? laneOrder(above) : laneInsertion(above)
  order.forEach((k, at) => { for (const j of order.slice(at + 1)) if (above[j][k]) crossings++ })
  // (packed: a lane below every earlier one whose run meets this one's)
  const lane: number[] = []
  order.forEach((k, at) => {
    const [a, c] = span(bent[k])
    const under = order.slice(0, at).filter(j => { const [p, q] = span(bent[j]); return p <= c + LANE_CLEAR && q >= a - LANE_CLEAR })
    lane[k] = under.length ? max(...under.map(j => lane[j])) + 1 : 0
  })
  bent.forEach((s, k) => { s.bend = { y: (lane[k] + 0.5) * LANE_GAP, to: s.x } })
  return { lanes: max(...lane) + 1, crossings }
}

/** The order (top first) with the fewest pairs out of `above`'s, over every subset of those placed (ties: lowest
 *  index first) */
function laneOrder(above: boolean[][]): number[] {
  const n = above.length
  const cost = new Array<number>(1 << n).fill(Infinity)
  const from = new Array<number>(1 << n).fill(-1)
  cost[0] = 0
  for (let set = 0; set < 1 << n; set++) {
    if (cost[set] === Infinity) continue
    for (let k = 0; k < n; k++) {
      if (set >> k & 1) continue
      // (k below each of `set`: out of order where k should be above one)
      let c = cost[set]
      for (let j = 0; j < n; j++) if (set >> j & 1 && above[k][j]) c++
      const next = set | 1 << k
      if (c < cost[next]) { cost[next] = c; from[next] = k }
    }
  }
  const order: number[] = []
  for (let set = (1 << n) - 1; set; set &= ~(1 << from[set])) order.unshift(from[set])
  return order
}

/** An order (top first), each going in where it's out of `above`'s order with fewest of those before it */
function laneInsertion(above: boolean[][]): number[] {
  const order: number[] = []
  above.forEach((_, k) => {
    let best = 0
    let fewest = Infinity
    for (let at = 0; at <= order.length; at++) {
      const c = order.slice(0, at).filter(j => above[k][j]).length + order.slice(at).filter(j => above[j][k]).length
      if (c < fewest) { fewest = c; best = at }
    }
    order.splice(best, 0, k)
  })
  return order
}
