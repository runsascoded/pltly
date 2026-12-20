/**
 * Add file extensions to the relative imports `tsc` emits: `./aggregate` → `./aggregate.js`, `..` →
 * `../index.js`. Bundlers don't need them, but Node does, and consumers' vitest loads pltly with Node.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
const IMPORT = /(\bfrom |\bimport |\bimport\()(['"])(\.[^'"]*)\2/g

for (const name of readdirSync(dist, { recursive: true })) {
  if (!/\.(js|d\.ts)$/.test(name)) continue
  const file = join(dist, name)
  const src = readFileSync(file, 'utf8')
  const out = src.replace(IMPORT, (match, keyword, quote, spec) => {
    if (/\.(js|json|css)$/.test(spec)) return match
    const base = resolve(dirname(file), spec)
    const path = !/(^|\/)\.\.?$/.test(spec) && existsSync(`${base}.js`) ? `${spec}.js`
      : existsSync(join(base, 'index.js')) ? `${spec.replace(/\/$/, '')}/index.js`
      : undefined
    if (!path) throw new Error(`${name}: can't resolve ${spec}`)
    return `${keyword}${quote}${path}${quote}`
  })
  if (out !== src) writeFileSync(file, out)
}
