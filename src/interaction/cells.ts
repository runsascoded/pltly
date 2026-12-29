/**
 * A heatmap cell, as both backends' hover events name it: its trace (`curveNumber`) and `[row, column]` in its `z`
 * (`pointNumber`). The SVG backend's cell pin (`<SvgPlot pinnedCell>`) and the hover dock's cells are these.
 */
export interface CellRef {
  trace: number
  cell: readonly [number, number]
}

export const sameCell = (a: CellRef | null | undefined, b: CellRef | null | undefined): boolean =>
  !!a && !!b && a.trace === b.trace && a.cell[0] === b.cell[0] && a.cell[1] === b.cell[1]

/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export function eventCell(event: { points?: readonly { curveNumber?: number, pointNumber?: unknown }[] }): CellRef | null {
  const p = event.points?.find(p => Array.isArray(p.pointNumber))
  if (!p) return null
  const [row, col] = p.pointNumber as [number, number]
  return { trace: p.curveNumber ?? 0, cell: [row, col] }
}
