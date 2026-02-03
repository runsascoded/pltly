import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function AggregationControl({ window, validWindows, onWindowChange, isAuto, pxOptions = [1, 2, 4, 8], targetPx = 4, onTargetPxChange, smoothingSize = 0, onSmoothingChange, smoothingOptions, className, }) {
    return (_jsxs("div", { className: className, style: { display: 'flex', gap: '1rem', alignItems: 'center' }, children: [_jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' }, children: [_jsx("span", { children: "Window:" }), _jsxs("select", { value: isAuto ? 'auto' : window.size, onChange: e => {
                            const val = e.target.value;
                            if (val === 'auto') {
                                onWindowChange('auto');
                            }
                            else {
                                const w = validWindows.find(w => w.size === Number(val));
                                if (w)
                                    onWindowChange(w);
                            }
                        }, children: [_jsxs("option", { value: "auto", children: ["Auto (", window.label, ")"] }), validWindows.map(w => (_jsx("option", { value: w.size, children: w.label }, w.size)))] })] }), isAuto && onTargetPxChange && (_jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' }, children: [_jsx("span", { children: "Density:" }), _jsx("select", { value: targetPx, onChange: e => onTargetPxChange(Number(e.target.value)), children: pxOptions.map(px => (_jsxs("option", { value: px, children: [px, "px/pt"] }, px))) })] })), onSmoothingChange && smoothingOptions && (_jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' }, children: [_jsx("span", { children: "Smooth:" }), _jsxs("select", { value: smoothingSize, onChange: e => onSmoothingChange(Number(e.target.value)), children: [_jsx("option", { value: 0, children: "Off" }), smoothingOptions.map(w => (_jsx("option", { value: w.size, children: w.label }, w.size)))] })] }))] }));
}
//# sourceMappingURL=AggregationControl.js.map