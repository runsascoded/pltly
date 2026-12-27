// The zoom box a `'zoom'` drag draws (part of the `pan` module, `pltly/svg/modules`).
import { zoomCorners, zoomboxPath } from './pan'
import type { ZoomDrag } from './usePan'
import type { Scene } from './scene'
import { BACKGROUND, DEFAULT_LINE, luminance, opacity } from '../core/color'

/** Whether the plot area shows light through: its background, else the paper's, else (both transparent, as
 *  `themedLayout` leaves them, for the page to show through) the opposite of its text. plotly reads only
 *  `plot_bgcolor`, so a transparent one counts as dark, and a light page gets a light shade it can't show. */
export function lightBehind({ plotBg, paperBg, font }: Pick<Scene, 'plotBg' | 'paperBg' | 'font'>): boolean {
  const bg = [plotBg, paperBg].find(c => opacity(c) > 0)
  return bg ? luminance(bg) > 0.2 : luminance(font.color) < 0.2
}

/** plotly's zoom box (`dragbox#makeZoombox`, `makeCorners`): the plot area outside the box shaded, dark over a light
 *  plot area and light over a dark one (`lightBehind`), and corner marks. */
export function ZoomLayer({ scene, zoom: { box, start, area } }: { scene: Scene, zoom: ZoomDrag }) {
  return (
    <g className="pltly-zoomlayer" transform={`translate(${area.x},${area.y})`} pointerEvents="none">
      <path className="pltly-zoombox" d={zoomboxPath(box, [area.width, area.height])} fill={lightBehind(scene) ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.3)'} strokeWidth={0} />
      <path className="pltly-zoombox-corners" d={zoomCorners(box, start)} fill={BACKGROUND} stroke={DEFAULT_LINE} strokeWidth={1} />
    </g>
  )
}
