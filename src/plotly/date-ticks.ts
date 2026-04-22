/**
 * Smart date tick generation with optional two-line formatting.
 * Produces explicit tickvals/ticktext arrays for Plotly's `tickmode: 'array'`.
 */

export interface GenerateDateTicksOptions {
  /** Date range as [start, end] timestamps (ms) or Date objects */
  range: [number | Date, number | Date]
  /** Container width in pixels */
  containerWidth: number
  /** Target pixels per tick (default: 80) */
  pxPerTick?: number
  /** Two-line format: "Hour\nM/D" on date boundaries (default: true) */
  multiLine?: boolean
}

export interface DateTicksResult {
  tickvals: string[]
  ticktext: string[]
}

const MINUTE = 60_000
const HOUR = 3_600_000
const DAY = 86_400_000

// Candidate intervals in ms
const INTERVALS = [
  15 * MINUTE,
  30 * MINUTE,
  1 * HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  1 * DAY,
]

function toMs(v: number | Date): number {
  return typeof v === 'number' ? v : v.getTime()
}

function padTwo(n: number): string {
  return n.toString().padStart(2, '0')
}

function formatLocal(d: Date): string {
  return (
    `${d.getFullYear()}-${padTwo(d.getMonth() + 1)}-${padTwo(d.getDate())} ` +
    `${padTwo(d.getHours())}:${padTwo(d.getMinutes())}:${padTwo(d.getSeconds())}`
  )
}

function formatHour(d: Date): string {
  const h = d.getHours()
  const m = d.getMinutes()
  if (h === 0 && m === 0) return '12am'
  if (h === 12 && m === 0) return '12pm'
  const period = h < 12 ? 'am' : 'pm'
  const displayH = h % 12 || 12
  if (m === 0) return `${displayH}${period}`
  return `${displayH}:${padTwo(m)}${period}`
}

function formatDate(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/**
 * Generate smart date ticks with optional two-line formatting.
 * On date boundaries (midnight or first tick of a new day), shows "Hour\nM/D".
 */
export function generateDateTicks(options: GenerateDateTicksOptions): DateTicksResult {
  const { range, containerWidth, pxPerTick = 80, multiLine = true } = options
  const startMs = toMs(range[0])
  const endMs = toMs(range[1])
  const rangeMs = endMs - startMs
  const targetTicks = Math.max(2, Math.floor(containerWidth / pxPerTick))
  const idealInterval = rangeMs / targetTicks

  // Pick the smallest interval that doesn't produce too many ticks
  let interval = INTERVALS[INTERVALS.length - 1]
  for (const candidate of INTERVALS) {
    if (candidate >= idealInterval) {
      interval = candidate
      break
    }
  }

  // Generate tick positions aligned to the interval
  const firstTick = Math.ceil(startMs / interval) * interval
  const tickvals: string[] = []
  const ticktext: string[] = []
  let lastDateStr = ''

  for (let t = firstTick; t <= endMs; t += interval) {
    const d = new Date(t)
    tickvals.push(formatLocal(d))

    const hourStr = formatHour(d)
    const dateStr = formatDate(d)

    if (multiLine) {
      // Show date on the first tick, at midnight, or when the date changes
      if (dateStr !== lastDateStr) {
        ticktext.push(`${hourStr}<br>${dateStr}`)
      } else {
        ticktext.push(hourStr)
      }
      lastDateStr = dateStr
    } else {
      if (interval >= DAY) {
        ticktext.push(dateStr)
      } else {
        ticktext.push(hourStr)
      }
    }
  }

  return { tickvals, ticktext }
}
