/**
 * `<SvgPlot>`: renders a `Scene` (see `scene.ts`) as plain SVG. Static: no hover, legend, or
 * interaction yet (later Phase 1 slices).
 *
 * Size comes from `width`/`height` props, else `layout.width`/`layout.height`, else the container
 * (`ResizeObserver`; height falls back to plotly's default 450 if the container has none).
 *
 * Theming: colors the layout leaves unset render as `var(--pltly-*, <plotly default>)` (see
 * `THEME_VARS`), so e.g. `.dark { --pltly-text: #ddd; --pltly-grid: #333 }` re-themes without a
 * relayout.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Layout, Trace } from './schema'
import { layoutScene, type AxisScene, type Scene, type Segment, type TickLabel } from './scene'
import type { LegendItemScene, LegendScene } from './legend'

// plotly: src/constants/alignment.ts
const LINE_SPACING = 1.3
/** plotly: plots/layout_attributes.ts default `height` (used when the container has no height). */
const DEFAULT_HEIGHT = 450

export interface SvgPlotProps {
  data: readonly Trace[]
  layout?: Layout
  width?: number
  height?: number
  /** Default `true`: unsupported attributes throw `UnsupportedFeatureError`. `false`: warn + ignore. */
  strict?: boolean
  className?: string
  style?: CSSProperties
}

function useContainerSize(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number, height: number } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const ro = new ResizeObserver(entries => {
      const r = entries[0].contentRect
      setSize(prev => prev && prev.width === r.width && prev.height === r.height ? prev : { width: r.width, height: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [enabled])
  return { ref, size }
}

const EMPTY_LAYOUT: Layout = {}

export function SvgPlot({ data, layout = EMPTY_LAYOUT, width, height, strict = true, className, style }: SvgPlotProps) {
  const fixedW = width ?? layout.width
  const fixedH = height ?? layout.height
  const { ref, size } = useContainerSize(fixedW === undefined || fixedH === undefined)
  const w = fixedW ?? size?.width
  const h = fixedH ?? (size?.height || DEFAULT_HEIGHT)
  const scene = useMemo(
    () => w ? layoutScene(data, layout, { width: w, height: h, strict }) : null,
    [data, layout, w, h, strict],
  )
  return (
    <div ref={ref} className={className} style={{ width: fixedW ?? '100%', ...style }}>
      {scene && <SceneSvg scene={scene} />}
    </div>
  )
}

const crisp: CSSProperties = { shapeRendering: 'crispEdges' }

function SegmentLine({ s, stroke, width, dasharray }: { s: Segment, stroke: string, width: number, dasharray?: string }) {
  return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={stroke} strokeWidth={width} strokeDasharray={dasharray} style={crisp} />
}

function Label({ label, font }: { label: TickLabel, font: NonNullable<AxisScene['font']> }) {
  const { x, y, anchor, lines } = label
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={font.size} fill={font.color} fontFamily={font.family}>
      {lines.length === 1
        ? lines[0]
        : lines.map((line, i) => <tspan key={i} x={x} y={y} dy={`${i * LINE_SPACING}em`}>{line}</tspan>)}
    </text>
  )
}

function AxisLayer({ axis }: { axis: AxisScene }) {
  const { tickMarks, line, title } = axis
  return (
    <g className={`pltly-${axis.letter}axis`}>
      {line && <SegmentLine s={line.segment} stroke={line.color} width={line.width} />}
      {tickMarks && tickMarks.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={tickMarks.color} width={tickMarks.width} />)}
      {axis.font && axis.ticks.map((t, i) => t.label && <Label key={i} label={t.label} font={axis.font!} />)}
      {title && (
        <text
          x={title.x}
          y={title.y}
          textAnchor="middle"
          fontSize={title.font.size}
          fill={title.font.color}
          fontFamily={title.font.family}
          transform={title.rotate ? `rotate(${title.rotate},${title.x},${title.y})` : undefined}
        >
          {title.lines.length === 1
            ? title.lines[0]
            : title.lines.map((l, i) => <tspan key={i} x={title.x} y={title.y} dy={`${i * LINE_SPACING}em`}>{l}</tspan>)}
        </text>
      )}
    </g>
  )
}

/** Legend item event hooks (interaction lives in `<SvgPlot>`; `SceneSvg` only forwards). */
export interface LegendItemHandlers {
  onMouseOver?: (trace: number) => void
  onMouseOut?: (trace: number) => void
  onClick?: (trace: number) => void
  onDoubleClick?: (trace: number) => void
}

export interface LegendRenderOpts {
  handlers?: LegendItemHandlers
  /** Font weight per trace index (e.g. the pinned trace bold). */
  fontWeight?: (trace: number) => string | number | undefined
}

