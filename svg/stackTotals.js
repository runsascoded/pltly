const { max, min } = Math;
const isNum = (v) => typeof v === 'number' && isFinite(v);
/** A group of bars' stacks, by position, in the group's order; none where no drawn bar is. Values that are missing
 *  or zero aren't segments. */
export function barStacks(traces) {
    const order = new Map();
    for (const { pos } of traces) {
        for (const p of pos)
            if (p !== undefined && !order.has(p))
                order.set(p, order.size);
    }
    const stacks = new Map();
    for (const { trace, pos, size, bars } of traces) {
        for (const d of bars ?? []) {
            const p = pos[d.i];
            const k = p === undefined ? undefined : order.get(p);
            if (k === undefined)
                continue;
            let s = stacks.get(k);
            if (!s)
                stacks.set(k, s = { k, p0: d.p0, p1: d.p1, total: 0, end: -Infinity, sole: null, n: 0 });
            s.p0 = min(s.p0, d.p0);
            s.p1 = max(s.p1, d.p1);
            for (const e of [d.s0, d.s1])
                if (isNum(e))
                    s.end = max(s.end, e);
            const v = size[d.i];
            if (!isNum(v) || v === 0)
                continue;
            s.total += v;
            s.n++;
            s.sole = s.n === 1 ? { trace, i: d.i } : null;
        }
    }
    return [...stacks.values()].sort((a, b) => a.k - b.k).map(({ n: _, ...s }) => s);
}
/**
 * Where a total's text goes: `pad` pixels past the stack's end (`end`, pixels, along the value axis), centered on the
 * stack (`center`, along the position axis). `dir`: which way values grow, in pixels (+1: right / down, -1: left /
 * up).
 */
export function stackTotalBox(args) {
    const { box: { width, height, ascent, lines }, font, horizontal, center, end, dir, pad } = args;
    const near = end + dir * pad;
    const [far, extent] = [near + dir * (horizontal ? width : height), horizontal ? width : height];
    const [lo, hi] = [min(near, far), min(near, far) + extent];
    const box = horizontal
        ? { left: lo, right: hi, top: center - height / 2, bottom: center + height / 2 }
        : { left: center - width / 2, right: center + width / 2, top: lo, bottom: hi };
    return {
        text: { x: (box.left + box.right) / 2, y: box.top + ascent, anchor: 'middle', lines, font },
        box,
    };
}
