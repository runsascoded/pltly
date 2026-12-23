/** Check that an app can use pltly's entries other than `pltly` and `pltly/react` without plotly.js: pack pltly, install it into a copy of
 *  `test/no-plotly` in `<dir>` (outside this repo, whose `node_modules` has plotly.js), and check that pnpm installed
 *  no plotly.js, `tsc` passes with `skipLibCheck: false`, and Vite builds it. Run after `pnpm build`. */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [arg] = process.argv.slice(2)
if (!arg) throw new Error('usage: check-no-plotly <dir outside the repo>')
const dir = resolve(arg)
if (!relative(root, dir).startsWith('..')) throw new Error(`${dir} is inside ${root}: its node_modules has plotly.js`)

const run = (cmd, args, { cwd = dir, quiet = false } = {}) => {
  console.log(`$ ${cmd} ${args.join(' ')}`)
  try {
    execFileSync(cmd, args, { cwd, stdio: quiet ? ['ignore', 'ignore', 'inherit'] : 'inherit' })
  } catch {
    console.error(`check-no-plotly: \`${cmd} ${args.join(' ')}\` failed (in ${cwd})`)
    process.exit(1)
  }
}

rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
cpSync(join(root, 'test/no-plotly'), dir, { recursive: true })
run('pnpm', ['pack', '--pack-destination', dir], { cwd: root, quiet: true })
const [tgz] = readdirSync(dir).filter(f => f.endsWith('.tgz'))
const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
pkg.dependencies.pltly = `file:./${tgz}`
writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')

run('pnpm', ['install', '--ignore-workspace'])
const plotly = readdirSync(join(dir, 'node_modules/.pnpm')).filter(f => /^plotly\.js[@+]/.test(f))
if (plotly.length) throw new Error(`pnpm installed plotly.js (is it still a required peer?): ${plotly.join(', ')}`)
if (existsSync(join(dir, 'node_modules/plotly.js'))) throw new Error('node_modules/plotly.js exists')
run('pnpm', ['exec', 'tsc', '-p', '.'])
run('pnpm', ['exec', 'vite', 'build', '--logLevel', 'warn'])
console.log(`pltly's plotly-free entries install, typecheck and build without plotly.js (in ${dir})`)
