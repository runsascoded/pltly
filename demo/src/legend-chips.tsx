// Custom legend items (`legendItem`): a rounded chip in the trace's color, its name in white. Each chip's state is in
// `data-state`, for e2e/svg-interaction-parity.spec.ts and e2e/legend-drag-click.spec.ts.
import type { LegendItemRenderer } from 'pltly/svg'

const HEIGHT = 20
const widthOf = (name: string) => 16 + name.length * 7

export const chipItem: LegendItemRenderer = {
  size: e => ({ width: widthOf(e.name), height: HEIGHT }),
  render: (e, s) => {
    const w = widthOf(e.name)
    return (
      <g className="chip" data-state={(['hovered', 'pinned', 'active', 'dimmed'] as const).filter(k => s[k]).join(' ')} opacity={s.dimmed ? 0.35 : undefined}>
        <rect width={w} height={HEIGHT} rx={HEIGHT / 2} fill={e.color} stroke={s.pinned ? 'currentColor' : 'none'} strokeWidth={2} />
        <text x={w / 2} y={14} textAnchor="middle" fontSize={11} fill="#fff" fontWeight={s.active ? 700 : 400}>{e.name}</text>
      </g>
    )
  },
}
