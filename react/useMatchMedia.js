import { useEffect, useState } from 'react';
/**
 * Subscribe to a CSS media query and re-render when its match state flips.
 * Returns the current `matches` boolean.
 */
export function useMatchMedia(query) {
    const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
    useEffect(() => {
        if (typeof window === 'undefined')
            return;
        const mql = window.matchMedia(query);
        const on = () => setMatches(mql.matches);
        setMatches(mql.matches);
        mql.addEventListener('change', on);
        return () => mql.removeEventListener('change', on);
    }, [query]);
    return matches;
}
