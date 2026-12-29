/** A Vite app's JS on its pinned pltly and on this checkout's build, without touching the app: `vite build` twice into
 *  `<scratch>` (the app's config; the second time `pltly`'s entries aliased to a copy of the build), then each build's
 *  first load (`index.html`'s entry script and the chunks it preloads, gzipped: what every visit downloads before
 *  anything renders) and all its JS (raw), and the chunks whose gzipped size changed most. Run after `pnpm build`.
 *
 *  The gzipped sizes depend on Node's zlib (it prints which): run it under the Node an app's CI uses to match its
 *  numbers.
 *
 *  usage: consumer-size <app dir> <scratch dir> */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { copyBuild } from './consumer-copy.mjs'

const { abs, round } = Math
const [appArg, scratchArg] = process.argv.slice(2)
if (!appArg || !scratchArg) throw new Error('usage: consumer-size <app dir> <scratch dir>')
const app = resolve(appArg)
const scratch = resolve(scratchArg)
const CONFIGS = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(e => join(app, `vite.config.${e}`))
const configFile = CONFIGS.find(c => { try { return statSync(c).isFile() } catch { return false } })
if (!configFile) throw new Error(`no vite.config.* in ${app}`)

const { pkg, ownPkg } = copyBuild(app, scratch)
/** `pltly`'s entries (`package.json` `exports`) → the copy's files */
const alias = Object.entries(ownPkg.exports).map(([k, v]) => ({
  find: new RegExp(`^${('pltly' + k.slice(1)).replace(/[/.]/g, '\\$&')}$`),
  replacement: join(pkg, v.import),
}))
const { build } = await import(pathToFileURL(join(app, 'node_modules/vite/dist/node/index.js')).href)
// (plugins may read paths relative to the app)
process.chdir(app)

const gz = file => gzipSync(readFileSync(file), { level: 9 }).length
/** A chunk's name without its hash (`index-CbKkK1Np.js` → `index`) */
const chunkName = f => f.replace(/-[\w-]{8}\.js$/, '')

/** Build the app into `<scratch>/<name>`; its first-load files, all its JS, and each chunk's gzipped size by name. */
async function measure(name, aliased) {
  const outDir = join(scratch, name)
  await build({
    root: app, configFile, mode: 'production', logLevel: 'warn', cacheDir: join(scratch, `.vite-${name}`),
    build: { outDir, emptyOutDir: true, reportCompressedSize: false },
    ...aliased && { resolve: { alias } },
  })
  const html = readFileSync(join(outDir, 'index.html'), 'utf8')
  const first = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"|<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)].map(m => join(outDir, m[1] ?? m[2]))
  const assets = join(outDir, 'assets')
  const js = readdirSync(assets).filter(f => f.endsWith('.js'))
  const chunks = new Map()
  for (const f of js) chunks.set(chunkName(f), (chunks.get(chunkName(f)) ?? 0) + gz(join(assets, f)))
  return {
    first: first.reduce((sum, f) => sum + gz(f), 0),
    firstFiles: first.length,
    total: js.reduce((sum, f) => sum + statSync(join(assets, f)).size, 0),
    chunks,
  }
}

const kb = n => (n / 1024).toFixed(1)
const signed = n => `${n >= 0 ? '+' : ''}${kb(n)}`
const pinned = await measure('pinned', false)
const built = await measure('local', true)
// (gzip -9's output differs by zlib version: ~1.4 KB of 300 between Node 22's and 26's, so a budget set from these
// numbers should come from the Node an app's CI runs)
console.log(`gzip -9 by zlib ${process.versions.zlib} (Node ${process.version})`)
console.log(`${appArg}: first load ${kb(pinned.first)} KB gzipped (${pinned.firstFiles} files) on its pinned pltly, ${kb(built.first)} KB (${built.firstFiles}) on this build: ${signed(built.first - pinned.first)} KB`)
console.log(`${appArg}: all JS ${kb(pinned.total)} KB on its pinned pltly, ${kb(built.total)} KB on this build: ${signed(built.total - pinned.total)} KB`)
const names = [...new Set([...pinned.chunks.keys(), ...built.chunks.keys()])]
const changed = names
  .map(n => ({ n, d: (built.chunks.get(n) ?? 0) - (pinned.chunks.get(n) ?? 0) }))
  .filter(({ d }) => round(abs(d) / 102.4) > 0)
  .sort((a, b) => abs(b.d) - abs(a.d))
for (const { n, d } of changed.slice(0, 10)) console.log(`  ${n}: ${signed(d)} KB gzipped${pinned.chunks.has(n) ? built.chunks.has(n) ? '' : ' (gone)' : ' (new)'}`)
