import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `layout.annotations` (see `annotations.ts`): text boxes with their connector lines, `hovertext`
 * labels, and click / hover events for the ones with `captureevents`.
 */
import { useState } from 'react';
import { defined } from '../core/defined.js';
import { ANNOTATION_DEFAULTS } from './annotations.js';
import { TextAt } from './TextLines.js';
export function AnnotationLayer({ annotations, inputs, handlers }) {
    const [hovered, setHovered] = useState(null);
    const emit = (handler, index, event) => {
        const annotation = inputs?.[index] ?? {};
        handler?.({ index, annotation, fullAnnotation: { ...ANNOTATION_DEFAULTS, ...defined(annotation) }, event });
    };
    const label = annotations.find(a => a.i === hovered)?.hover;
    return (_jsxs("g", { className: "pltly-annotations", children: [annotations.map(a => {
                const { i, bg, text, arrow } = a;
                const events = a.captureEvents && {
                    pointerEvents: 'all',
                    style: { cursor: 'pointer' },
                    onClick: (e) => emit(handlers?.onClickAnnotation, i, e.nativeEvent),
                    onMouseEnter: (e) => {
                        setHovered(i);
                        emit(handlers?.onHoverAnnotation, i, e.nativeEvent);
                    },
                    onMouseLeave: (e) => {
                        setHovered(null);
                        emit(handlers?.onUnhoverAnnotation, i, e.nativeEvent);
                    },
                };
                return (_jsxs("g", { className: "pltly-annotation", "data-index": i, opacity: a.opacity === 1 ? undefined : a.opacity, pointerEvents: "none", children: [_jsxs("g", { className: "pltly-annotation-text", transform: `${a.rotate ? `rotate(${a.rotate.angle},${a.rotate.cx},${a.rotate.cy}) ` : ''}translate(${a.x},${a.y})`, ...events, children: [_jsx("rect", { x: bg.x, y: bg.y, width: bg.width, height: bg.height, fill: bg.fill, stroke: bg.strokeWidth ? bg.stroke : undefined, strokeWidth: bg.strokeWidth || undefined }), _jsx(TextAt, { t: text })] }), arrow && _jsx("line", { className: "pltly-annotation-line", x1: arrow.x1, y1: arrow.y1, x2: arrow.x2, y2: arrow.y2, stroke: arrow.color, strokeWidth: arrow.width })] }, i));
            }), label && (_jsxs("g", { className: "pltly-hover-label", transform: `translate(${label.x},${label.y})`, pointerEvents: "none", children: [_jsx("path", { d: label.path, fill: label.fill, stroke: label.stroke, strokeWidth: 1 }), _jsx(TextAt, { t: label.text, className: "nums" })] }))] }));
}
