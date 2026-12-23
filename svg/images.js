import { paperPosition } from './shapes.js';
export function resolveImages(images, toCalc) {
    return images.flatMap((img, i) => {
        // plotly: an image without a `source` isn't visible
        if (!img.source || img.visible === false)
            return [];
        const coord = (letter, ref, v, size) => {
            if (ref !== 'paper' && ref.charAt(0) !== letter)
                return null;
            const c = (ref === 'paper' ? paperPosition : toCalc[ref])(v ?? 0);
            return c === undefined ? null : { ref, v: c, size: size ?? 0 };
        };
        const x = coord('x', img.xref ?? 'paper', img.x, img.sizex);
        const y = coord('y', img.yref ?? 'paper', img.y, img.sizey);
        if (!x || !y)
            return [];
        return [{
                i,
                source: img.source,
                layer: img.layer === 'below' ? 'below' : 'above',
                x,
                y,
                xanchor: img.xanchor ?? 'left',
                yanchor: img.yanchor ?? 'top',
                sizing: img.sizing ?? 'contain',
                opacity: img.opacity ?? 1,
            }];
    });
}
const X_ANCHOR = { left: ['xMin', 0], center: ['xMid', -1 / 2], right: ['xMax', -1] };
const Y_ANCHOR = { top: ['YMin', 0], middle: ['YMid', -1 / 2], bottom: ['YMax', -1] };
function imageScene(img, abs, gs) {
    // plotly: sizes are lengths along the axis (`|l2p(size) - l2p(0)|`), positions anchored there
    const place = ({ ref, v, size }, paper, paperLen) => {
        if (ref === 'paper')
            return { pos: paper(v), len: size * paperLen };
        const px = abs[ref];
        return { pos: px(v), len: Math.abs(px(size) - px(0)) };
    };
    const x = place(img.x, v => gs.l + gs.w * v, gs.w);
    const y = place(img.y, v => gs.t + gs.h * (1 - v), gs.h);
    const [xAlign, xOff] = X_ANCHOR[img.xanchor];
    const [yAlign, yOff] = Y_ANCHOR[img.yanchor];
    const align = `${xAlign}${yAlign}`;
    const clip = `${img.x.ref === 'paper' ? '' : 'x'}${img.y.ref === 'paper' ? '' : 'y'}`;
    return {
        i: img.i,
        href: img.source,
        x: x.pos + x.len * xOff,
        y: y.pos + y.len * yOff,
        width: x.len,
        height: y.len,
        preserveAspectRatio: img.sizing === 'stretch' ? 'none' : img.sizing === 'fill' ? `${align} slice` : align,
        opacity: img.opacity,
        clip: clip ? clip : null,
    };
}
export function layoutImages(images, abs, gs) {
    const draw = (list) => list.map(img => imageScene(img, abs, gs));
    const onAxes = (img) => img.x.ref !== 'paper' && img.y.ref !== 'paper';
    const below = images.filter(img => img.layer === 'below');
    return {
        belowPaper: draw(below.filter(img => !onAxes(img))),
        belowAxes: draw(below.filter(onAxes)),
        above: draw(images.filter(img => img.layer === 'above')),
    };
}
