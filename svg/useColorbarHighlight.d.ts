/**
 * `<SvgPlot>`'s colorbar highlight (`colorbar.highlight`): the state (a trace's bar, at a value), its handlers (the
 * mouse over the bar, a touch drag along it or a finger held on it, its arrow keys), and `onColorbarHover`.
 */
import { type RefObject, type SVGProps } from 'react';
import type { ColorbarScene } from './colorbar.js';
import { type ColorbarHoverEvent } from './colorbarHighlight.js';
import type { Scene } from './scene.js';
/** A highlight: trace `trace`'s colorbar, at value `z` */
export interface ColorbarActive {
    trace: number;
    z: number;
}
/** What `SceneSvg` draws a colorbar highlight from */
export interface ColorbarRenderOpts {
    active?: ColorbarActive | null;
    /** What the cells that don't match fade to (default 0.3) */
    fadeOpacity?: number;
    /** The marker's text (default: the bar's tick format, with more digits) */
    label?: (z: number, curveNumber: number) => string;
    /** The trace whose bar has keyboard focus (its ring) */
    focused?: number | null;
    /** An interactive bar's handlers and ARIA attributes */
    props?: (cb: ColorbarScene) => SVGProps<SVGGElement> | undefined;
}
/** The default marker text: the value to the digits a pixel of the bar tells apart, in the bar's tick format */
export declare function defaultColorbarLabel(cb: ColorbarScene, z: number): string;
/** ms a finger held still on a bar takes to show the value under it */
export declare const COLORBAR_HOLD_MS = 250;
export declare function useColorbarHighlight(scene: Scene | null, container: RefObject<HTMLElement | null>, { fadeOpacity, colorbarLabel, onColorbarHover }: {
    fadeOpacity: number;
    colorbarLabel?: (z: number, curveNumber: number) => string;
    onColorbarHover?: (e: ColorbarHoverEvent | null) => void;
}): ColorbarRenderOpts;
