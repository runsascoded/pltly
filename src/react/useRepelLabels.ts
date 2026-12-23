import { useMemo } from 'react'
import { repelLabels, type RepelAnnotation } from '../plotly/repel'
import type { RepelPoint, RepelOptions, RepelLayout } from '../plotly/repel-types'

export function useRepelLabels(
  points: RepelPoint[],
  options: RepelOptions,
): {
  annotations: RepelAnnotation[]
  layout: RepelLayout
} {
  return useMemo(() => {
    const { annotations, layout } = repelLabels(points, options)
    return { annotations, layout }
  }, [points, options])
}
