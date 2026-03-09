import { useMemo } from 'react'
import type { Annotations } from 'plotly.js'
import { repelLabels } from '../plotly/repel'
import type { RepelPoint, RepelOptions, RepelLayout } from '../plotly/repel-types'

export function useRepelLabels(
  points: RepelPoint[],
  options: RepelOptions,
): {
  annotations: Partial<Annotations>[]
  layout: RepelLayout
} {
  return useMemo(() => {
    const { annotations, layout } = repelLabels(points, options)
    return { annotations, layout }
  }, [points, options])
}
