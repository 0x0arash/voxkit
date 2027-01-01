import { defineConfig } from 'vite'
export default defineConfig({ optimizeDeps: { exclude: ['tinyasr-web'] } })
