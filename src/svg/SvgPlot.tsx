/**
 * `<SvgPlot>`: renders a `Scene` (see `scene.ts`) as plain SVG, with pltly's legend interactions
 * (hover highlight, click to pin/solo, outside-click dismiss) from the shared interaction core
 * (`src/interaction/`), the same state machine `<Plot>` runs over plotly. Fade/solo styling is
 * declarative: `fadeTargets` overrides are merged into the data before layout, so every state
 * change is one React render (one paint), with no imperative restyles.
 *
 * Size comes from `width`/`height` props, else `layout.width`/`layout.height`, else the container
 * (`ResizeObserver`; height falls back to plotly's default 450 if the container has none).
 *
 * Theming: colors the layout leaves unset render as `var(--pltly-*, <plotly default>)` (see
 * `THEME_VARS`), so e.g. `.dark { --pltly-text: #ddd; --pltly-grid: #333 }` re-themes without a
 * relayout.
 */
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { yAxisIdOf, type AxisId, type Layout, type Trace } from './schema'
import { layoutScene, marksInOrder, type AxisScene, type BarMark, type MainTitleScene, type ScatterMark, type Scene, type Segment, type TickLabel } from './scene'
import type { LegendItemScene, LegendScene, MeasureText } from './legend'
import { applyStyle, fadeTargets, soloEmptiedYAxes, soloVisibility, type StyleFn } from '../interaction/fade'
import { useActiveTrace } from '../interaction/useActiveTrace'
import { useHoverTrace } from '../interaction/useHoverTrace'
import { useOutsideDismiss } from '../interaction/useOutsideDismiss'
import type { LegendClickEvent } from '../react/useSoloTrace'
import { AnnotationLayer, type AnnotationHandlers, type AnnotationLayerProps } from './AnnotationLayer'
import { HoverLayer, type HoverEvent } from './HoverLayer'
import { BarSwatch, PatternDef } from './PatternFill'
import { TextLines } from './TextLines'
import type { BarText } from './barText'
import type { PatternScene } from './pattern'

/** plotly: plots/layout_attributes.ts default `height` (used when the container has no height). */
const DEFAULT_HEIGHT = 450

/** Legend interaction props, with `<Plot>`'s semantics (see `PlotProps`). */
export interface SvgInteractionProps {
  /** Disable legend hover highlight. */
  disableLegendHover?: boolean
  /** Disable click-to-pin/solo. */
  disableSoloTrace?: boolean
  /** Disable outside-click/tap dismiss of the pin (`[data-pltly-keep-pin]` opts regions out). */
  disableSoloDismiss?: boolean
  /** `'fade'` (default): restyle inactive traces; `'hide'`: `visible: 'legendonly'` + y autorange. */
  soloMode?: 'fade' | 'hide'
  /** Trace names that take part in legend interaction (default: every named trace). */
  traceNames?: string[]
  /** Controlled pin; pair with `onSoloTraceChange`. */
  soloTrace?: string | null
  onSoloTraceChange?: (name: string | null) => void
  /** Another plot's active trace; fills in when there's no local hover/pin. */
  externalActiveTrace?: string | null
  /** The local active trace (`pinned ?? hovered`) changed. */
  onActiveTraceChange?: (name: string | null) => void
  onHoverTraceChange?: (name: string | null) => void
  /** Pin reset by outside click / legend double-click. */
  onResetSolo?: () => void
  /** Inactive-trace opacity when `inactiveStyle` is absent (default 0.3). */
  fadeOpacity?: number
  /** Overrides for the active trace (nested plotly attrs, e.g. `{ line: { width: 5 } }`). */
  activeStyle?: StyleFn
  /** Overrides for inactive traces while one is active (default `{ opacity: fadeOpacity ?? 0.3 }`). */
  inactiveStyle?: StyleFn
  /** Font weight of the pinned trace's legend text (default 600; `'normal'` disables). */
  boldWeight?: number | 'bold' | 'normal'
  /** With two y axes, fade the labels, title and gridlines of the one the active trace isn't on. */
  fadeInactiveAxis?: boolean
}

