import { useState, useEffect } from 'react';
export function useBreakpoints(width, config) {
    const narrowThreshold = config?.narrow ?? 600;
    const [showThreshold, hideThreshold] = config?.side ?? [800, 750];
    const [wide, setWide] = useState(width >= showThreshold);
    useEffect(() => {
        if (width >= showThreshold)
            setWide(true);
        else if (width < hideThreshold)
            setWide(false);
    }, [width, showThreshold, hideThreshold]);
    return {
        narrow: width < narrowThreshold && width > 0,
        wide,
    };
}
//# sourceMappingURL=useBreakpoints.js.map