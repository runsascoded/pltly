/**
 * `pltly/react/svg`: the SVG backend, for `<Plot backend={SvgBackend}>` or on its own. Kept out of
 * `pltly/react`, so apps that only use plotly don't bundle it. Nothing here, code or types, imports plotly.js,
 * so an app that renders `<SvgBackend>` itself needn't install it (`pnpm check-dist` checks); hence `useTheme`
 * here too, as `pltly/react`'s types import plotly's.
 */
export { SvgBackend, checkSvgProps, SVG_UNSUPPORTED_PROPS } from './SvgBackend.js';
export type { SvgBackendProps, SvgCheckedProps, SvgConfig } from './SvgBackend.js';
export type { CustomHoverHandlers, PlotBaseProps } from './plot-props.js';
export { useTheme } from './useTheme.js';
export type { UseThemeOptions } from './useTheme.js';
export type { PlotTheme } from '../core/theme.js';
