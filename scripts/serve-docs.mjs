import { preview } from 'vite'
import { fileURLToPath } from 'node:url'

export function serveDocs(port = 0) {
  return preview({
    root: fileURLToPath(new URL('../apps/docs/', import.meta.url)),
    configFile: false,
    appType: 'mpa',
    build: { outDir: 'out' },
    preview: { host: '127.0.0.1', port },
  })
}

if (import.meta.main) (await serveDocs(Number(process.env.PORT ?? 3000))).printUrls()
