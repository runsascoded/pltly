declare module 'react-plotly.js' {
  import type { Component } from 'react'
  import type { Layout, Config, PlotData } from 'plotly.js'

  interface PlotParams {
    data: Array<Partial<PlotData>>
    layout?: Partial<Layout>
    config?: Partial<Config>
    style?: React.CSSProperties
    useResizeHandler?: boolean
    onInitialized?: () => void
    onUpdate?: () => void
    onLegendClick?: (data: unknown) => boolean
    onLegendDoubleClick?: () => boolean
  }

  class Plot extends Component<PlotParams> {}
  export default Plot
}
