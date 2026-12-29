/** Load every entry point in `package.json`'s `exports` with plain Node, as consumers' vitest does; check that no
 *  tests were built; check that each entry's static imports stay out of the other backend's code; and check that
 *  every entry but `pltly/react` and `pltly`, code and types, never imports plotly.js, so SVG-only apps needn't
 *  install it; and that what charts load only when they use it (`pltly/svg/modules`, `react/lazy.tsx`) stays out of
 *  the other entries. */
import { readdirSync, readFileSync } from 'node:fs'

const dist = new URL('../dist/', import.meta.url)
const { name, exports } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
for (const entry of Object.keys(exports)) {
  const id = name + entry.slice(1)
  const members = Object.keys(await import(id))
  if (!members.length) throw new Error(`${id}: no exports`)
  console.log(`${id}: ${members.length} exports`)
}
const tests = readdirSync(dist, { recursive: true }).filter(f => /\.test\./.test(f))
if (tests.length) throw new Error(`dist has ${tests.length} test files, e.g. ${tests[0]} (stale? \`pnpm clean\`)`)

/** Static imports only (`import()` is left out on purpose): what a bundler must include once the file is used. */
const STATIC_IMPORT = /(?:\bfrom |\bimport )(['"])([^'"]+)\1/g
/** Types also reference modules inline: `import("react/jsx-runtime").JSX`. */
const TYPE_IMPORT = /\bimport\((['"])([^'"]+)\1\)/g

/** Every file `entry` reaches through relative imports, each mapped to the file that imported it, and the packages
 *  each file imports. In `.d.ts` files, `import("…")` types count too, and `./x.js` means `./x.d.ts`. */
function reach(entry) {
  const types = entry.endsWith('.d.ts')
  const parent = new Map([[entry, undefined]])
  const packages = new Map()
  const queue = [entry]
  for (const file of queue) {
    const src = readFileSync(new URL(file, dist), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const specs = [...src.matchAll(STATIC_IMPORT), ...(types ? src.matchAll(TYPE_IMPORT) : [])].map(m => m[2])
    for (const spec of specs) {
      if (!spec.startsWith('.')) {
        packages.set(spec, [...packages.get(spec) ?? [], file])
        continue
      }
      const resolved = new URL(spec, new URL(file, dist)).href.slice(dist.href.length)
      const dep = types ? resolved.replace(/\.js$/, '.d.ts') : resolved
      if (parent.has(dep)) continue
      parent.set(dep, file)
      queue.push(dep)
    }
  }
  return { parent, packages }
}

function chain(parent, file) {
  const files = [file]
  while (parent.get(files[0])) files.unshift(parent.get(files[0]))
  return files.join(' → ')
}

/** A plotly app mustn't bundle the SVG renderer, nor an SVG-only app the plotly `<Plot>` (specs/done/lazy-svg-backend.md). */
const isSvg = entry => /(^|\/)svg(\/|$)/.test(entry)
const forbidden = entry => isSvg(entry)
  ? (file => file === 'react/Plot.js')
  : (file => file.startsWith('svg/'))
const isPlotly = pkg => pkg === 'plotly.js' || pkg.startsWith('plotly.js/')
/** Only `pltly/react` and `pltly`, for the plotly `<Plot>`, may import plotly.js (types; it's an optional peer). */
const plotlyFree = entry => entry !== './react' && entry !== '.'
for (const [entry, { import: code, types }] of Object.entries(exports)) {
  const id = `${name}${entry.slice(1)}`
  const { parent } = reach(code.replace(/^\.\/dist\//, ''))
  const hit = [...parent.keys()].find(forbidden(entry))
  if (hit) throw new Error(`${id} statically imports ${hit}: ${chain(parent, hit)}`)
  if (!plotlyFree(entry)) continue
  for (const path of [code, types]) {
    const { parent, packages } = reach(path.replace(/^\.\/dist\//, ''))
    const pkg = [...packages.keys()].find(isPlotly)
    if (pkg) throw new Error(`${id} imports ${pkg} (plotly.js is an optional peer): ${chain(parent, packages.get(pkg)[0])}`)
  }
}
console.log('entries stay out of the other backend, and all but `pltly/react` and `pltly` out of plotly.js')

/** What only `pltly/svg/modules` may import: an app that doesn't pass a module mustn't bundle it. */
const OPTIONAL = [
  'svg/histogram.js', 'svg/heatmap.js', 'svg/colorscale.js', 'svg/colorbar.js', 'svg/GlCanvas.js', 'svg/images.js', 'svg/constraints.js',
  'svg/usePan.js', 'svg/pan.js', 'svg/ZoomLayer.js', 'svg/HeatmapLayers.js', 'svg/useColorbarHighlight.js', 'svg/colorbarHighlight.js', 'svg/strip.js',
]
for (const file of ['react/SvgBackend.js', 'svg/SvgPlot.js', 'svg/scene.js', 'svg/static.js']) {
  const { parent } = reach(file)
  const hit = [...parent.keys()].find(f => OPTIONAL.includes(f))
  if (hit) throw new Error(`${file} statically imports ${hit}, which only \`pltly/svg/modules\` may: ${chain(parent, hit)}`)
}
console.log(`the SVG backend reaches none of ${OPTIONAL.length} optional files without \`pltly/svg/modules\``)

/** What charts load with `import()` when they use it (`react/lazy.tsx`: a table, a hover dock's readout), and only
 *  their own entries (`pltly/core/table`, `pltly/react/datatable`) import statically: any other entry that reached
 *  one would keep it in the first load of every app that imports that entry. */
const LAZY = ['core/table.js', 'react/PlotDataTable.js', 'react/DockPanel.js']
for (const { import: path } of Object.values(exports)) {
  const file = path.replace(/^\.\/dist\//, '')
  if (LAZY.includes(file)) continue
  const { parent } = reach(file)
  const hit = LAZY.find(f => parent.has(f))
  if (hit) throw new Error(`${file} statically imports ${hit}, which charts load only when they use it: ${chain(parent, hit)}`)
}
console.log(`no entry but their own reaches the ${LAZY.length} files charts load when they use them`)
