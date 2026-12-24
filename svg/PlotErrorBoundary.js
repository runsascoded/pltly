import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * A plot that fails to draw (`<SvgPlot>`, `<SvgBackend>`): a frame its size, saying so, stands in, so one bad chart
 * doesn't take down the page (an uncaught render error unmounts the whole React root). On by default; `onError`
 * hears of each failure, and `onError={false}` throws instead.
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
        if (this.props.onError)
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
const BOX = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    boxSizing: 'border-box',
    padding: 8,
    overflow: 'hidden',
    textAlign: 'center',
};
/** A box the plot's size, in its place, with `fallback` (or the default contents) centered in it;
 *  `data-pltly-error` holds the error (`'<name>: <message>'`). */
export function ErrorFrame({ error, fallback, font, className, width = '100%', height = 450, style }) {
    const id = `${error.name}: ${error.message}`;
    const contents = fallback === undefined
        ? _jsxs(_Fragment, { children: [_jsx("div", { style: { fontSize: 14, opacity: 0.6 }, children: "This chart couldn't be drawn" }), _jsx("div", { style: { fontSize: 12, opacity: 0.45 }, children: id })] })
        : typeof fallback === 'function' ? fallback(error) : fallback;
    return (_jsx("div", { className: className, style: { width, ...style }, "data-pltly-error": id, children: _jsx("div", { className: "pltly-error", style: { ...BOX, height, color: font?.color, fontFamily: font?.family }, children: contents }) }));
}
