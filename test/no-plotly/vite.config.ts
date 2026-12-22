import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `pltly/svg/static` brings react-dom/server, which a real app would only use server-side
export default defineConfig({ plugins: [react()], build: { chunkSizeWarningLimit: 2000 } })