export interface SvgPlotProps extends SvgInteractionProps, AnnotationHandlers {
  data: readonly Trace[]
  layout?: Layout
  width?: number
  height?: number
  /** Default `true`: unsupported attributes throw `UnsupportedFeatureError`. `false`: warn + ignore. */
  strict?: boolean
  className?: string
  style?: CSSProperties
  /** Legend text measurement (default: canvas `measureText`). */
  measureText?: MeasureText
  /** Receives each laid-out `Scene` after it renders (debugging / tests). */
  onScene?: (scene: Scene) => void
  /** plotly `plotly_hover`: the hovered points changed (`points[i].curveNumber/pointNumber/x/y/data/customdata`). */
  onHover?: (e: HoverEvent) => void
  /** plotly `plotly_unhover`: the previously hovered points. */
  onUnhover?: (e: HoverEvent) => void
  /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
  onClick?: (e: HoverEvent) => void
  /** Keep hover labels through outside taps/clicks and drags. */
  disableHoverDismiss?: boolean
}

function useContainerSize(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number, height: number } | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const update = (width: number, height: number) =>
      setSize(prev => prev && prev.width === width && prev.height === height ? prev : { width, height })
    // Seed synchronously: hidden/background tabs defer `ResizeObserver`
    // callbacks until shown (same reason as `useContainerWidth`).
    const { width, height } = el.getBoundingClientRect()
    if (width > 0) update(width, height)
    const ro = new ResizeObserver(entries => {
      const r = entries[0].contentRect
      update(r.width, r.height)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [enabled])
  return { ref, size }
}

const EMPTY_LAYOUT: Layout = {}

/** Pin `layout`'s axes to `scene`'s resolved ranges (plotly's `applyFadeSolo` pins them after a
 *  fade restyle, so e.g. an active-trace bar `width` doesn't re-autorange). */
function pinRanges(layout: Layout, scene: Scene): Layout {
  return {
    ...layout,
    xaxis: { ...layout.xaxis, range: scene.xaxis.range, autorange: false },
    yaxis: { ...layout.yaxis, range: scene.yaxis.range, autorange: false },
    ...(scene.yaxis2 && { yaxis2: { ...layout.yaxis2, range: scene.yaxis2.range, autorange: false } }),
  }
}

