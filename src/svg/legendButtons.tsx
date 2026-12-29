/**
 * `legendButtons` (pltly's; the SVG backend's): buttons on each legend item, in place of its swatch. Each is an icon
 * with its own hit region, tip, click and `aria-pressed`: e.g. an eye that shows or hides its item's marks, and an
 * app's own action on the item. Stock icons: `eyeIcon`, `alignIcon`.
 */
import type { ReactNode } from 'react'
import type { LegendTipItem } from '../interaction/legend-targets'

/** What a button's icon is drawn from */
export interface LegendButtonState {
  /** Pressed (`aria-pressed`): a `'toggle'` button's while its item shows, a `'pin'` button's while its item is
   *  pinned, else as the button's `pressed` says */
  pressed: boolean
  /** The pointer's on it (a finger: while it's down) */
  hovered: boolean
  /** Its item's toggled off */
  hidden: boolean
  /** Its item's color (its swatch's) */
  color: string
  /** The legend's text color */
  textColor: string
  /** Its box's side, px: the icon draws in `[0, size]²` */
  size: number
}

export interface LegendButton {
  /** Names it in `onLegendItem`'s events (`button`), and to `LegendButtons.label` */
  key: string
  /** Its accessible name, after its item's (`"<item>: <label>"`) */
  label: string
  /** Its icon, in a `size`-px square at (0, 0) */
  icon: (state: LegendButtonState) => ReactNode
  /** Built in: `'toggle'` shows / hides its item (as `legend.swatch.click: 'toggle'`), `'pin'` pins it */
  click?: 'toggle' | 'pin'
  /** On a click (or Enter / Space): the app's action, before the built-in one */
  onClick?: (item: LegendTipItem) => void
  /** Pressed (`aria-pressed`, and its icon's state), for a button without a built-in click: the app's state */
  pressed?: (item: LegendTipItem) => boolean
  /** Its tip, from its item's state (asked again as that changes); the keyboard's `aria-description` */
  tip?: (item: LegendTipItem) => string | null | undefined
}

/** Buttons on each legend item (but "Hide all"), in place of its swatch: `<SvgPlot legendButtons>` */
export interface LegendButtons {
  /** Left to right (an item flipped in a `placement: 'x'` strip, its label first, has them mirrored: the first at its
   *  end, on its pole) */
  buttons: readonly LegendButton[]
  /** Each button's side, px (default `LEGEND_BUTTON_SIZE`) */
  size?: number
  /** A button (its key) a click on the label acts as: its click, its tip and tint. Without it, the label does as
   *  `legend.label` says */
  label?: string
}

export const LEGEND_BUTTON_SIZE = 16

/** An eye, in its item's color: open while pressed (its item shows), struck through and faint while not */
export function eyeIcon({ pressed, color, size: s }: LegendButtonState): ReactNode {
  const m = s / 2
  return (
    <g fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" opacity={pressed ? undefined : 0.6}>
      <path d={`M${s * 0.08},${m} Q${m},${s * 0.12} ${s * 0.92},${m} Q${m},${s * 0.88} ${s * 0.08},${m} Z`} />
      <circle cx={m} cy={m} r={s * 0.14} fill={color} stroke="none" />
      {!pressed && <line x1={s * 0.15} y1={s * 0.85} x2={s * 0.85} y2={s * 0.15} />}
    </g>
  )
}

/** Two arrows at a line (things lined up on it), in the legend's text color: on a tinted square while pressed */
export function alignIcon({ pressed, textColor, size: s }: LegendButtonState): ReactNode {
  const m = s / 2
  const a = s * 0.16
  return (
    <g fill="none" stroke={textColor} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {pressed && <rect x={0.5} y={0.5} width={s - 1} height={s - 1} rx={3} fill={textColor} fillOpacity={0.22} stroke="none" />}
      <line x1={m} y1={s * 0.12} x2={m} y2={s * 0.88} />
      <path d={`M${s * 0.1},${m} H${m - 2.5} M${m - 2.5 - a},${m - a} L${m - 2.5},${m} L${m - 2.5 - a},${m + a}`} />
      <path d={`M${s * 0.9},${m} H${m + 2.5} M${m + 2.5 + a},${m - a} L${m + 2.5},${m} L${m + 2.5 + a},${m + a}`} />
    </g>
  )
}
