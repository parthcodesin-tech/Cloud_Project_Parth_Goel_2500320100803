import { notices } from './notices.js'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss(), notices()],
  server: { proxy: { '/api': 'http://127.0.0.1:4000', '/health': 'http://127.0.0.1:4000' } },
  build: {
    rollupOptions: {
      onwarn(warning, defaultHandler) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client'))
          return
        defaultHandler(warning)
      },
    },
    assetsInlineLimit: mode === 'standalone' ? 1000000 : 4096,
    outDir: mode === 'standalone' ? 'offline' : 'dist',
    chunkSizeWarningLimit: 1050,
  },
}))
