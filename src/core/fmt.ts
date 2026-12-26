/** Short labels for counts and fractions. */
const { abs, round } = Math

const UNITS: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']]

/** Whole from 10 up, one decimal below. */
const short = (x: number) => abs(x) >= 9.95 ? round(x) : round(x * 10) / 10

/** A short label for a count: "405k", "17k", "9.6k", "1.5M"; whole below 1000. */
export function fmtNum(v: number): string {
  for (const [scale, suffix] of UNITS) {
    if (abs(v) >= scale * 0.9995) return `${short(v / scale)}${suffix}`
  }
  return String(round(v))
}

/** A short label for a fraction: "40%", "4.5%"; "<0.1%" for one that rounds to 0 but isn't. */
export function fmtPct(f: number): string {
  const p = short(f * 100)
  // a slice too small to show isn't none
  if (p === 0 && f !== 0) return f > 0 ? '<0.1%' : '>-0.1%'
  return `${p}%`
}
