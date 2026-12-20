/** Renders `pattern.ts` tiles: the `<pattern>` itself, and legend / hover swatches that use one. */
import { useId } from 'react'
import type { LegendItemScene } from './legend'
import type { PatternScene } from './pattern'

export function PatternDef({ id, pattern: { width, height, x, y, scale, bg, color, opacity, mark } }: { id: string, pattern: PatternScene }) {
  return (
    <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse" patternTransform={`translate(${x},${y})${scale === 1 ? '' : ` scale(${scale})`}`}>
      {bg && <rect width={width} height={height} fill={bg} />}
      {'d' in mark
        ? <path d={mark.d} fill="none" stroke={color} strokeWidth={mark.strokeWidth} opacity={opacity} />
        : <circle cx={mark.cx} cy={mark.cy} r={mark.r} fill={color} opacity={opacity} />}
    </pattern>
  )
}

/** A legend item's (or unified hover row's) bar symbol. */
export function BarSwatch({ bar }: { bar: NonNullable<LegendItemScene['bar']> }) {
  const id = `pltly-swatch-${useId().replace(/:/g, '')}`
  return (
    <>
      {bar.pattern && <defs><PatternDef id={id} pattern={bar.pattern} /></defs>}
      <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill={bar.pattern ? `url(#${id})` : bar.fill} stroke={bar.stroke ?? undefined} strokeWidth={bar.stroke ? bar.strokeWidth : undefined} />
    </>
  )
}
