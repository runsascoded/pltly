/**
 * UI control for window selection and smoothing.
 *
 * Reference: ~/c/awair/www/src/components/AggregationControl.tsx
 */

import React from 'react'
import { WindowConfig } from '../core/windows'

export interface AggregationControlProps {
  /** Current window */
  window: WindowConfig
  /** Available windows */
  validWindows: WindowConfig[]
  /** Callback when window changes */
  onWindowChange: (window: WindowConfig | 'auto') => void
  /** Whether auto mode is active */
  isAuto: boolean
  /** Target px per point options */
  pxOptions?: number[]
  /** Current px per point (for auto mode) */
  targetPx?: number
  /** Callback when px changes */
  onTargetPxChange?: (px: number) => void
  /** Smoothing window size (0 = disabled) */
  smoothingSize?: number
  /** Callback when smoothing changes */
  onSmoothingChange?: (size: number) => void
  /** Smoothing options */
  smoothingOptions?: WindowConfig[]
  /** Additional className */
  className?: string
}

export function AggregationControl({
  window,
  validWindows,
  onWindowChange,
  isAuto,
  pxOptions = [1, 2, 4, 8],
  targetPx = 4,
  onTargetPxChange,
  smoothingSize = 0,
  onSmoothingChange,
  smoothingOptions,
  className,
}: AggregationControlProps): JSX.Element {
  return (
    <div className={className} style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
      {/* Window selector */}
      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span>Window:</span>
        <select
          value={isAuto ? 'auto' : window.size}
          onChange={e => {
            const val = e.target.value
            if (val === 'auto') {
              onWindowChange('auto')
            } else {
              const w = validWindows.find(w => w.size === Number(val))
              if (w) onWindowChange(w)
            }
          }}
        >
          <option value="auto">Auto ({window.label})</option>
          {validWindows.map(w => (
            <option key={w.size} value={w.size}>
              {w.label}
            </option>
          ))}
        </select>
      </label>

      {/* Px per point (for auto mode) */}
      {isAuto && onTargetPxChange && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span>Density:</span>
          <select
            value={targetPx}
            onChange={e => onTargetPxChange(Number(e.target.value))}
          >
            {pxOptions.map(px => (
              <option key={px} value={px}>
                {px}px/pt
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Smoothing */}
      {onSmoothingChange && smoothingOptions && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span>Smooth:</span>
          <select
            value={smoothingSize}
            onChange={e => onSmoothingChange(Number(e.target.value))}
          >
            <option value={0}>Off</option>
            {smoothingOptions.map(w => (
              <option key={w.size} value={w.size}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
