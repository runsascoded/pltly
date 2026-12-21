/** Load every entry point in `package.json`'s `exports` with plain Node, as consumers' vitest does; check that no
 *  tests were built; and check that each entry's static imports stay out of the other backend's code. */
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
const STATIC_IMPORT = /(\bfrom |\bimport )(['"])(\.[^'"]*)\2/g

/** Every file `entry` reaches through static relative imports, each mapped to the file that imported it. */
function reach(entry) {
  const parent = new Map([[entry, undefined]])
  const queue = [entry]
  for (const file of queue) {
    const src = readFileSync(new URL(file, dist), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const [, , , spec] of src.matchAll(STATIC_IMPORT)) {
      const dep = new URL(spec, new URL(file, dist)).href.slice(dist.href.length)
      if (parent.has(dep)) continue
      parent.set(dep, file)
      queue.push(dep)
    }
  }
  return parent
}

/** A plotly app mustn't bundle the SVG renderer, nor an SVG-only app the plotly `<Plot>` (specs/done/lazy-svg-backend.md). */
const isSvg = entry => /(^|\/)svg(\/|$)/.test(entry)
const forbidden = entry => isSvg(entry)
  ? (file => file === 'react/Plot.js')
  : (file => file.startsWith('svg/'))
for (const [entry, { import: path }] of Object.entries(exports)) {
  const parent = reach(path.replace(/^\.\/dist\//, ''))
  const hit = [...parent.keys()].find(forbidden(entry))
  if (!hit) continue
  const chain = [hit]
  while (parent.get(chain[0])) chain.unshift(parent.get(chain[0]))
  throw new Error(`${name}${entry.slice(1)} statically imports ${hit}: ${chain.join(' → ')}`)
}
console.log('entries stay out of the other backend')
