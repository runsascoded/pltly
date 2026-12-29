/** Shared by the consumer checks: this checkout's build as `<scratch>/node_modules/pltly`, beside links to the app's
 *  other packages (so its imports of `react` …, the app's peers, resolve to the app's copies), with its own
 *  dependencies linked from this checkout. Empties `<scratch>` first. */
import { cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The copy's dir, and this checkout's `package.json`. */
export function copyBuild(app, scratch) {
  rmSync(scratch, { recursive: true, force: true })
  const pkg = join(scratch, 'node_modules/pltly')
  mkdirSync(pkg, { recursive: true })
  cpSync(join(root, 'package.json'), join(pkg, 'package.json'))
  cpSync(join(root, 'dist'), join(pkg, 'dist'), { recursive: true })
  for (const dep of readdirSync(join(app, 'node_modules'))) {
    if (dep === 'pltly' || dep.startsWith('.')) continue
    symlinkSync(join(app, 'node_modules', dep), join(scratch, 'node_modules', dep))
  }
  const ownPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  for (const dep of Object.keys(ownPkg.dependencies ?? {})) {
    mkdirSync(dirname(join(pkg, 'node_modules', dep)), { recursive: true })
    symlinkSync(realpathSync(join(root, 'node_modules', dep)), join(pkg, 'node_modules', dep))
  }
  return { pkg, ownPkg }
}
