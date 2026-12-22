import { useEffect, useState } from 'react';
/** Either backend's plot area (the `xy` subplot). */
const PLOT_AREA = '.nsewdrag[data-subplot="xy"], .pltly-plot-bg';
/** Before the plot first draws: the window's width less typical margins. */
function guess() {
    if (typeof window === 'undefined')
        return 0;
    const { innerWidth: w } = window;
    return Math.max(0, w - (w < 600 ? 60 : 120));
}
/**
 * The px width of the plot area (between the axes) of the `<Plot>` inside `target` (a ref, or the element), updated
 * when it re-renders or resizes. For layouts that adapt to it, e.g. `fitTicks` and `legendBelow`: those change the
 * plot's height, not its width, so this settles in one pass. `initial`: the width to assume before the plot first
 * draws (default: the window's, less typical margins). A ref's element may mount after this hook does (a plot shown
 * once its data loads): it's looked up again after each render.
 */
export function usePlotAreaWidth(target, initial = guess) {
    const [width, setWidth] = useState(initial);
    const [el, setEl] = useState(null);
    useEffect(() => setEl(target && 'current' in target ? target.current : target));
    useEffect(() => {
        if (!el)
            return;
        let frame = 0;
        const measure = () => {
            frame = 0;
            const w = Math.round(el.querySelector(PLOT_AREA)?.getBoundingClientRect().width ?? 0);
            if (w > 0)
                setWidth(w);
        };
        const schedule = () => { if (!frame)
            frame = requestAnimationFrame(measure); };
        measure();
        const mutations = new MutationObserver(schedule);
        mutations.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['width'] });
        const resizes = new ResizeObserver(schedule);
        resizes.observe(el);
        return () => {
            mutations.disconnect();
            resizes.disconnect();
            if (frame)
                cancelAnimationFrame(frame);
        };
    }, [el]);
    return width;
}
