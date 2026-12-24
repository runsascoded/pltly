/**
 * `onError` (`<SvgPlot>`, `<SvgBackend>`): a plot that fails to draw reports the error and leaves an empty frame
 * its size, so one bad chart doesn't take down the page (an uncaught render error unmounts the whole React root).
 */
import { Component, type CSSProperties, type ReactNode } from 'react';
import { type ErrorReporter } from '../core/errors.js';
interface Props {
    onError: (error: Error) => void;
    /** Hands the errors to `onError`; the plot `clear()`s it when it draws (not when it renders: a plot remounted
     *  after an error renders before it has a size, and fails only once it does). */
    reporter: ErrorReporter;
    /** The inputs that can fix a failure: when one changes (by identity), the plot draws again. */
    resetKeys: readonly unknown[];
    fallback: (error: Error) => ReactNode;
    children: ReactNode;
}
interface State {
    error: Error | null;
}
/**
 * Catches errors drawing `children`: hands them to `onError` (through `reporter`: not one like the last until the plot
 * draws), and renders `fallback` in their place until a `resetKeys` entry changes.
 */
export declare class PlotErrorBoundary extends Component<Props, State> {
    state: State;
    static getDerivedStateFromError(error: unknown): State;
    componentDidCatch(error: unknown): void;
    componentDidUpdate(prev: Props, prevState: State): void;
    render(): ReactNode;
}
export interface ErrorFrameProps {
    error: Error;
    className?: string;
    width?: number | string;
    /** Default 450, plotly's. */
    height?: number;
    style?: CSSProperties;
}
/** An empty box the plot's size, in its place; `data-pltly-error` holds the message. */
export declare function ErrorFrame({ error, className, width, height, style }: ErrorFrameProps): import("react/jsx-runtime").JSX.Element;
export {};
