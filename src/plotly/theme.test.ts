import { describe, it, expect } from 'vitest'
import { DARK_THEME, LIGHT_THEME, themedHoverLabel, themedLayout } from './theme'

describe('PlotTheme', () => {
  it('DARK_THEME has dark background', () => {
    expect(DARK_THEME.bg).toBe('#1a1a2e')
    expect(DARK_THEME.font).toBe('#e4e4e4')
  })
  it('LIGHT_THEME has light background', () => {
    expect(LIGHT_THEME.bg).toBe('#ffffff')
    expect(LIGHT_THEME.font).toBe('#212529')
  })
})

describe('themedLayout', () => {
  it('uses transparent backgrounds by default', () => {
    const layout = themedLayout(DARK_THEME)
    expect(layout.paper_bgcolor).toBe('transparent')
    expect(layout.plot_bgcolor).toBe('transparent')
    expect(layout.font).toEqual({ color: '#e4e4e4' })
    expect(layout.xaxis).toEqual({ gridcolor: '#3a3a5a', linecolor: '#3a3a5a', zerolinecolor: '#3a3a5a' })
    expect(layout.yaxis).toEqual({ gridcolor: '#3a3a5a', linecolor: '#3a3a5a', zerolinecolor: '#3a3a5a' })
  })
  it('applies font color from theme', () => {
    const layout = themedLayout(LIGHT_THEME)
    expect(layout.paper_bgcolor).toBe('transparent')
    expect(layout.font).toEqual({ color: '#212529' })
  })
})

describe('themedHoverLabel', () => {
  const themed = { ...themedLayout(DARK_THEME), hovermode: 'x unified' as const }
  it("a unified box over a transparent paper and legend: the theme's background (plotly: white)", () => {
    expect(themedHoverLabel(themed, DARK_THEME)).toEqual({ ...themed, hoverlabel: { bgcolor: '#1a1a2e' } })
    const own = { ...themed, hoverlabel: { bordercolor: '#888', font: { size: 11 } }, legend: { bgcolor: 'rgba(0,0,0,0)' } }
    expect(themedHoverLabel(own, DARK_THEME)).toEqual({ ...own, hoverlabel: { bordercolor: '#888', font: { size: 11 }, bgcolor: '#1a1a2e' } })
  })
  it('kept: its own background, an opaque paper or legend, no paper color, or no unified box', () => {
    const kept = [
      { ...themed, hoverlabel: { bgcolor: '#222' } },
      { ...themed, paper_bgcolor: '#101010' },
      { ...themed, legend: { bgcolor: '#101010' } },
      { hovermode: 'x unified' },
      { ...themed, hovermode: 'x' },
      { ...themed, hovermode: undefined },
    ]
    expect(kept.map(l => themedHoverLabel(l, DARK_THEME))).toEqual(kept)
  })
})
