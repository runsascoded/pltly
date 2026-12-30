/**
 * The color behind a plot whose backgrounds are see-through (themed plots leave theirs to the page): its element's and
 * its ancestors' backgrounds, composited, down to the first opaque one (else white). The hover layer cases its marks in
 * it (cell outlines, point marks), where plotly's guess (white) would glare on a dark page.
 */
import { type RefObject } from 'react';
/** `null` for a background it can't read (a color in another space than sRGB's, as `oklch()`) */
export declare function backdropColor(el: Element | null): string | null;
/** `backdropColor`, read again when `<html>`'s or `<body>`'s attributes change (a theme's class or `data-theme`), or the
 *  system's color scheme; `null` while not `enabled` */
export declare function useBackdropColor(ref: RefObject<Element | null>, enabled: boolean): string | null;
