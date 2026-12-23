import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

const allowedHosts = process.env.VITE_ALLOWED_HOSTS?.split(',') ?? []

// Plotly build the tick-parity harness compares against. Defaults to the
// demo's stock `plotly.js`; set `PLOTLY_UNDER_TEST` to an ESM entry (e.g. a
// consumer's installed `runsascoded/plotly.js` fork `lib/index-basic.js`, what
// its `plotly.js/basic` import resolves to) to check parity against that
// build instead. (The fork's `dist/*.min.js` are classic scripts with no
// exports, so they can't be imported.)
const plotlyUnderTest = process.env.PLOTLY_UNDER_TEST
  ? path.resolve(process.env.PLOTLY_UNDER_TEST)
  : path.resolve(__dirname, 'node_modules/plotly.js/dist/plotly-basic.min.js')

// Alias `pltly/*` to source so the demo runs against in-tree code without
// needing a build step. Playwright tests boot this server.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'pltly/react/svg': path.resolve(__dirname, '../src/react/svg.ts'),
      'pltly/react': path.resolve(__dirname, '../src/react/index.ts'),
      'pltly/plotly': path.resolve(__dirname, '../src/plotly/index.ts'),
      'pltly/core': path.resolve(__dirname, '../src/core/index.ts'),
      'pltly/mobile': path.resolve(__dirname, '../src/mobile/index.ts'),
      'pltly/svg/static': path.resolve(__dirname, '../src/svg/static.ts'),
      'pltly/svg': path.resolve(__dirname, '../src/svg/index.ts'),
      'pltly/interaction': path.resolve(__dirname, '../src/interaction/index.ts'),
      'pltly': path.resolve(__dirname, '../src/index.ts'),
      'plotly-under-test': plotlyUnderTest,
    },
  },
  server: {
    // An external `PLOTLY_UNDER_TEST` entry (and its own deps) live outside
    // this workspace; let Vite serve them.
    fs: { strict: !process.env.PLOTLY_UNDER_TEST },
    port: 5274,
    host: true,
    allowedHosts,
  },
})
