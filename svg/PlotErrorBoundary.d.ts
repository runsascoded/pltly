/**
 * A plot that fails to draw (`<SvgPlot>`, `<SvgBackend>`): a frame its size, saying so, stands in, so one bad chart
 * doesn't take down the page (an uncaught render error unmounts the whole React root). On by default; `onError`
 * hears of each failure, and `onError={false}` throws instead.
 */
import { Component, type CSSProperties, type ReactNode } from 'react';
import { type ErrorReporter } from '../core/errors.js';
/** What a plot that failed to draw shows, in a box its size: content, or a function of the error. */
export type ErrorFallback = ReactNode | ((error: Error) => ReactNode);
interface Props {
    /** The app's handler, if any (React logs the error either way). */
    onError?: (error: Error) => void;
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
    /** In place of the default contents (a line saying the chart couldn't be drawn, and the error below it); `null`
     *  leaves the box empty. */
    fallback?: ErrorFallback;
    /** The plot's `layout.font`: the default contents' color and family (else the page's). */
    font?: {
        color?: string;
        family?: string;
    };
    className?: string;
    width?: number | string;
    /** Default 450, plotly's. */
    height?: number;
    style?: CSSProperties;
}
/** A box the plot's size, in its place, with `fallback` (or the default contents) centered in it;
 *  `data-pltly-error` holds the error (`'<name>: <message>'`). */
export declare function ErrorFrame({ error, fallback, font, className, width, height, style }: ErrorFrameProps): import("react/jsx-runtime").JSX.Element;
export {};