export function SvgPlot({
  data,
  layout = EMPTY_LAYOUT,
  width,
  height,
  strict = true,
  className,
  style,
  measureText,
  onScene,
  onHover,
  onUnhover,
  onClick,
  onClickAnnotation,
  onHoverAnnotation,
  onUnhoverAnnotation,
  disableHoverDismiss = false,
  disableLegendHover = false,
  disableSoloTrace = false,
  disableSoloDismiss = false,
  soloMode = 'fade',
  traceNames,
  soloTrace: soloTraceProp,
  onSoloTraceChange,
  externalActiveTrace,
  onActiveTraceChange,
  onHoverTraceChange,
  onResetSolo,
  fadeOpacity,
  activeStyle,
  inactiveStyle,
  boldWeight = 600,
  fadeInactiveAxis = false,
}: SvgPlotProps) {
  const fixedW = width ?? layout.width
  const fixedH = height ?? layout.height
  const { ref, size } = useContainerSize(fixedW === undefined || fixedH === undefined)
  const w = fixedW ?? size?.width
  const h = fixedH ?? (size?.height || DEFAULT_HEIGHT)

  // Interaction state (shared core; same flags/semantics as `<Plot>`)
  const names = useMemo(
    () => traceNames ?? data.map(d => d.name).filter((n): n is string => !!n),
    [traceNames, data],
  )
  const { hoverTrace, over, out } = useHoverTrace(names)
  const { activeTrace, soloTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useActiveTrace(names, hoverTrace, {
    soloTrace: soloTraceProp,
    onSoloTraceChange,
    externalActiveTrace,
    onActiveTraceChange,
    onHoverTraceChange,
  })
  const hoverEnabled = !disableLegendHover || !!onActiveTraceChange || !!onHoverTraceChange
  const clickEnabled = !disableSoloTrace || !!onActiveTraceChange
  const fadeEnabled = !(disableLegendHover && disableSoloTrace)
  const boldEnabled = !(disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange)
  useOutsideDismiss(
    !disableSoloDismiss && !(disableSoloTrace && !onActiveTraceChange),
    () => { resetSolo(); onResetSolo?.() },
    // as on the plotly backend, clicking an annotation isn't a click outside
    target => !!target.closest('.pltly-annotation'),
  )

  const scene = useMemo(() => {
    if (!w) return null
    const opts = { width: w, height: h, strict, measureText }
    // 'hide': non-active legend traces → `legendonly`, y autoranges over what's left (if anything)
    const hide = soloMode === 'hide' && !!activeTrace
    const baseData = hide ? soloVisibility(data, activeTrace) : data
    let baseLayout = layout
    if (hide) {
      baseLayout = { ...layout, yaxis: { ...layout.yaxis, autorange: true, range: undefined } }
      const emptied = soloEmptiedYAxes(data, activeTrace)
      if (emptied.length) {
        const { yaxis, yaxis2 } = pinRanges(layout, layoutScene(data, layout, opts))
        if (emptied.includes('y')) baseLayout.yaxis = yaxis
        if (emptied.includes('y2')) baseLayout.yaxis2 = yaxis2
      }
    }
    const base = layoutScene(baseData, baseLayout, opts)
    if (!fadeEnabled || soloMode === 'hide') return base
    const targets = fadeTargets(data, activeTrace, { fadeOpacity, activeStyle, inactiveStyle })
    if (!targets.some(Boolean)) return base
    return layoutScene(data.map((t, i) => applyStyle(t, targets[i])), pinRanges(layout, base), opts)
  }, [data, layout, w, h, strict, measureText, soloMode, activeTrace, fadeEnabled, fadeOpacity, activeStyle, inactiveStyle])

  useEffect(() => { if (scene) onScene?.(scene) }, [scene, onScene])

  const activeInput = fadeInactiveAxis && activeTrace ? data.find(t => t.name === activeTrace) : undefined
  const fadedAxis = activeInput ? (yAxisIdOf(activeInput) === 'y' ? 'y2' : 'y') : null

  const nameOf = useCallback((i: number) => data[i]?.name, [data])
  const legendOpts = useMemo(() => ({
    handlers: {
      onMouseOver: hoverEnabled ? (i: number) => { const n = nameOf(i); if (n) over(n) } : undefined,
      onMouseOut: hoverEnabled ? () => out() : undefined,
      onClick: clickEnabled ? (i: number) => { onLegendClick({ data: data as LegendClickEvent['data'], curveNumber: i }) } : undefined,
      onDoubleClick: () => { onResetSolo?.(); if (clickEnabled) onLegendDoubleClick() },
    },
    fontWeight: (i: number) => boldEnabled && boldWeight !== 'normal' && soloTrace !== null && nameOf(i) === soloTrace ? boldWeight : undefined,
  }), [hoverEnabled, clickEnabled, boldEnabled, boldWeight, soloTrace, nameOf, over, out, onLegendClick, onLegendDoubleClick, onResetSolo, data])

  return (
    <div ref={ref} className={className} style={{ width: fixedW ?? '100%', ...style }}>
      {scene && (
        <SceneSvg
          scene={scene}
          legend={legendOpts}
          fadedAxis={fadedAxis}
          annotations={{ inputs: layout.annotations, handlers: { onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation } }}
          overlay={<HoverLayer scene={scene} data={data} measureText={measureText} onHover={onHover} onUnhover={onUnhover} onClick={onClick} disableDismiss={disableHoverDismiss} />}
        />
      )}
    </div>
  )
}

const crisp: CSSProperties = { shapeRendering: 'crispEdges' }

function SegmentLine({ s, stroke, width, dasharray }: { s: Segment, stroke: string, width: number, dasharray?: string }) {
  return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={stroke} strokeWidth={width} strokeDasharray={dasharray} style={crisp} />
}

function Label({ label, font }: { label: TickLabel, font: NonNullable<AxisScene['font']> }) {
  const { x, y, anchor, lines, rotate } = label
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={font.size}
      fill={font.color}
      fontFamily={font.family}
      transform={rotate ? `rotate(${rotate.angle},${rotate.cx},${rotate.cy})` : undefined}
    >
      <TextLines lines={lines} x={x} y={y} />
    </text>
  )
}

/** The axis `fadeInactiveAxis` dims (the plotly backend's value). */
const FADED_AXIS_OPACITY = 0.2

