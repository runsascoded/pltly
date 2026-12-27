import { describe, it, expect } from 'vitest'
import { lightBehind } from './ZoomLayer'
import { DARK_THEME, LIGHT_THEME } from '../core/theme'

describe('lightBehind (the zoom box shades dark over light, light over dark)', () => {
  const font = (color: string) => ({ family: 'sans-serif', size: 12, color })
  it('reads the plot background, else the paper\'s, else (both transparent, as themed layouts leave them) the text\'s opposite', () => {
    expect([
      // plotly's defaults: white
      lightBehind({ plotBg: '#fff', paperBg: '#fff', font: font('#444') }),
      lightBehind({ plotBg: DARK_THEME.bg, paperBg: '#fff', font: font('#444') }),
      lightBehind({ plotBg: 'transparent', paperBg: '#111', font: font('#444') }),
      lightBehind({ plotBg: 'rgba(0,0,0,0)', paperBg: '#fafafa', font: font(DARK_THEME.font) }),
      // `themedLayout`: both transparent, the page showing through
      lightBehind({ plotBg: 'transparent', paperBg: 'transparent', font: font(LIGHT_THEME.font) }),
      lightBehind({ plotBg: 'transparent', paperBg: 'transparent', font: font(DARK_THEME.font) }),
    ]).toEqual([true, false, false, true, true, false])
  })
})
