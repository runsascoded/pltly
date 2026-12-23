/**
 * `layout.annotations` (see `annotations.ts`): text boxes with their connector lines, `hovertext`
 * labels, and click / hover events for the ones with `captureevents`.
 */
import { useState } from 'react'
import { defined } from '../core/defined'
import { ANNOTATION_DEFAULTS, type AnnotationScene } from './annotations'
import type { AnnotationLayout } from './schema'
import { TextAt } from './TextLines'

/** plotly `plotly_clickannotation` / `plotly_hoverannotation` / `plotly_unhoverannotation` data. */
export interface AnnotationEvent {
  /** Index in `layout.annotations`. */
  index: number
  annotation: AnnotationLayout
  /** `annotation`, with plotly's defaults for what it leaves unset. */
  fullAnnotation: AnnotationLayout
  event?: Event
}

/** Events of annotations with `captureevents` (on by default with `hovertext`). */
export interface AnnotationHandlers {
  onClickAnnotation?: (e: AnnotationEvent) => void
  onHoverAnnotation?: (e: AnnotationEvent) => void
  onUnhoverAnnotation?: (e: AnnotationEvent) => void
}

export interface AnnotationLayerProps {
  annotations: readonly AnnotationScene[]
  /** The caller's `layout.annotations`, for events. */
  inputs?: readonly AnnotationLayout[]
  handlers?: AnnotationHandlers
}

export function AnnotationLayer({ annotations, inputs, handlers }: AnnotationLayerProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const emit = (handler: ((e: AnnotationEvent) => void) | undefined, index: number, event: Event) => {
    const annotation = inputs?.[index] ?? {}
    handler?.({ index, annotation, fullAnnotation: { ...ANNOTATION_DEFAULTS, ...defined(annotation) }, event })
  }
  const label = annotations.find(a => a.i === hovered)?.hover
  return (
    <g className="pltly-annotations">
      {annotations.map(a => {
        const { i, bg, text, arrow } = a
        const events = a.captureEvents && {
          pointerEvents: 'all' as const,
          style: { cursor: 'pointer' },
          onClick: (e: React.MouseEvent) => emit(handlers?.onClickAnnotation, i, e.nativeEvent),
          onMouseEnter: (e: React.MouseEvent) => {
            setHovered(i)
            emit(handlers?.onHoverAnnotation, i, e.nativeEvent)
          },
          onMouseLeave: (e: React.MouseEvent) => {
            setHovered(null)
            emit(handlers?.onUnhoverAnnotation, i, e.nativeEvent)
          },
        }
        return (
          <g key={i} className="pltly-annotation" data-index={i} opacity={a.opacity === 1 ? undefined : a.opacity} pointerEvents="none">
            <g className="pltly-annotation-text" transform={`${a.rotate ? `rotate(${a.rotate.angle},${a.rotate.cx},${a.rotate.cy}) ` : ''}translate(${a.x},${a.y})`} {...events}>
              <rect x={bg.x} y={bg.y} width={bg.width} height={bg.height} fill={bg.fill} stroke={bg.strokeWidth ? bg.stroke : undefined} strokeWidth={bg.strokeWidth || undefined} />
              <TextAt t={text} />
            </g>
            {arrow && <line className="pltly-annotation-line" x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2} stroke={arrow.color} strokeWidth={arrow.width} />}
          </g>
        )
      })}
      {label && (
        <g className="pltly-hover-label" transform={`translate(${label.x},${label.y})`} pointerEvents="none">
          <path d={label.path} fill={label.fill} stroke={label.stroke} strokeWidth={1} />
          <TextAt t={label.text} className="nums" />
        </g>
      )}
    </g>
  )
}
