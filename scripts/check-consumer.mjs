/** Typecheck an app against this checkout's build of pltly, without touching the app: copy `dist` into
 *  `<scratch>/node_modules/pltly` beside links to the app's other packages (so pltly's `.d.ts` files see the app's
 *  `react` and `plotly.js` types, and the config's `types` resolve), then run the app's `tsc` twice, on its pinned
 *  pltly and on this build, and print the errors only the build has. Run after `pnpm build`.
 *
 *  usage: check-consumer <app dir> <scratch dir> [tsconfig, default tsconfig.json] */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [appArg, scratchArg, tsconfig = 'tsconfig.json'] = process.argv.slice(2)
if (!appArg || !scratchArg) throw new Error('usage: check-consumer <app dir> <scratch dir> [tsconfig]')
const app = resolve(appArg)
const scratch = resolve(scratchArg)
const tsc = join(app, 'node_modules/.bin/tsc')
if (!existsSync(tsc)) throw new Error(`${tsc} not found: install the app's dependencies first`)

rmSync(scratch, { recursive: true, force: true })
const pkg = join(scratch, 'node_modules/pltly')
mkdirSync(pkg, { recursive: true })
cpSync(join(root, 'package.json'), join(pkg, 'package.json'))
cpSync(join(root, 'dist'), join(pkg, 'dist'), { recursive: true })
for (const dep of readdirSync(join(app, 'node_modules'))) {
  if (dep === 'pltly' || dep.startsWith('.')) continue
  symlinkSync(join(app, 'node_modules', dep), join(scratch, 'node_modules', dep))
}

/** The app's own `paths`, which ours replace rather than merge with: kept relative to an inherited `baseUrl`, else
 *  made absolute (they're relative to the config that sets them). */
const shown = JSON.parse(execFileSync(tsc, ['-p', join(app, tsconfig), '--showConfig'], { cwd: app, encoding: 'utf8' })).compilerOptions
const appPaths = Object.fromEntries(Object.entries(shown.paths ?? {}).map(([k, vs]) => [k, shown.baseUrl ? vs : vs.map(v => resolve(app, v))]))
const dist = join(pkg, 'dist')
const base = {
  extends: join(app, tsconfig),
  compilerOptions: { noEmit: true, composite: false, incremental: false, tsBuildInfoFile: null },
  include: [join(app, 'src')],
}
const local = {
  ...base,
  compilerOptions: {
    ...base.compilerOptions,
    paths: {
      ...appPaths,
      'pltly': [join(dist, 'index.d.ts')],
      'pltly/react/svg': [join(dist, 'react/svg.d.ts')],
      'pltly/svg/static': [join(dist, 'svg/static.d.ts')],
      'pltly/*': [join(dist, '*/index.d.ts')],
    },
  },
}
/** The app's `tsc` errors with `config`, one per line, paths relative to the app. */
function errors(name, config) {
  const file = join(scratch, name)
  writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
  let out = ''
  try {
    execFileSync(tsc, ['-p', file, '--pretty', 'false'], { cwd: app, encoding: 'utf8' })
  } catch (e) {
    out = e.stdout ?? ''
  }
  return out.split('\n').filter(l => l.includes('error TS')).map(l => l.replace(app + '/', ''))
}
/** tsc reports no type errors at all while there's a config / global one (e.g. a `types` entry it can't find). */
const global = /error TS(2688|5\d{3}|6\d{3}):/
const pinned = errors('tsconfig.pinned.json', base)
if (pinned.some(l => global.test(l))) throw new Error(`tsc stops before checking types:\n${pinned.filter(l => global.test(l)).join('\n')}`)
const built = errors('tsconfig.local.json', local)
const added = built.filter(l => !pinned.includes(l))
console.log(`${appArg}: ${pinned.length} errors on its pinned pltly, ${built.length} on this build, ${added.length} new`)
for (const l of added) console.log(`  ${l}`)
if (added.length) process.exitCode = 1
