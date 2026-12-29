import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// Plotly build the parity harnesses compare against. Defaults to the demo's
// stock `plotly.js`, its full bundle (for `scattergl`, which the cartesian one
// lacks); set `PLOTLY_UNDER_TEST` to an ESM entry (e.g. a consumer's installed
// `runsascoded/plotly.js` fork `lib/index-basic.js`, what its `plotly.js/basic`
// import resolves to) to check parity against that build instead. An
// `index-basic.js` gets `histogram`, `heatmap` and `scattergl` registered from
// its `lib/` too (`src/plotly-under-test/basic-plus.js`), as tomat does. (The
// fork's `dist/*.min.js` are classic scripts with no exports, so they can't be
// imported.)
const entryUnderTest = process.env.PLOTLY_UNDER_TEST && path.resolve(process.env.PLOTLY_UNDER_TEST)
const basicPlus = !!entryUnderTest && path.basename(entryUnderTest) === 'index-basic.js'
const plotlyAliases: Record<string, string> = !entryUnderTest
  ? { 'plotly-under-test': path.resolve(__dirname, 'node_modules/plotly.js/dist/plotly.min.js') }
  : basicPlus
    ? {
        'plotly-under-test-basic': entryUnderTest,
        'plotly-under-test-lib': path.dirname(entryUnderTest),
        'plotly-under-test': path.resolve(__dirname, 'src/plotly-under-test/basic-plus.js'),
      }
    : { 'plotly-under-test': entryUnderTest }

// Alias `pltly/*` to source so the demo runs against in-tree code without
// needing a build step. Playwright tests boot this server.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'pltly/react/svg': path.resolve(__dirname, '../src/react/svg.ts'),
      'pltly/react/datatable': path.resolve(__dirname, '../src/react/PlotDataTable.tsx'),
      'pltly/react': path.resolve(__dirname, '../src/react/index.ts'),
      'pltly/plotly': path.resolve(__dirname, '../src/plotly/index.ts'),
      'pltly/core/table': path.resolve(__dirname, '../src/core/table.ts'),
      'pltly/core': path.resolve(__dirname, '../src/core/index.ts'),
      'pltly/mobile': path.resolve(__dirname, '../src/mobile/index.ts'),
      'pltly/svg/static': path.resolve(__dirname, '../src/svg/static.ts'),
      'pltly/svg/modules': path.resolve(__dirname, '../src/svg/modules.ts'),
      'pltly/pie': path.resolve(__dirname, '../src/pie/index.ts'),
      'pltly/svg': path.resolve(__dirname, '../src/svg/index.ts'),
      'pltly/interaction': path.resolve(__dirname, '../src/interaction/index.ts'),
      'pltly': path.resolve(__dirname, '../src/index.ts'),
      ...plotlyAliases,
    },
  },
  // `scattergl`'s WebGL deps, from the fork's `lib/` (unbundled), read Node's `global`
  ...basicPlus && { optimizeDeps: { esbuildOptions: { define: { global: 'globalThis' } } } },
  server: {
    // An external `PLOTLY_UNDER_TEST` entry (and its own deps) live outside
    // this workspace; let Vite serve them.
    fs: { strict: !process.env.PLOTLY_UNDER_TEST },
    port: 5274,
    host: true,
    allowedHosts: true,  // reached by tailnet name (e.g. `m3:5274`)
  },
})
