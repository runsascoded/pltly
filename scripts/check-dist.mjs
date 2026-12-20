/** Load every entry point in `package.json`'s `exports` with plain Node, as consumers' vitest does; and check that
 *  no tests were built. */
import { readdirSync, readFileSync } from 'node:fs'

const { name, exports } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
for (const entry of Object.keys(exports)) {
  const id = name + entry.slice(1)
  const members = Object.keys(await import(id))
  if (!members.length) throw new Error(`${id}: no exports`)
  console.log(`${id}: ${members.length} exports`)
}
const tests = readdirSync(new URL('../dist', import.meta.url), { recursive: true }).filter(f => /\.test\./.test(f))
if (tests.length) throw new Error(`dist has ${tests.length} test files, e.g. ${tests[0]} (stale? \`pnpm clean\`)`)