function AxisLayer({ axis, opacity }: { axis: AxisScene, opacity?: number }) {
  const { tickMarks, line, title } = axis
  return (
    <g className={`pltly-${axis.id}axis`} data-range={axis.range.join(',')}>
      {line && <SegmentLine s={line.segment} stroke={line.color} width={line.width} />}
      <g className="pltly-axis-labels" opacity={opacity}>
        {tickMarks && tickMarks.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={tickMarks.color} width={tickMarks.width} />)}
        {axis.font && axis.ticks.map((t, i) => t.label && <Label key={i} label={t.label} font={axis.font!} />)}
        {title && (
          <text
            className="pltly-axis-title"
            x={title.x}
            y={title.y}
            textAnchor="middle"
            fontSize={title.font.size}
            fill={title.font.color}
            fontFamily={title.font.family}
            transform={title.rotate ? `rotate(${title.rotate},${title.x},${title.y})` : undefined}
          >
            <TextLines lines={title.lines} x={title.x} y={title.y} />
          </text>
        )}
      </g>
    </g>
  )
}

function BarLabel({ t }: { t: BarText }) {
  const { font, lines, x, y, scale, angle, cx, cy } = t
  const transform = [
    `translate(${x},${y})`,
    ...(scale === 1 ? [] : [`scale(${scale})`]),
    ...(angle ? [`rotate(${angle},${cx},${cy})`] : []),
  ].join(' ')
  return (
    <text className={`pltly-bartext pltly-bartext-${t.position}`} textAnchor="middle" fontSize={font.size} fill={font.color} stroke="none" fontFamily={font.family} transform={transform} style={{ whiteSpace: 'pre' }}>
      <TextLines lines={lines} x={0} y={0} />
    </text>
  )
}

