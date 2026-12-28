/** Pies for the gallery (`gallery.test.tsx` draws them to `svg/`, the demo's `pie.html` live), after the apps that
 *  draw pies: 380nwk's expenses, hccs-funds' income vs. expenses, and path's station glyphs. */
import type { CSSProperties, ReactElement } from 'react'
import { fmtNum, fmtPct } from '../core/fmt'
import { areaScale, fitRadius, PieChart, pieLayout, type PieFont, type PieSlice, type Wedge } from '../pie'
import { defaultMeasureText, type MeasureText } from '../core/measure'

export interface GalleryEnv {
  font: PieFont
  /** Unset in a browser (the canvas's). */
  measureText?: MeasureText
}

export interface GalleryItem {
  name: string
  title: string
  /** What it shows, for the gallery's page. */
  desc: string
  render: (env: GalleryEnv) => ReactElement
}

const usd = (v: number) => `$${fmtNum(v)}`
const slices = (o: Record<string, number>): PieSlice[] => Object.entries(o).map(([label, value]) => ({ label, value }))

export const EXPENSES = slices({
  Rent: 1450, Groceries: 620, Savings: 400, 'Dining out': 210, Utilities: 180, Transit: 132, Health: 95, Phone: 60,
  Other: 48, Streaming: 28,
})
const INCOME = slices({ Donations: 52400, Grants: 30000, Events: 8200, Merch: 1200, Interest: 90 })
const SPENDING = slices({ Payroll: 61000, Contractors: 12500, Events: 6900, Software: 2400, Printing: 1300, Fees: 700 })
const MANY = slices({
  Hoboken: 400, 'Jersey City': 260, Bayonne: 180, 'Union City': 120, 'West New York': 90, 'North Bergen': 60,
  Weehawken: 44, Secaucus: 30, Harrison: 22, Kearny: 15, Guttenberg: 11, 'East Newark': 8, Newark: 6, Elizabeth: 4,
  Linden: 3, Rahway: 2,
})
const DARK = { '--pltly-text': '#e4e4e4', '--pltly-paper-bg': '#1a1a2e', background: '#1a1a2e' } as CSSProperties

const ENTRY = '#22c55e'
const EXIT = '#f97316'
const STATIONS: [string, number, number][] = [['WTC', 2800, 1200], ['Grove St', 1200, 1500], ['Harrison', 316, 1100]]

