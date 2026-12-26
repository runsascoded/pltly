/** `<PieChart>`: draws a `pieLayout`, and makes its wedges and legend rows pickable: hovering one (with a mouse or
 *  keyboard focus) makes it active, a click or tap pins it, and a click or tap anywhere else unpins it. The active
 *  wedge pulls out, the others fade, and a donut's middle shows its details. */
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { fmtNum, fmtPct } from '../core/fmt'
import { DEFAULT_FADE_OPACITY } from '../interaction/fade'
import { useHoverTrace } from '../interaction/useHoverTrace'
import { useOutsideDismiss } from '../interaction/useOutsideDismiss'
import { useSoloTrace } from '../react/useSoloTrace'
import { contrast } from '../core/color'
import type { MeasureText } from '../core/measure'
import { defaultMeasureText } from '../core/measure'
import { useContainerWidth } from '../react/useContainerWidth'
import { midAngle, PIE_FONT, pieLayout, polar, SWATCH, wedgePath, type PieFont, type PieLayoutOpts, type PieSlice, type Wedge } from './pie'

const TEXT = 'var(--pltly-text, #444)'
const PAPER = 'var(--pltly-paper-bg, #fff)'
/** Inactive slices' legend rows and outside labels stay readable. */
const TEXT_FADE = 0.5

export interface PieChartProps extends Omit<PieLayoutOpts, 'width' | 'height' | 'font' | 'measure'> {
  slices: readonly PieSlice[]
  /** Px. Default its container's width (measured, so nothing draws until it's known). */
  width?: number
  /** Px. Needed unless there's a `radius`; with one, it defaults to what the pie and its legend need. */
  height?: number
  /** Default plotly's family, at 12px. */
  font?: Partial<PieFont>
  /** Default the canvas's (in a browser); `fontMeasureText` elsewhere. */
  measureText?: MeasureText
  /** The pinned slice, by label (controlled), and changes to it. */
  pinned?: string | null
  onPinnedChange?: (label: string | null) => void
  /** The active slice: the pinned one, else the hovered one. */
  onActiveChange?: (label: string | null) => void
  /** The other wedges' opacity while one is active. Default `DEFAULT_FADE_OPACITY`. */
  fadeOpacity?: number
  /** How far the active wedge pulls out, px (keep it within `padding`). Default 6. */
  pull?: number
  /** A donut's middle, given the active wedge (or none) and the total. Default: the active wedge's label, value (as
   *  `legendValue` has it) and percent; else the total. */
  center?: (active: Wedge | null, total: number) => string[]
  /** Text and leaders. Default `var(--pltly-text, #444)`. */
  color?: string
  className?: string
  style?: CSSProperties
  'aria-label'?: string
}

/** A pie's wedges, labels and legend, with hover / focus / pin; `width` (else its container's) × `height` px (else as
 *  tall as it needs, with a `radius`). */
export function PieChart(props: PieChartProps) {
  const { ref, width } = useContainerWidth()
  if (props.width !== undefined) return <PieSvg {...props} width={props.width} />
  return <div ref={ref} className="pltly-pie-box" style={{ width: '100%' }}>{width > 0 && <PieSvg {...props} width={width} />}</div>
}