/** `layout.title`: plotly's `<text dy>`; multi-line titles as `<tspan>`s (their `dy` wins on line 1). */
function MainTitle({ title }: { title: MainTitleScene }) {
  const { x, y, dy, anchor, font, lines } = title
  return (
    <text className="pltly-title" x={x} y={y} dy={`${dy}em`} textAnchor={anchor} fontSize={font.size} fill={font.color} fontFamily={font.family} style={{ whiteSpace: 'pre' }}>
      <TextLines lines={lines} x={x} y={y} />
    </text>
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
        {bar && <BarSwatch bar={bar} />}
        {marker && <circle cx={marker.x} cy={marker.y} r={marker.r} fill={marker.color} opacity={marker.opacity === 1 ? undefined : marker.opacity} />}
      </g>
      <text x={text.x} y={text.y} textAnchor="start" fontSize={font.size} fill={font.color} fontFamily={font.family} fontWeight={weight} style={{ whiteSpace: 'pre' }}>
        <TextLines lines={text.lines} x={text.x} y={text.y} />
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

/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks).
 */
export const SceneSvg = memo(function SceneSvg({ scene, legend: legendOpts, fadedAxis, annotations: annotationOpts, overlay }: { scene: Scene, legend?: LegendRenderOpts, fadedAxis?: AxisId | null, annotations?: Omit<AnnotationLayerProps, 'annotations'>, overlay?: ReactNode }) {
  const clipId = `pltly-clip-${useId().replace(/:/g, '')}`
  const { plot } = scene
  const axes = [scene.xaxis, scene.yaxis, ...(scene.yaxis2 ? [scene.yaxis2] : [])]
  const axisOpacity = (axis: AxisScene) => axis.id === fadedAxis ? FADED_AXIS_OPACITY : undefined
  const clip = `url(#${clipId})`
  const patternKey = (p: PatternScene) => JSON.stringify(p)
  const patterns = new Map(scene.bars.flatMap(b => b.rects).flatMap(r => r.pattern ? [[patternKey(r.pattern), r.pattern]] : []))
  const patternIds = new Map([...patterns.keys()].map((key, i) => [key, `${clipId}-pattern${i}`]))
  const barNode = (bar: BarMark) => {
    // unclipped labels: clip the bars one by one instead of the trace
    const rectClip = bar.clipTexts ? undefined : clip
    const texts = new Map(bar.texts.map(t => [t.i, t]))
    const drawn = new Set(bar.rects.map(r => r.i))
    const children = bar.rects.map(r => ({ i: r.i, nodes: [
      <rect key={r.i} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.pattern ? `url(#${patternIds.get(patternKey(r.pattern))})` : r.fill} clipPath={rectClip} />,
      texts.has(r.i) && <BarLabel key={`t${r.i}`} t={texts.get(r.i)!} />,
    ] }))
    for (const t of bar.texts) if (!drawn.has(t.i)) children.push({ i: t.i, nodes: [<BarLabel key={`t${t.i}`} t={t} />] })
    return (
      <g key={`b${bar.trace}`} className="pltly-bars" data-trace={bar.trace} opacity={bar.opacity === 1 ? undefined : bar.opacity} stroke={bar.line.width ? bar.line.color : undefined} strokeWidth={bar.line.width || undefined} clipPath={bar.clipTexts ? clip : undefined}>
        {children.sort((a, b) => a.i - b.i).flatMap(c => c.nodes)}
      </g>
    )
  }
  const scatterNode = (sc: ScatterMark) => {
    const { line, markers } = sc
    return (
      <g key={`s${sc.trace}`} className="pltly-scatter" data-trace={sc.trace} opacity={sc.opacity === 1 ? undefined : sc.opacity} clipPath={clip}>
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
        {markers && markers.points.map(p => <circle key={p.i} cx={p.x} cy={p.y} r={markers.r} fill={markers.color} opacity={markers.opacity === 1 ? undefined : markers.opacity} />)}
      </g>
    )
  }
  const marks = marksInOrder(scene).map(m => m.kind === 'bar' ? barNode(m) : scatterNode(m))
  const gridLayer = (axis: AxisScene) => axis.grid && (
    <g key={axis.id} className={`pltly-${axis.id}grid`} opacity={axisOpacity(axis)}>
      {axis.grid.segments.map((s, i) => <SegmentLine key={i} s={s} stroke={axis.grid!.color} width={axis.grid!.width} />)}
    </g>
  )
  const zeroLayer = (axis: AxisScene) => axis.zeroline && (
    <SegmentLine key={axis.id} s={axis.zeroline.segment} stroke={axis.zeroline.color} width={axis.zeroline.width} />
  )
  const shapeClips = new Set([...scene.shapes.below, ...scene.shapes.above].map(s => s.clip))
  const shapeLayer = (layer: 'below' | 'above') => scene.shapes[layer].length > 0 && (
    <g className={`pltly-shapes-${layer}`} pointerEvents="none">
      {scene.shapes[layer].map(s => (
        <path
          key={s.i}
          d={s.d}
          fill={s.fill}
          stroke={s.stroke}
          strokeWidth={s.strokeWidth}
          strokeDasharray={s.dasharray || undefined}
          opacity={s.opacity === 1 ? undefined : s.opacity}
          clipPath={s.clip === null ? undefined : s.clip === 'xy' ? clip : `url(#${clipId}-${s.clip})`}
        />
      ))}
    </g>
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
        {[...patterns].map(([key, p]) => <PatternDef key={key} id={patternIds.get(key)!} pattern={p} />)}
        {shapeClips.has('x') && <clipPath id={`${clipId}-x`}><rect x={plot.x} y={0} width={plot.width} height={scene.height} /></clipPath>}
        {shapeClips.has('y') && <clipPath id={`${clipId}-y`}><rect x={0} y={plot.y} width={scene.width} height={plot.height} /></clipPath>}
      </defs>
      <rect className="pltly-paper" width={scene.width} height={scene.height} fill={scene.paperBg} />
      <rect className="pltly-plot-bg" x={plot.x} y={plot.y} width={plot.width} height={plot.height} fill={scene.plotBg} />
      {shapeLayer('below')}
      {axes.map(gridLayer)}
      {axes.map(zeroLayer)}
      <g className="pltly-marks">{marks}</g>
      {axes.map(axis => <AxisLayer key={axis.id} axis={axis} opacity={axisOpacity(axis)} />)}
      {shapeLayer('above')}
      {scene.title && <MainTitle title={scene.title} />}
      {scene.legend && <LegendLayer legend={scene.legend} opts={legendOpts} />}
      {scene.annotations.length > 0 && <AnnotationLayer annotations={scene.annotations} {...annotationOpts} />}
      {overlay}
    </svg>
  )
})
