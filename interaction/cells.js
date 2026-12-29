export const sameCell = (a, b) => !!a && !!b && a.trace === b.trace && a.cell[0] === b.cell[0] && a.cell[1] === b.cell[1];
/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export function eventCell(event) {
    const p = event.points?.find(p => Array.isArray(p.pointNumber));
    if (!p)
        return null;
    const [row, col] = p.pointNumber;
    return { trace: p.curveNumber ?? 0, cell: [row, col] };
}