function PieSvg(props: PieChartProps & { width: number }) {
  const {
    slices, width, height, measureText, pinned: pinnedProp, onPinnedChange, onActiveChange, fadeOpacity = DEFAULT_FADE_OPACITY,
    pull = 6, color = TEXT, className, style, 'aria-label': ariaLabel, ...opts
  } = props
  const font = { ...PIE_FONT, ...props.font }
  const L = pieLayout(slices, { ...opts, width, height, font, measure: measureText ?? defaultMeasureText() })
  const valueOf = (w: Wedge) => opts.legendValue ? opts.legendValue(w) : fmtNum(w.value)
  const center = props.center ?? ((w: Wedge | null, total: number) => w ? [w.label, `${valueOf(w)} · ${fmtPct(w.frac)}`] : [fmtNum(total), 'Total'])
  const names = L.wedges.map(w => w.label)
  const { hoverTrace, over, out } = useHoverTrace(names)
  const [pinnedState, setPinnedState] = useState<string | null>(null)
  const pinned = pinnedProp !== undefined ? pinnedProp : pinnedState
  const setPinned = (label: string | null) => {
    if (pinnedProp === undefined) setPinnedState(label)
    onPinnedChange?.(label)
  }
  // unpinning (a click on the pinned wedge, a click elsewhere, Escape) suppresses that wedge's hover until the pointer
  // leaves it, so letting go shows at once
  const { activeTrace: active, onLegendClick, resetSolo } = useSoloTrace(names, hoverTrace, {
    controlledSolo: pinned !== null && names.includes(pinned) ? pinned : null,
    onControlledSoloChange: setPinned,
  })
  useEffect(() => { onActiveChange?.(active) }, [active, onActiveChange])
  useOutsideDismiss(pinned !== null, resetSolo)

  const toggle = (label: string) => onLegendClick({ data: [{ name: label }], curveNumber: 0 })
  const pick = (label: string) => ({
    'data-pltly-keep-pin': '',
    role: 'button',
    tabIndex: 0,
    'aria-pressed': pinned === label,
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') over(label) },
    onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') out() },
    onFocus: () => over(label),
    onBlur: out,
    onClick: () => toggle(label),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      toggle(label)
    },
  })
  const opacityOf = (w: Wedge, faded: number) => active === null || active === w.label ? 1 : faded
  const activeWedge = L.wedges.find(w => w.label === active) ?? null
  const lh = L.lineHeight
  const lineY = (y: number, n: number, i: number) => y - (n - 1) * lh / 2 + i * lh
  const transition = 'opacity 0.15s, transform 0.15s'

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" width={L.width} height={L.height} viewBox={`0 0 ${L.width} ${L.height}`}
      className={['pltly-pie', className].filter(Boolean).join(' ')} role="group" aria-label={ariaLabel}
      fontFamily={font.family} fontSize={font.size} style={style}
    >
      <g transform={`translate(${L.cx},${L.cy})`}>
        {L.wedges.map(w => {
          const [px, py] = polar(pull, midAngle(w))
          return (
            <path
              key={w.label} className="pltly-pie-wedge" data-label={w.label} d={wedgePath(L.r0, L.r, w.a0, w.a1)}
              fill={w.color} stroke={PAPER} strokeWidth={1} opacity={opacityOf(w, fadeOpacity)}
              transform={active === w.label ? `translate(${round2(px)},${round2(py)})` : undefined}
              aria-label={`${w.label}: ${valueOf(w)} (${fmtPct(w.frac)})`} style={{ transition, cursor: 'pointer', outline: 'none' }}
              {...pick(w.label)}
            />
          )
        })}
        {L.labels.map(l => {
          const w = L.wedges[l.wedge]
          const [px, py] = active === w.label ? polar(pull, midAngle(w)) : [0, 0]
          return (
            <g
              key={w.label} className="pltly-pie-label" opacity={opacityOf(w, l.inside ? fadeOpacity : TEXT_FADE)} pointerEvents="none"
              transform={px || py ? `translate(${round2(px)},${round2(py)})` : undefined} style={{ transition }}
            >
              {l.leader && <polyline points={l.leader.map(p => p.map(round2).join(',')).join(' ')} fill="none" stroke={color} strokeOpacity={0.5} />}
              <text x={round2(l.x)} textAnchor={l.anchor} dominantBaseline="central" fill={l.inside ? contrast(w.color) : color}>
                {l.lines.map((line, i) => <tspan key={i} x={round2(l.x)} y={round2(lineY(l.y, l.lines.length, i))}>{line}</tspan>)}
              </text>
            </g>
          )
        })}
        {L.r0 > 0 && L.wedges.length > 0 && (
          <text className="pltly-pie-center" textAnchor="middle" dominantBaseline="central" fill={color} pointerEvents="none">
            {center(activeWedge, L.total).map((line, i, lines) => (
              <tspan key={i} x={0} y={round2(lineY(0, lines.length, i))} fontWeight={i === 0 ? 600 : undefined}>{line}</tspan>
            ))}
          </text>
        )}
      </g>
      {L.legend && (
        <g className="pltly-pie-legend">
          {L.legend.rows.map(row => {
            const w = L.wedges[row.wedge]
            const lg = L.legend!
            return (
              <g
                key={w.label} className="pltly-pie-legend-row" data-label={w.label} opacity={opacityOf(w, TEXT_FADE)}
                fontWeight={active === w.label ? 'bold' : undefined} style={{ transition, cursor: 'pointer', outline: 'none' }}
                aria-label={`${w.label}: ${row.value} (${row.pct})`} {...pick(w.label)}
              >
                <rect x={lg.x} y={round2(row.y - lg.rowHeight / 2)} width={lg.width} height={lg.rowHeight} fill="transparent" />
                <rect x={lg.swatch} y={round2(row.y - SWATCH / 2)} width={SWATCH} height={SWATCH} rx={2} fill={w.color} />
                <text x={lg.label} y={round2(row.y)} dominantBaseline="central" fill={color}>{w.label}</text>
                <text x={round2(lg.value)} y={round2(row.y)} dominantBaseline="central" textAnchor="end" fill={color}>{row.value}</text>
                <text x={round2(lg.pct)} y={round2(row.y)} dominantBaseline="central" textAnchor="end" fill={color} fillOpacity={0.7}>{row.pct}</text>
              </g>
            )
          })}
        </g>
      )}
    </svg>
  )
}

const round2 = (v: number) => Math.round(v * 100) / 100 || 0
