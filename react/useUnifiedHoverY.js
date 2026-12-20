import { useEffect } from 'react';
/**
 * Plotly backend of `<Plot unifiedHoverY>`: keeps the unified hover box's top at `y` px from the
 * figure's top. plotly sets the box's `transform` attribute on every move; a CSS `transform` wins
 * over it, so each change is corrected before it's painted.
 */
export function useUnifiedHoverY(ref, y) {
    useEffect(() => {
        const container = ref.current;
        if (!container || y === undefined)
            return;
        const box = () => container.querySelector('.hoverlayer g.legend');
        const pin = () => {
            const g = box();
            const x = g?.getAttribute('transform')?.match(/translate\(([-\d.]+)/)?.[1];
            if (g && x !== undefined)
                g.style.transform = `translate(${x}px, ${y}px)`;
        };
        pin();
        const observer = new MutationObserver(pin);
        observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['transform'] });
        return () => {
            observer.disconnect();
            const g = box();
            if (g)
                g.style.transform = '';
        };
    }, [ref, y]);
}
