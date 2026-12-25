import { isTouchEvent, pointOf, movedBeyondTap, touchSequence } from './tap.js';
/**
 * Document-level hover dismissal, renderer-agnostic: a drag/scroll (pointer moved beyond the tap
 * threshold, `./tap`) or a gesture with two fingers clears the hover even when it ends on the plot; a
 * genuine tap/click clears it unless `keep` claims the target. Returns a cleanup function.
 */
export function listenHoverDismiss({ clear, keep, settleMs, keepDrag }) {
    let settleTimer;
    // Captured so a `stopPropagation` in plotly's drag cover can't leave a
    // stale start point from an earlier gesture.
    let down = null;
    // (touch: decided when the last finger lifts)
    const touches = touchSequence();
    const onDown = (e) => {
        if (isTouchEvent(e))
            touches.down(e);
        else
            down = pointOf(e);
    };
    const handler = (e) => {
        let start = down;
        let end = pointOf(e);
        let multi = false;
        if (isTouchEvent(e)) {
            const seq = touches.up(e);
            if (!seq)
                return;
            ({ start, end, multi } = seq);
        }
        else
            down = null;
        if (multi || movedBeyondTap(start, end)) {
            if (keepDrag?.())
                return;
            clear();
            if (settleMs !== undefined) {
                clearTimeout(settleTimer);
                settleTimer = setTimeout(clear, settleMs);
            }
            return;
        }
        const target = e.target;
        if (!target || typeof target.closest !== 'function')
            return;
        if (keep(target, end))
            return;
        clear();
    };
    document.addEventListener('mousedown', onDown, { capture: true });
    document.addEventListener('touchstart', onDown, { capture: true, passive: true });
    document.addEventListener('mouseup', handler);
    document.addEventListener('touchend', handler);
    return () => {
        clearTimeout(settleTimer);
        document.removeEventListener('mousedown', onDown, { capture: true });
        document.removeEventListener('touchstart', onDown, { capture: true });
        document.removeEventListener('mouseup', handler);
        document.removeEventListener('touchend', handler);
    };
}
