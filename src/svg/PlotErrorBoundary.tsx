/**
 * `onError` (`<SvgPlot>`, `<SvgBackend>`): a plot that fails to draw reports the error and leaves an empty frame
 * its size, so one bad chart doesn't take down the page (an uncaught render error unmounts the whole React root).
 */
import { Component, type CSSProperties, type ReactNode } from 'react'
import { toError, type ErrorReporter } from '../core/errors'

const changed = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))

interface Props {
  onError: (error: Error) => void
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
    this.props.reporter.report(error, this.props.onError)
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
  className?: string
  width?: number | string
  /** Default 450, plotly's. */
  height?: number
  style?: CSSProperties
}

/** An empty box the plot's size, in its place; `data-pltly-error` holds the message. */
export function ErrorFrame({ error, className, width = '100%', height = 450, style }: ErrorFrameProps) {
  return (
    <div className={className} style={{ width, ...style }} data-pltly-error={`${error.name}: ${error.message}`}>
      <div style={{ height }} />
    </div>
  )
}
