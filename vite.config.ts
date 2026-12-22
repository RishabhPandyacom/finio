import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { handle } from './server/market.ts'

/** Serves the market relay at /api/market in dev and preview, the same code Vercel runs in production. */
function marketRelay(): Plugin {
  const mount = (use: (path: string, fn: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void) => void): void =>
    use('/api/market', (req, res) => {
      void handle(new URL((req as { originalUrl?: string }).originalUrl ?? req.url ?? '/', 'http://localhost')).then(async (r) => {
        res.statusCode = r.status
        r.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await r.arrayBuffer()))
      })
    })
  return {
    name: 'finio-market-relay',
    configureServer(s) { mount((p, f) => { s.middlewares.use(p, f as never) }) },
    configurePreviewServer(s) { mount((p, f) => { s.middlewares.use(p, f as never) }) },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), marketRelay()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', sourcemap: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
})
