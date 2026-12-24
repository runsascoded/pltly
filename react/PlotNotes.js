import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { NOTE_GLYPHS, noteColors, noteDates, } from '../core/notes.js';
import { useTheme } from './useTheme.js';
const RESET = { background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' };
/** A note's `body` (a blank line starts a paragraph) and `refs`. Links take `<PlotNotes>`' ink for the note's severity
 *  (`--pltly-note-ink`), else the text's color: the browser's own blue is unreadable on a dark note. */
export function NoteBody({ note }) {
    return (_jsxs(_Fragment, { children: [note.body?.split(/\n\s*\n/).map((p, i) => _jsx("p", { style: { margin: '0.3em 0' }, children: p }, i)), note.refs?.length ? (_jsx("ul", { className: "pltly-note-refs", style: { margin: '0.3em 0', paddingLeft: '1.2em' }, children: note.refs.map(r => _jsx("li", { children: _jsx("a", { href: r.url, target: "_blank", rel: "noreferrer", style: { color: 'var(--pltly-note-ink, inherit)' }, children: r.label }) }, r.url)) })) : null] }));
}
export function PlotNotes({ state, number, summary, empty, renderBody, dark: darkProp, colors, className, style }) {
    const { isDark } = useTheme();
    const dark = darkProp ?? isDark;
    const { notes, isOpen, isPinned, preview, endPreview, togglePin, pinAll } = state;
    if (!notes.length)
        return empty ? _jsx("div", { className: ['pltly-notes', className].filter(Boolean).join(' '), style: style, children: empty }) : null;
    const allPinned = notes.every(n => isPinned(n.id));
    return (_jsxs("div", { className: ['pltly-notes', className].filter(Boolean).join(' '), style: { fontSize: '0.85em', ...style }, children: [summary !== false && (_jsxs("button", { type: "button", className: "pltly-notes-summary", "aria-expanded": allPinned, onClick: () => pinAll(!allPinned), style: { ...RESET, opacity: 0.8 }, children: [_jsx("span", { "aria-hidden": true, children: allPinned ? '▾' : '▸' }), " ", summary ?? `Notes (${notes.length})`] })), notes.map((n, i) => {
                if (!isOpen(n.id))
                    return null;
                const severity = n.severity ?? 'info';
                const c = noteColors(severity, dark, colors);
                const pinned = isPinned(n.id);
                return (_jsxs("section", { className: `pltly-note pltly-note-${severity}${pinned ? ' pltly-note-pinned' : ''}`, "data-note": n.id, style: { border: `1px solid ${c.line}`, background: c.fill, borderRadius: 4, margin: '0.4em 0', padding: '0.4em 0.75em', ['--pltly-note-ink']: c.ink }, onMouseEnter: () => preview([n.id]), onMouseLeave: endPreview, children: [_jsxs("button", { type: "button", className: "pltly-note-header", "aria-pressed": pinned, title: pinned ? 'Unpin' : 'Pin open', onClick: () => togglePin(n.id), style: { ...RESET, display: 'flex', alignItems: 'baseline', gap: '0.5em', width: '100%', textAlign: 'left', fontWeight: 600 }, children: [_jsx("span", { className: "pltly-note-marker", style: { color: c.ink }, children: number ? number(n, i) : NOTE_GLYPHS[severity] }), _jsxs("span", { className: "pltly-note-title", style: { flex: 1 }, children: [n.title, " ", _jsxs("span", { className: "pltly-note-dates", style: { fontWeight: 400, opacity: 0.7 }, children: ["(", noteDates(n), ")"] })] }), pinned && _jsx("span", { className: "pltly-note-unpin", "aria-hidden": true, style: { opacity: 0.6 }, children: "\u2715" })] }), _jsx("div", { className: "pltly-note-body", style: { lineHeight: 1.5 }, children: renderBody ? renderBody(n) : _jsx(NoteBody, { note: n }) })] }, n.id));
            })] }));
}
