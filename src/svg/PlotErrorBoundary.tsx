/**
 * A plot that fails to draw (`<SvgPlot>`, `<SvgBackend>`): a frame its size, saying so, stands in, so one bad chart
 * doesn't take down the page (an uncaught render error unmounts the whole React root). On by default; `onError`
 * hears of each failure, and `onError={false}` throws instead.
 */
import { Component, type CSSProperties, type ReactNode } from 'react'
import { toError, type ErrorReporter } from '../core/errors'

const changed = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))

/** What a plot that failed to draw shows, in a box its size: content, or a function of the error. */
export type ErrorFallback = ReactNode | ((error: Error) => ReactNode)

interface Props {
  /** The app's handler, if any (React logs the error either way). */
  onError?: (error: Error) => void
  /** Hands the errors to `onError`; the plot `clear()`s it when it draws (not when it renders: a plot remounted
   *  after an error renders before it has a size, and fails only once it does). */
  reporter: ErrorReporter
  /** The inputs that can fix a failure: when one changes (by identity), the plot draws again. */
  resetKeys: readonly unknown[]
  fallback: (error: Error) => ReactNode
  children: ReactNode
}

interface State { error: Error | null }

/**
 * Catches errors drawing `children`: hands them to `onError` (through `reporter`: not one like the last until the plot
 * draws), and renders `fallback` in their place until a `resetKeys` entry changes.
 */
export class PlotErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: toError(error) }
  }

  componentDidCatch(error: unknown) {
    if (this.props.onError) this.props.reporter.report(error, this.props.onError)
  }

  componentDidUpdate(prev: Props, prevState: State) {
    // (not on the update that caught the error: its keys may be the very change that broke the plot)
    if (this.state.error && prevState.error && changed(prev.resetKeys, this.props.resetKeys)) this.setState({ error: null })
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children
  }
}

export interface ErrorFrameProps {
  error: Error
  /** In place of the default contents (a line saying the chart couldn't be drawn, and the error below it); `null`
   *  leaves the box empty. */
  fallback?: ErrorFallback
  /** The plot's `layout.font`: the default contents' color and family (else the page's). */
  font?: { color?: string, family?: string }
  className?: string
  width?: number | string
  /** Default 450, plotly's. */
  height?: number
  style?: CSSProperties
}

const BOX: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  boxSizing: 'border-box',
  padding: 8,
  overflow: 'hidden',
  textAlign: 'center',
}

/** A box the plot's size, in its place, with `fallback` (or the default contents) centered in it;
 *  `data-pltly-error` holds the error (`'<name>: <message>'`). */
export function ErrorFrame({ error, fallback, font, className, width = '100%', height = 450, style }: ErrorFrameProps) {
  const id = `${error.name}: ${error.message}`
  const contents = fallback === undefined
    ? <>
      <div style={{ fontSize: 14, opacity: 0.6 }}>This chart couldn't be drawn</div>
      <div style={{ fontSize: 12, opacity: 0.45 }}>{id}</div>
    </>
    : typeof fallback === 'function' ? fallback(error) : fallback
  return (
    <div className={className} style={{ width, ...style }} data-pltly-error={id}>
      <div className="pltly-error" style={{ ...BOX, height, color: font?.color, fontFamily: font?.family }}>{contents}</div>
    </div>
  )
}
