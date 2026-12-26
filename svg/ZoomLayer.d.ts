import type { ZoomDrag } from './usePan.js';
import type { Scene } from './scene.js';
/** plotly's zoom box (`dragbox#makeZoombox`, `makeCorners`): the plot area outside the box dimmed, dark over a light
 *  plot background and light over a dark one, and corner marks. */
export declare function ZoomLayer({ scene: { plotBg }, zoom: { box, start, area } }: {
    scene: Scene;
    zoom: ZoomDrag;
}): import("react/jsx-runtime").JSX.Element;