function LegendItem({ item, font, opts }: { item: LegendItemScene, font: LegendScene['font'], opts?: LegendRenderOpts }) {
  const { line, marker, bar, text, hit } = item
  const h = opts?.handlers
  const weight = opts?.fontWeight?.(item.trace)
  return (
    <g
      className="pltly-legend-item"
      data-trace={item.trace}
      opacity={item.opacity === 1 ? undefined : item.opacity}
      onMouseOver={h?.onMouseOver && (() => h.onMouseOver!(item.trace))}
      onMouseOut={h?.onMouseOut && (() => h.onMouseOut!(item.trace))}
      onClick={h?.onClick && (() => h.onClick!(item.trace))}
      onDoubleClick={h?.onDoubleClick && (() => h.onDoubleClick!(item.trace))}
    >
      <g className="pltly-legend-symbol" opacity={item.symbolOpacity === 1 ? undefined : item.symbolOpacity}>
        {line && <line x1={line.x1} y1={line.y} x2={line.x2} y2={line.y} stroke={line.color} strokeWidth={line.width} strokeDasharray={line.dasharray || undefined} />}
        {bar && <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill={bar.fill} stroke={bar.stroke ?? undefined} strokeWidth={bar.stroke ? bar.strokeWidth : undefined} />}
        {marker && <circle cx={marker.x} cy={marker.y} r={marker.r} fill={marker.color} />}
      </g>
      <text x={text.x} y={text.y} textAnchor="start" fontSize={font.size} fill={font.color} fontFamily={font.family} fontWeight={weight} style={{ whiteSpace: 'pre' }}>
        {text.lines.length === 1
          ? text.lines[0]
          : text.lines.map((l, i) => <tspan key={i} x={text.x} y={text.y} dy={`${i * LINE_SPACING}em`}>{l}</tspan>)}
      </text>
      <rect className="pltly-legend-hit" x={hit.x} y={hit.y} width={hit.width} height={hit.height} fill="transparent" pointerEvents="all" style={{ cursor: 'pointer' }} />
    </g>
  )
}

function LegendLayer({ legend, opts }: { legend: LegendScene, opts?: LegendRenderOpts }) {
  const { bg } = legend
  return (
    <g className="pltly-legend">
      <rect
        className="pltly-legend-bg"
        x={bg.x}
        y={bg.y}
        width={bg.width}
        height={bg.height}
        fill={bg.fill}
        stroke={bg.strokeWidth ? bg.stroke : undefined}
        strokeWidth={bg.strokeWidth || undefined}
        style={crisp}
      />
      {legend.items.map(item => <LegendItem key={item.trace} item={item} font={legend.font} opts={opts} />)}
    </g>
  )
}

/** Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). */
export function SceneSvg({ scene, legend: legendOpts }: { scene: Scene, legend?: LegendRenderOpts }) {
  const clipId = `pltly-clip-${useId().replace(/:/g, '')}`
  const { plot, xaxis, yaxis } = scene
  const marks: ReactNode[] = []
  for (const bar of scene.bars) {
    marks.push(
      <g key={`b${bar.trace}`} className="pltly-bars" data-trace={bar.trace} opacity={bar.opacity === 1 ? undefined : bar.opacity} stroke={bar.line.width ? bar.line.color : undefined} strokeWidth={bar.line.width || undefined}>
        {bar.rects.map(r => <rect key={r.i} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.fill} />)}
      </g>,
    )
  }
  for (const sc of scene.scatters) {
    const { line, markers } = sc
    marks.push(
      <g key={`s${sc.trace}`} className="pltly-scatter" data-trace={sc.trace} opacity={sc.opacity === 1 ? undefined : sc.opacity}>
        {line && line.segments.map((seg, i) => (
          <polyline
            key={i}
            points={seg.map(([x, y]) => `${x},${y}`).join(' ')}
            fill="none"
            stroke={line.color}
            strokeWidth={line.width}
            strokeDasharray={line.dasharray || undefined}
            strokeLinejoin="round"
          />
        ))}
        {markers && markers.points.map(p => <circle key={p.i} cx={p.x} cy={p.y} r={markers.r} fill={markers.color} />)}
      </g>,
    )
  }
  const gridLayer = (axis: AxisScene) => axis.grid && (
    <g className={`pltly-${axis.letter}grid`}>
      {axis.grid.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={axis.grid!.color} width={axis.grid!.width} />)}
    </g>
  )
  const zeroLayer = (axis: AxisScene) => axis.zeroline && (
    <SegmentLine s={axis.zeroline.segment} stroke={axis.zeroline.color} width={axis.zeroline.width} />
  )
  return (
    <svg
      className="pltly-svg"
      width={scene.width}
      height={scene.height}
      viewBox={`0 0 ${scene.width} ${scene.height}`}
      fontFamily={scene.font.family}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} />
        </clipPath>
      </defs>
      <rect className="pltly-paper" width={scene.width} height={scene.height} fill={scene.paperBg} />
      <rect className="pltly-plot-bg" x={plot.x} y={plot.y} width={plot.width} height={plot.height} fill={scene.plotBg} />
      {gridLayer(xaxis)}
      {gridLayer(yaxis)}
      {zeroLayer(xaxis)}
      {zeroLayer(yaxis)}
      <g clipPath={`url(#${clipId})`}>{marks}</g>
      <AxisLayer axis={xaxis} />
      <AxisLayer axis={yaxis} />
      {scene.legend && <LegendLayer legend={scene.legend} opts={legendOpts} />}
    </svg>
  )
}
