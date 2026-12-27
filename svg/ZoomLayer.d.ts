import type { ZoomDrag } from './usePan.js';
import type { Scene } from './scene.js';
/** Whether the plot area shows light through: its background, else the paper's, else (both transparent, as
 *  `themedLayout` leaves them, for the page to show through) the opposite of its text. plotly reads only
 *  `plot_bgcolor`, so a transparent one counts as dark, and a light page gets a light shade it can't show. */
export declare function lightBehind({ plotBg, paperBg, font }: Pick<Scene, 'plotBg' | 'paperBg' | 'font'>): boolean;
/** plotly's zoom box (`dragbox#makeZoombox`, `makeCorners`): the plot area outside the box shaded, dark over a light
 *  plot area and light over a dark one (`lightBehind`), and corner marks. */
export declare function ZoomLayer({ scene, zoom: { box, start, area } }: {
    scene: Scene;
    zoom: ZoomDrag;
}): import("react/jsx-runtime").JSX.Element;
