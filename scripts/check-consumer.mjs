/** Check an app against this checkout's build of pltly, without touching the app: copy `dist` into
 *  `<scratch>/node_modules/pltly` beside links to the app's other packages (so pltly's `.d.ts` files see the app's
 *  `react` and `plotly.js` types, and the config's `types` resolve), then run the app's `tsc` twice, on its pinned
 *  pltly and on this build, and print the errors only the build has. Then the same for its unit tests (Vitest, if it
 *  has a config): its config, extended with `pltly`'s entries aliased to the copy, whose own dependencies link to
 *  this checkout's. A change to what a function returns can fail an app's test without a type error (ctbk asserts
 *  `measure()`'s whole result). Run after `pnpm build`.
 *
 *  usage: check-consumer <app dir> <scratch dir> [tsconfig, default tsconfig.json] [--no-unit] */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const unit = !args.includes('--no-unit')
const [appArg, scratchArg, tsconfig = 'tsconfig.json'] = args.filter(a => a !== '--no-unit')
if (!appArg || !scratchArg) throw new Error('usage: check-consumer <app dir> <scratch dir> [tsconfig] [--no-unit]')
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
// pltly's own dependencies (the app's peers, `react` …, resolve to the app's, above)
const ownPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
for (const dep of Object.keys(ownPkg.dependencies ?? {})) {
  mkdirSync(dirname(join(pkg, 'node_modules', dep)), { recursive: true })
  symlinkSync(realpathSync(join(root, 'node_modules', dep)), join(pkg, 'node_modules', dep))
}

/** The app's own `paths`, which ours replace rather than merge with: kept relative to an inherited `baseUrl`, else
 *  made absolute (they're relative to the config that sets them). */
const shownConfig = JSON.parse(execFileSync(tsc, ['-p', join(app, tsconfig), '--showConfig'], { cwd: app, encoding: 'utf8' }))
const shown = shownConfig.compilerOptions
const appPaths = Object.fromEntries(Object.entries(shown.paths ?? {}).map(([k, vs]) => [k, shown.baseUrl ? vs : vs.map(v => resolve(app, v))]))
const base = {
  extends: join(app, tsconfig),
  compilerOptions: { noEmit: true, composite: false, incremental: false, tsBuildInfoFile: null },
  /** The config's own files (inherited, relative to it); a solution-style config (`references` only) has none: then
   *  the app's `src` */
  ...!shownConfig.files?.length && { include: [join(app, 'src')] },
}
/** `pltly`'s entries (`package.json` `exports`) → the copy's `.d.ts` files: every entry, so none falls back to the
 *  app's pinned copy (whose types then clash with the build's) */
const typePaths = Object.fromEntries(Object.entries(ownPkg.exports).map(([k, v]) => ['pltly' + k.slice(1), [join(pkg, v.types)]]))
const local = {
  ...base,
  compilerOptions: { ...base.compilerOptions, paths: { ...appPaths, ...typePaths } },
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

const vitest = join(app, 'node_modules/.bin/vitest')
const CONFIGS = ['vitest', 'vite'].flatMap(n => ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(e => `${n}.config.${e}`))
const appConfig = CONFIGS.map(c => join(app, c)).find(existsSync)
if (unit && existsSync(vitest) && appConfig) {
  /** `pltly`'s entries (`package.json` `exports`) → the copy's files. */
  const aliases = Object.entries(ownPkg.exports).map(([k, v]) => ({
    find: `^${('pltly' + k.slice(1)).replace(/[/.]/g, '\\$&')}$`,
    replacement: join(pkg, v.import),
  }))
  /** The app's unit-test failures, its config extended (pltly aliased to the copy with `aliased`), one per line:
   *  `<file> > <test>`, or `<file>: <error>` for a file that didn't run. */
  const failures = name => {
    const config = join(scratch, `vitest.${name}.config.mjs`)
    const aliased = name === 'local'
    writeFileSync(config, [
      `import { mergeConfig } from 'vitest/config'`,
      `import app from ${JSON.stringify(appConfig)}`,
      `const base = typeof app === 'function' ? await app({ command: 'serve', mode: 'test' }) : await app`,
      `export default mergeConfig(base, {`,
      `  root: base.root ?? ${JSON.stringify(app)},`,
      `  cacheDir: ${JSON.stringify(join(scratch, `.vite-${name}`))},`,
      aliased ? `  resolve: { alias: ${JSON.stringify(aliases)}.map(a => ({ ...a, find: new RegExp(a.find) })) },` : '',
      `})`,
      '',
    ].join('\n'))
    const out = join(scratch, `vitest.${name}.json`)
    try {
      execFileSync(vitest, ['run', '--config', config, '--reporter', 'json', '--outputFile', out], { cwd: app, encoding: 'utf8', stdio: 'pipe' })
    } catch (e) {
      if (!existsSync(out)) throw new Error(`vitest (${name}) wrote no report:\n${e.stderr ?? e}`)
    }
    const report = JSON.parse(readFileSync(out, 'utf8'))
    return report.testResults.flatMap(f => {
      const file = f.name.replace(app + '/', '')
      const failed = f.assertionResults.filter(t => t.status === 'failed').map(t => `${file} > ${t.fullName}`)
      return failed.length || f.status !== 'failed' ? failed : [`${file}: ${(f.message ?? '').split('\n')[0]}`]
    })
  }
  const pinnedTests = failures('pinned')
  const builtTests = failures('local')
  const failing = builtTests.filter(t => !pinnedTests.includes(t))
  console.log(`${appArg}: ${pinnedTests.length} unit tests fail on its pinned pltly, ${builtTests.length} on this build, ${failing.length} new`)
  for (const t of failing) console.log(`  ${t}`)
  if (failing.length) process.exitCode = 1
}
