/** An axis's lines and tick labels, as `<SvgPlot>` draws them (axes, grids, colorbars). */
import type { CSSProperties } from 'react'
import type { AxisScene, Segment, TickLabel } from './scene'
import { TextLines } from './TextLines'

const crisp: CSSProperties = { shapeRendering: 'crispEdges' }

export function SegmentLine({ s, stroke, width, dasharray }: { s: Segment, stroke: string, width: number, dasharray?: string }) {
  return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={stroke} strokeWidth={width} strokeDasharray={dasharray} style={crisp} />
}

export function Label({ label, font }: { label: TickLabel, font: NonNullable<AxisScene['font']> }) {
  const { x, y, anchor, lines, rotate } = label
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={label.size ?? font.size}
      fill={font.color}
      fontFamily={font.family}
      transform={rotate ? `rotate(${rotate.angle},${rotate.cx},${rotate.cy})` : undefined}
    >
      <TextLines lines={lines} x={x} y={y} />
    </text>
  )
}
