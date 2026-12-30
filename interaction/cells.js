export const sameCell = (a, b) => !!a && !!b && a.trace === b.trace && a.cell[0] === b.cell[0] && a.cell[1] === b.cell[1];
/** The same `CellsShown`: each the same cell, or both none */
export const sameCells = (a, b) => (a.hovered === b.hovered || sameCell(a.hovered, b.hovered)) && (a.pinned === b.pinned || sameCell(a.pinned, b.pinned));
export const samePoints = (a, b) => !!a && !!b && a.length === b.length && a.every((p, i) => p.trace === b[i].trace && p.index === b[i].index);
/** A hover event's points that aren't heatmap cells, in its order */
export function eventPoints(event) {
    return (event.points ?? []).flatMap(p => typeof p.pointNumber === 'number' ? [{ trace: p.curveNumber ?? 0, index: p.pointNumber }] : []);
}
/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export function eventCell(event) {
    const p = event.points?.find(p => Array.isArray(p.pointNumber));
    if (!p)
        return null;
    const [row, col] = p.pointNumber;
    return { trace: p.curveNumber ?? 0, cell: [row, col] };
}
