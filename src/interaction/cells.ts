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

/** The same `CellsShown`: each the same cell, or both none */
export const sameCells = (a: CellsShown, b: CellsShown): boolean =>
  (a.hovered === b.hovered || sameCell(a.hovered, b.hovered)) && (a.pinned === b.pinned || sameCell(a.pinned, b.pinned))

/** A point of a trace, as hover events name it (`curveNumber`, `pointNumber`): the hover dock's points, in a figure with a
 *  heatmap, and their marks (`<SvgPlot pinnedPoints>`) */
/** The heatmap cells a chart shows: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's) and the pinned
 *  one (`onCellsChange`) */
export interface CellsShown { hovered: CellRef | null, pinned: CellRef | null }

export interface PointRef {
  trace: number
  index: number
}

export const samePoints = (a: readonly PointRef[] | null | undefined, b: readonly PointRef[] | null | undefined): boolean =>
  !!a && !!b && a.length === b.length && a.every((p, i) => p.trace === b[i].trace && p.index === b[i].index)

/** A hover event's points that aren't heatmap cells, in its order */
export function eventPoints(event: { points?: readonly { curveNumber?: number, pointNumber?: unknown }[] }): PointRef[] {
  return (event.points ?? []).flatMap(p => typeof p.pointNumber === 'number' ? [{ trace: p.curveNumber ?? 0, index: p.pointNumber }] : [])
}

/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export function eventCell(event: { points?: readonly { curveNumber?: number, pointNumber?: unknown }[] }): CellRef | null {
  const p = event.points?.find(p => Array.isArray(p.pointNumber))
  if (!p) return null
  const [row, col] = p.pointNumber as [number, number]
  return { trace: p.curveNumber ?? 0, cell: [row, col] }
}
