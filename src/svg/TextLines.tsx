import { LINE_SPACING, lineRuns } from './text'

function Runs({ line }: { line: string }) {
  if (!line.includes('<b>')) return <>{line}</>
  return <>{lineRuns(line).map((r, i) => r.bold ? <tspan key={i} fontWeight="bold">{r.text}</tspan> : r.text)}</>
}

/** The contents of a `<text>` at `(x, y)`: `lines` from `splitLines`, bold runs as `<tspan>`s. */
export function TextLines({ lines, x, y }: { lines: string[], x: number, y: number }) {
  if (lines.length === 1) return <Runs line={lines[0]} />
  return <>{lines.map((l, i) => <tspan key={i} className="line" x={x} y={y} dy={`${i * LINE_SPACING}em`}><Runs line={l} /></tspan>)}</>
}
