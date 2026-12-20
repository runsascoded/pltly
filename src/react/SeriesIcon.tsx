import type { ReactNode } from 'react'
import type { LabelMode, PlotMode } from '../core/plot-modes'
import { ICON_COLORS, ICON_FADE, ICON_H, ICON_W, iconShapes, MONO_OPACITY, type IconColors, type IconShow } from '../core/series-icons'

const Icon = ({ className, children }: { className?: string, children: ReactNode }) =>
  <svg width={ICON_W} height={ICON_H} viewBox={`0 0 ${ICON_W} ${ICON_H}`} aria-hidden className={className}>{children}</svg>

export interface SeriesIconProps {
  mode: PlotMode
  /** `'all'` (default): the mode's icon. `'solo'` / `'highlight'`: what a legend click does in that mode. */
  show?: IconShow
  colors?: IconColors
  className?: string
}

/** A small plot icon: stacked / grouped bars or lines. Decorative (`aria-hidden`): label its button. */
export function SeriesIcon({ mode, show = 'all', colors = ICON_COLORS, className }: SeriesIconProps) {
  return (
    <Icon className={className}>
      {iconShapes(mode, show).map((sh, k) => {
        const color = colors === 'mono' ? 'currentColor' : colors[sh.s]
        const opacity = (colors === 'mono' ? MONO_OPACITY[sh.s] : 1) * (sh.faded ? ICON_FADE : 1)
        return sh.kind === 'rect'
          ? <rect key={k} x={sh.x} y={sh.y} width={sh.w} height={sh.h} fill={color} opacity={opacity} />
          : <polyline key={k} points={sh.points.map(p => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={sh.width} strokeLinejoin="round" strokeLinecap="round" opacity={opacity} />
      })}
    </Icon>
  )
}

/** Two bars with their value labels (dashes) inside or above them, or none. */
export function LabelIcon({ mode, className }: { mode: LabelMode, className?: string }) {
  const bars = mode === 'out' ? [[3, 7], [11, 10]] : [[3, 3], [11, 7]]
  const base = ICON_H - 1
  return (
    <Icon className={className}>
      {bars.map(([x, top], k) => (
        <g key={k}>
          <rect x={x} y={top} width={6} height={base - top} fill={k ? ICON_COLORS.b : ICON_COLORS.a} />
          {mode !== 'off' && <rect x={x + 1} y={mode === 'in' ? (top + base) / 2 - 0.75 : top - 3} width={4} height={1.5} fill={mode === 'in' ? '#fff' : 'currentColor'} />}
        </g>
      ))}
    </Icon>
  )
}
