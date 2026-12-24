import { jsx as _jsx } from "react/jsx-runtime";
/**
 * `onError` (`<SvgPlot>`, `<SvgBackend>`): a plot that fails to draw reports the error and leaves an empty frame
 * its size, so one bad chart doesn't take down the page (an uncaught render error unmounts the whole React root).
 */
import { Component } from 'react';
import { toError } from '../core/errors.js';
const changed = (a, b) => a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
/**
 * Catches errors drawing `children`: hands them to `onError` (through `reporter`: not one like the last until the plot
 * draws), and renders `fallback` in their place until a `resetKeys` entry changes.
 */
export class PlotErrorBoundary extends Component {
    constructor() {
        super(...arguments);
        this.state = { error: null };
    }
    static getDerivedStateFromError(error) {
        return { error: toError(error) };
    }
    componentDidCatch(error) {
        this.props.reporter.report(error, this.props.onError);
    }
    componentDidUpdate(prev, prevState) {
        // (not on the update that caught the error: its keys may be the very change that broke the plot)
        if (this.state.error && prevState.error && changed(prev.resetKeys, this.props.resetKeys))
            this.setState({ error: null });
    }
    render() {
        return this.state.error ? this.props.fallback(this.state.error) : this.props.children;
    }
}
/** An empty box the plot's size, in its place; `data-pltly-error` holds the message. */
export function ErrorFrame({ error, className, width = '100%', height = 450, style }) {
    return (_jsx("div", { className: className, style: { width, ...style }, "data-pltly-error": `${error.name}: ${error.message}`, children: _jsx("div", { style: { height } }) }));
}
