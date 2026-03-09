import { useMemo } from 'react';
import { repelLabels } from '../plotly/repel';
export function useRepelLabels(points, options) {
    return useMemo(() => {
        const { annotations, layout } = repelLabels(points, options);
        return { annotations, layout };
    }, [points, options]);
}
//# sourceMappingURL=useRepelLabels.js.map