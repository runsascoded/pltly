// Fixtures for the backend interaction-parity page (`svg-interact.tsx`) and spec
// (`e2e/svg-interaction-parity.spec.ts`): `<Plot>` props rendered by both backends.
import type { PlotProps } from 'pltly/react'
import { lineData, shadowData, recolorData, multiData, barData, baseLayout } from './fixtures'
import { HHVS_WIDTH, hhvsProps } from './hhvs-fixtures'

export interface InteractFixture {
  id: string
  title: string
  note: string
  props: Omit<PlotProps, 'backend' | 'onActiveTraceChange'>
  /** Container width (default 600). */
  width?: number
}

/** plotly's legend treats a second click within `doubleClickDelay` (default 300ms) as a double-click;
 *  a short delay lets the parity spec click different items in quick succession. The SVG backend
 *  has no double-click timer (`config.doubleClickDelay` is a no-op there). */
const config = { doubleClickDelay: 50 }

const FIXTURE_LIST: InteractFixture[] = [
  { id: 'default-fade', title: 'Default opacity fade', note: 'no styles: inactive traces fade to opacity 0.3', props: { data: lineData, layout: baseLayout } },
  {
    id: 'line-emphasis',
    title: 'activeStyle / inactiveStyle',
    note: 'active line width 5; inactive grey width 1',
    props: { data: lineData, layout: baseLayout, activeStyle: () => ({ line: { width: 5 } }), inactiveStyle: () => ({ line: { color: '#bbb', width: 1 } }) },
  },
  { id: 'fade-opacity', title: 'fadeOpacity', note: '`fadeOpacity: 0.5`', props: { data: lineData, layout: baseLayout, fadeOpacity: 0.5 } },
  { id: 'shadow-fade', title: 'Shadow traces (one visible member)', note: 'hover C: all three B segments fade', props: { data: shadowData, layout: baseLayout } },
  { id: 'shadow-recolor', title: 'Different-color shadow', note: 'hover Q: P and its lighter-blue shadow fade', props: { data: recolorData, layout: baseLayout } },
  { id: 'shadow-multi', title: 'Color-disambiguated shadows', note: 'hover TL: VL + VL-old fade, TL + TL-old stay', props: { data: multiData, layout: baseLayout } },
  { id: 'bar-fade', title: 'Bars: fade', note: 'inactiveStyle opacity 0.3', props: { data: barData, layout: baseLayout, inactiveStyle: () => ({ opacity: 0.3 }) } },
  {
    id: 'bar-active-width',
    title: 'Bars: active width',
    note: 'active trace `width: 0.25` (axis ranges stay pinned, as plotly pins them after a restyle)',
    props: { data: barData, layout: baseLayout, activeStyle: () => ({ width: 0.25 }), inactiveStyle: () => ({ opacity: 0.3 }) },
  },
  {
    id: 'bar-active-wide',
    title: 'Bars: active width beyond the autorange',
    note: 'active trace `width: 1.6` would widen the x autorange; plotly pins the ranges after the restyle, so the axes stay put',
    props: { data: barData, layout: baseLayout, activeStyle: () => ({ width: 1.6 }) },
  },
  { id: 'hide-lines', title: "soloMode: 'hide' (lines)", note: 'non-active traces become legendonly; y autoranges over the rest', props: { data: lineData, layout: baseLayout, soloMode: 'hide' } },
  {
    id: 'hide-bars-stacked',
    title: "soloMode: 'hide' (stacked bars, pinned y range)",
    note: 'solo overrides the pinned `yaxis.range` with autorange',
    props: { data: barData, layout: { ...baseLayout, barmode: 'stack', yaxis: { autorange: false, range: [0, 50] } }, soloMode: 'hide' },
  },
  {
    id: 'annotation-events',
    title: 'Annotation events',
    note: 'the boxed `1` captures events and has a `hovertext` label; the other annotation lets the plot hover through',
    props: {
      data: lineData,
      layout: {
        ...baseLayout,
        annotations: [
          { xref: 'paper', yref: 'paper', x: 0.2, y: 0.8, text: 'plain', showarrow: false },
          { xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, text: '1', showarrow: false, bordercolor: '#a67c1a', borderwidth: 1, borderpad: 6, bgcolor: '#fff', hovertext: 'A note<br>on two lines', captureevents: true },
        ],
      },
    },
  },
  ...(['pct', 'count'] as const).map(view => ({
    id: `hhvs-${view}`,
    title: `household-vehicles Explorer, view \`${view}\``,
    note: `Explorer's \`<Plot>\` props: 5 stacked buckets over 30 category bars, centered legend below, −45° labels + automargin (${HHVS_WIDTH}px wide)`,
    props: hhvsProps(view),
    width: HHVS_WIDTH,
  })),
]

export const FIXTURES: InteractFixture[] = FIXTURE_LIST.map(fx => ({ ...fx, props: { ...fx.props, config: { ...config, ...fx.props.config } } }))