export const PIE_GALLERY: GalleryItem[] = [
  {
    name: 'pie-expenses',
    title: 'Labels outside the wedges they don\'t fit in',
    desc: 'Each wedge\'s percent inside it where it fits; else its name and percent outside, on a leader.',
    render: env => <PieChart {...env} slices={EXPENSES} width={520} height={320} aria-label="Expenses" />,
  },
  {
    name: 'pie-expenses-legend',
    title: 'With a legend',
    desc: 'The legend names every slice, with its value and percent, so labels outside show just percents.',
    render: env => <PieChart {...env} slices={EXPENSES} width={560} height={300} legend="right" legendValue={w => usd(w.value)} />,
  },
  {
    name: 'pie-donut',
    title: 'A donut, its total in the middle',
    desc: 'Picking a wedge (hover, focus or tap) shows its name, value and percent in the middle instead.',
    render: env => <PieChart {...env} slices={INCOME} width={520} height={260} hole={0.55} legend="right" legendValue={w => usd(w.value)} center={(w, total) => w ? [w.label, `${usd(w.value)} · ${fmtPct(w.frac)}`] : [usd(total), 'Income']} />,
  },
  {
    name: 'pie-pinned-dark',
    title: 'A pinned wedge, on a dark page',
    desc: 'The pinned wedge pulls out and the others fade, in the pie and the legend. Colors come from `--pltly-text` and `--pltly-paper-bg`.',
    render: env => <PieChart {...env} slices={EXPENSES} width={560} height={300} hole={0.5} legend="right" legendValue={w => usd(w.value)} pinned="Groceries" style={DARK} />,
  },
  {
    name: 'pie-tip',
    title: 'A tip, with no hole or legend',
    desc: 'Nowhere else names a wedge labeled inside it (its label is just a percent), so the active one\'s name, value and percent go in a tip beside it (`tip`).',
    render: env => <PieChart {...env} slices={EXPENSES} width={520} height={320} legendValue={w => usd(w.value)} pinned="Groceries" />,
  },
  {
    name: 'pie-compare',
    title: 'Two pies, sized by their totals',
    desc: 'Each pie\'s area is in proportion to its total (`areaScale`), as hccs-funds\' income and expenses are. Both are drawn from one `radius` (`fitRadius`), so their centers line up though their legends differ in length.',
    render: env => {
      const [inc, exp] = [INCOME, SPENDING].map(s => s.reduce((t, { value }) => t + value, 0))
      const max = Math.max(inc, exp)
      const pies = ([['Income', INCOME, inc, 0], ['Expenses', SPENDING, exp, 320]] as const).map(([name, slices, total, x]) => ({ name, slices, total, x, scale: areaScale(total, max) }))
      // One radius for both, the largest each fits 320 × 200 at; their legends go under that
      const opts = { ...env, width: 320, legend: 'below', labels: 'inside', legendValue: (w: Wedge) => usd(w.value) } as const
      const radius = fitRadius(pies, { ...opts, height: 200 })
      const measure = env.measureText ?? defaultMeasureText()
      const height = Math.max(...pies.map(p => pieLayout(p.slices, { ...opts, measure, radius, scale: p.scale }).height))
      return (
        <svg xmlns="http://www.w3.org/2000/svg" width={640} height={24 + height} viewBox={`0 0 640 ${24 + height}`}>
          {pies.map(({ name, slices, total, x, scale }) => (
            <g key={name} transform={`translate(${x},0)`}>
              <text x={160} y={16} textAnchor="middle" fontFamily={env.font.family} fontSize={14} fontWeight={600} fill="var(--pltly-text, #444)">{`${name} (${usd(total)})`}</text>
              <g transform="translate(0,24)">
                <PieChart {...opts} slices={slices} radius={radius} scale={scale} />
              </g>
            </g>
          ))}
        </svg>
      )
    },
  },
  {
    name: 'pie-phone',
    title: 'On a phone',
    desc: 'Too narrow for a legend beside the pie, so `legend="auto"` puts it below.',
    render: env => <PieChart {...env} slices={EXPENSES} width={360} height={480} legend="auto" legendValue={w => usd(w.value)} />,
  },
  {
    name: 'pie-many',
    title: 'Too many to label',
    desc: 'Outside labels that won\'t fit without overlapping are left out, the smallest wedges\' first.',
    render: env => <PieChart {...env} slices={MANY} width={480} height={300} />,
  },
  {
    name: 'pie-glyphs',
    title: 'Glyphs, sized by their totals',
    desc: 'Two wedges each (entries and exits, as on path\'s station map), in the order given, counts inside.',
    render: env => {
      const max = Math.max(...STATIONS.map(([, e, x]) => e + x))
      return (
        <svg xmlns="http://www.w3.org/2000/svg" width={360} height={140} viewBox="0 0 360 140">
          {STATIONS.map(([name, entries, exits], i) => (
            <g key={name} transform={`translate(${i * 120},0)`}>
              <PieChart
                {...env} slices={[{ label: 'Entries', value: entries, color: ENTRY }, { label: 'Exits', value: exits, color: EXIT }]}
                width={120} height={120} padding={4} sort={false} labels="inside" insideText={w => [fmtNum(w.value)]}
                scale={areaScale(entries + exits, max)} aria-label={name}
              />
              <text x={60} y={134} textAnchor="middle" fontFamily={env.font.family} fontSize={12} fill="var(--pltly-text, #444)">{name}</text>
            </g>
          ))}
        </svg>
      )
    },
  },
  {
    name: 'pie-one',
    title: 'One slice',
    desc: 'A whole disc, its label in the middle.',
    render: env => <PieChart {...env} slices={[{ label: 'Everything', value: 7 }]} width={200} height={200} insideText={w => [w.label, '100%']} />,
  },
]
