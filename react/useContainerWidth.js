import { useRef, useState, useEffect } from 'react';
export function useContainerWidth() {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        // Seed with current width so plots render even in hidden/background tabs
        // where ResizeObserver callbacks are deferred
        const initialWidth = el.getBoundingClientRect().width;
        if (initialWidth > 0)
            setWidth(initialWidth);
        const observer = new ResizeObserver(entries => {
            for (const entry of entries) {
                setWidth(entry.contentRect.width);
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return { ref, width };
}
//# sourceMappingURL=useContainerWidth.js.map