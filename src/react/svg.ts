/**
 * `pltly/react/svg`: the SVG backend, for `<Plot backend={SvgBackend}>` or on its own. Kept out of
 * `pltly/react`, so apps that only use plotly don't bundle it. Nothing here, code or types, imports plotly.js,
 * so an app that renders `<SvgBackend>` itself needn't install it (`pnpm check-dist` checks); hence `useTheme`
 * here too, as `pltly/react`'s types import plotly's.
 */
export { SvgBackend, checkSvgProps, SVG_UNSUPPORTED_PROPS } from './SvgBackend'
export type { SvgBackendProps, SvgCheckedProps, SvgConfig } from './SvgBackend'
export type { CustomHoverHandlers, PlotBaseProps } from './plot-props'
export { useTheme } from './useTheme'
export type { UseThemeOptions } from './useTheme'
export type { PlotTheme } from '../core/theme'
