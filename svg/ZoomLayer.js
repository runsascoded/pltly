import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The zoom box a `'zoom'` drag draws (part of the `pan` module, `pltly/svg/modules`).
import { zoomCorners, zoomboxPath } from './pan.js';
import { BACKGROUND, DEFAULT_LINE, luminance } from '../core/color.js';
/** plotly's zoom box (`dragbox#makeZoombox`, `makeCorners`): the plot area outside the box dimmed, dark over a light
 *  plot background and light over a dark one, and corner marks. */
export function ZoomLayer({ scene: { plotBg }, zoom: { box, start, area } }) {
    return (_jsxs("g", { className: "pltly-zoomlayer", transform: `translate(${area.x},${area.y})`, pointerEvents: "none", children: [_jsx("path", { className: "pltly-zoombox", d: zoomboxPath(box, [area.width, area.height]), fill: luminance(plotBg) > 0.2 ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.3)', strokeWidth: 0 }), _jsx("path", { className: "pltly-zoombox-corners", d: zoomCorners(box, start), fill: BACKGROUND, stroke: DEFAULT_LINE, strokeWidth: 1 })] }));
}
