import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Vercel runs the files in api/ itself. This does the same for the one endpoint while developing. */
const localApi = {
  name: 'local-api',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/api/upload', async (req, res, next) => {
      if (req.method !== 'POST') return next()
      try {
        const { POST } = await server.ssrLoadModule('/api/upload.js')
        const response = await POST(new Request(`http://${req.headers.host}/api/upload`, {
          method: 'POST',
          headers: { host: req.headers.host, origin: req.headers.origin ?? '' },
          body: Readable.toWeb(req),
          duplex: 'half',
        }))
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      } catch (error) {
        next(error)
      }
    })
  },
}

/** Without the address of the contract the site would open but show nothing, so it is not built at all. */
function requireAddress() {
  if (process.env.VITEST || process.env.SITE_TEST_MARKET) return
  const { address } = JSON.parse(readFileSync(new URL('src/utils/deployment.json', import.meta.url), 'utf8'))
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error('src/utils/deployment.json has no contract address yet. Run "npm run owner-page" in the contracts folder and deploy the contract there.')
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  requireAddress()
  // Read from frontend/.env, for the local endpoint only.
  if (command === 'serve') process.env.PINATA_JWT ??= loadEnv(mode, import.meta.dirname, 'PINATA_').PINATA_JWT ?? ''

  return {
    // Vite copies variables with this prefix into the public files. Only the browser tests set some.
    envPrefix: 'SITE_TEST_',
    plugins: [tailwindcss(), react(), localApi],
    // The seal is drawn in a worker, which needs three.js (0.6 MB, 0.15 MB compressed). It loads after the page.
    build: { chunkSizeWarningLimit: 620 },
    server: { port: 5200, strictPort: true },
    preview: { port: 5201, strictPort: true },
    test: { include: ['tests/unit/**/*.test.js'] },
  }
})
