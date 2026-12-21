/**
 * `pltly/react/svg`: the SVG backend, for `<Plot backend={SvgBackend}>` or on its own. Kept out of
 * `pltly/react`, so apps that only use plotly don't bundle it.
 */
export { SvgBackend, checkSvgProps, SVG_UNSUPPORTED_PROPS } from './SvgBackend.js';
