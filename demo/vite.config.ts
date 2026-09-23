import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

const allowedHosts = process.env.VITE_ALLOWED_HOSTS?.split(',') ?? []

// Alias `pltly/*` to source so the demo runs against in-tree code without
// needing a build step. Playwright tests boot this server.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'pltly/react': path.resolve(__dirname, '../src/react/index.ts'),
      'pltly/plotly': path.resolve(__dirname, '../src/plotly/index.ts'),
      'pltly/core': path.resolve(__dirname, '../src/core/index.ts'),
      'pltly/mobile': path.resolve(__dirname, '../src/mobile/index.ts'),
      'pltly/svg': path.resolve(__dirname, '../src/svg/index.ts'),
      'pltly': path.resolve(__dirname, '../src/index.ts'),
    },
  },
  server: {
    port: 5274,
    host: true,
    allowedHosts,
  },
})
