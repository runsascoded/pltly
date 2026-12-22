/** Theme colors, with no plotly types: `useTheme` resolves them, and `pltly/react/svg` exports it. */
export interface PlotTheme {
  bg: string
  font: string
  grid: string
  annFont: string
  annBg: string
}

export const DARK_THEME: PlotTheme = {
  bg: '#1a1a2e',
  font: '#e4e4e4',
  grid: '#3a3a5a',
  annFont: '#e4e4e4',
  annBg: 'rgba(26, 26, 46, 0.8)',
}

export const LIGHT_THEME: PlotTheme = {
  bg: '#ffffff',
  font: '#212529',
  grid: '#e9ecef',
  annFont: '#212529',
  annBg: 'rgba(255, 255, 255, 0.8)',
}
