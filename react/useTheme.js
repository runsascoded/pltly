import { useState, useEffect } from 'react';
import { DARK_THEME, LIGHT_THEME } from '../plotly/theme';
/**
 * Detect dark/light theme from `data-theme` attribute on `<html>` or
 * `prefers-color-scheme` media query. Re-renders on changes.
 */
export function useTheme() {
    const [isDark, setIsDark] = useState(() => detectDark());
    useEffect(() => {
        // Watch `data-theme` attribute on <html>
        const observer = new MutationObserver(() => setIsDark(detectDark()));
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme'],
        });
        // Watch `prefers-color-scheme`
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onMediaChange = () => setIsDark(detectDark());
        mq.addEventListener('change', onMediaChange);
        return () => {
            observer.disconnect();
            mq.removeEventListener('change', onMediaChange);
        };
    }, []);
    return { isDark, theme: isDark ? DARK_THEME : LIGHT_THEME };
}
function detectDark() {
    if (typeof document !== 'undefined') {
        const attr = document.documentElement.getAttribute('data-theme');
        if (attr === 'dark')
            return true;
        if (attr === 'light')
            return false;
    }
    if (typeof window !== 'undefined') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
}
//# sourceMappingURL=useTheme.js.map