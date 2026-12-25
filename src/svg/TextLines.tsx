import { Fragment } from 'react'
import type { HoverText } from './hoverLabels'
import { LINE_SPACING, RESET_DY, SHIFT_DY, SHIFT_SIZE, convertEntities, lineRuns } from './text'

function Runs({ line }: { line: string }) {
  if (!line.includes('<')) return <>{convertEntities(line)}</>
  return <>{lineRuns(line).map(({ text, bold, size, color, family, shift }, i) => {
    if (shift) {
      // (then a zero-width space, at the size around it, back on the baseline: plotly's)
      return (
        <Fragment key={i}>
          <tspan fontWeight={bold ? 'bold' : undefined} fontSize={size ? size * SHIFT_SIZE : `${SHIFT_SIZE * 100}%`} fill={color} fontFamily={family} dy={`${SHIFT_DY[shift]}em`}>{text}</tspan>
          <tspan fontSize={size} dy={`${RESET_DY[shift]}em`}>{'\u200b'}</tspan>
        </Fragment>
      )
    }
    return bold || size || color || family
      ? <tspan key={i} fontWeight={bold ? 'bold' : undefined} fontSize={size} fill={color} fontFamily={family}>{text}</tspan>
      : text
  })}</>
}

/** The contents of a `<text>` at `(x, y)`: `lines` from `splitLines`, bold and styled runs as `<tspan>`s. */
export function TextLines({ lines, x, y }: { lines: string[], x: number, y: number }) {
  if (lines.length === 1) return <Runs line={lines[0]} />
  return <>{lines.map((l, i) => <tspan key={i} className="line" x={x} y={y} dy={`${i * LINE_SPACING}em`}><Runs line={l} /></tspan>)}</>
}

/** A `<text>` with its position, font and lines. */
export function TextAt({ t, className }: { t: HoverText, className?: string }) {
  const { x, y, lines, font } = t
  return (
    <text className={className} x={x} y={y} textAnchor={t.anchor} fontFamily={font.family} fontSize={font.size} fill={font.color} style={{ whiteSpace: 'pre', textShadow: font.shadow }}>
      <TextLines lines={lines} x={x} y={y} />
    </text>
  )
}
