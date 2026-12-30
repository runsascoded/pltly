/**
 * The color behind a plot whose backgrounds are see-through (themed plots leave theirs to the page): its element's and
 * its ancestors' backgrounds, composited, down to the first opaque one (else white). The hover layer cases its marks in
 * it (cell outlines, point marks), where plotly's guess (white) would glare on a dark page.
 */
import { useEffect, useState } from 'react';
import { combine, parseColor, toRgbString } from '../core/color.js';
/** `null` for a background it can't read (a color in another space than sRGB's, as `oklch()`) */
export function backdropColor(el) {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
        const css = getComputedStyle(e).backgroundColor;
        const c = parseColor(css);
        if (!c)
            return null;
        if (c.a === 0)
            continue;
        layers.push(c);
        if (c.a === 1)
            break;
    }
    return toRgbString(layers.reduceRight((back, front) => combine(front, back), { r: 255, g: 255, b: 255, a: 1 }));
}
/** `backdropColor`, read again when `<html>`'s or `<body>`'s attributes change (a theme's class or `data-theme`), or the
 *  system's color scheme; `null` while not `enabled` */
export function useBackdropColor(ref, enabled) {
    const [color, setColor] = useState(null);
    useEffect(() => {
        if (!enabled) {
            setColor(null);
            return;
        }
        const read = () => setColor(backdropColor(ref.current));
        read();
        const observer = new MutationObserver(read);
        observer.observe(document.documentElement, { attributes: true });
        if (document.body)
            observer.observe(document.body, { attributes: true });
        const scheme = matchMedia('(prefers-color-scheme: dark)');
        scheme.addEventListener('change', read);
        return () => {
            observer.disconnect();
            scheme.removeEventListener('change', read);
        };
    }, [ref, enabled]);
    return color;
}
