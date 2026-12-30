/** `hovercross`'s defaults: `fade` (on unless `false`), and the strength `true` gives `brighten`, `widen`, `outline` */
export const CROSS_FADE = 0.25;
export const CROSS_BRIGHTEN = 0.15;
export const CROSS_WIDEN = 4;
export const CROSS_OUTLINE = 1;
/** A heatmap's `hovercross`, resolved (`undefined`: none) */
export function crossStyle(input, color, gap) {
    if (!input)
        return undefined;
    const o = typeof input === 'string' ? { show: input } : input;
    const show = o.show ?? 'row+column';
    if (show === 'none')
        return undefined;
    const strength = (v, dflt) => v === true ? dflt : typeof v === 'number' ? v : 0;
    return {
        row: show.includes('row'),
        column: show.includes('column'),
        fade: o.fade === false ? 0 : o.fade ?? CROSS_FADE,
        brighten: strength(o.brighten, CROSS_BRIGHTEN),
        widen: strength(o.widen, CROSS_WIDEN),
        outline: strength(o.outline, CROSS_OUTLINE),
        gap,
        color,
    };
}
