/**
 * The hover dock's readout (`useHoverDock`, `HoverDock.tsx`): the chart's table at the hovered or pinned x
 * (`figureTable`), or a heatmap's cells, in its box. Loaded when a chart first docks (`lazy.tsx`): apps that never
 * dock don't load it, nor `pltly/core/table`.
 */
import { type CSSProperties } from 'react';
import { type TableLayout, type TableTrace } from '../core/table.js';
import { type CellRef } from '../interaction/cells.js';
import type { HoverDockOptions } from './HoverDock.js';
export interface DockPanelProps {
    /** The dock's box (its height fixed), also the placeholder's while this loads */
    box: CSSProperties;
    /** `hover: 'float'`: over the chart, on the page's background, and nothing at rest */
    floating?: boolean;
    data: readonly TableTrace[];
    layout?: TableLayout;
    dock: HoverDockOptions;
    /** A heatmap's: cells, not an x */
    cells: boolean;
    /** Rows' keys (`cellKey`) */
    hovered: string | null;
    pinned: string | null;
    hoveredCell: CellRef | null;
    pinnedCell: CellRef | null;
    /** A device with no hover (the hint says "Tap") */
    noHover: boolean;
    unpin: () => void;
}
export default function DockPanel({ box, floating, data, layout, dock, cells, hovered, pinned, hoveredCell, pinnedCell, noHover, unpin }: DockPanelProps): import("react/jsx-runtime").JSX.Element | null;
