import { defineConfig, loadEnv, type Plugin, type Connect } from 'vite'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import react from '@vitejs/plugin-react'
import path from 'path'

function tradePlugin(): Plugin {
  const moduleUrl = pathToFileURL(path.resolve('trade/handler.js')).href
  const install = ({ middlewares }: { middlewares: Connect.Server }) => {
    if(process.env.RADAR_PYTHON_URL)return
    middlewares.use('/api/trade', async (req, res) => {
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      try {
        if (
          req.method !== 'POST' ||
          !req.headers['content-type']?.startsWith('application/json') ||
          (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
        ) {
          res.statusCode = 403
          return res.end('{}')
        }
        let raw = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 10000) throw new Error()
        }
        const { tradeApi } = await import(moduleUrl)
        const folder = path.resolve('.trade.local')
        mkdirSync(folder, { recursive: true })
        const [status, payload] = await tradeApi(
          'trade' + req.url,
          JSON.parse(raw),
          req.socket.remoteAddress,
          process.env.TRADE_LOCAL_FILE || path.join(folder, 'rooms.db'),
        )
        res.statusCode = status
        res.end(JSON.stringify(payload))
      } catch {
        res.statusCode = 400
        res.end('{"error":"请求格式有误"}')
      }
    })
    if (process.env.TRADE_STANDALONE === '1') {
      const entry = pathToFileURL(path.resolve('api/backend-proxy.js')).href
      middlewares.use('/api', async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost')
          const query = { ...Object.fromEntries(url.searchParams), path: url.pathname.slice(1) }
          let data = ''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            data += chunk
            if (data.length > 100000) throw new Error()
          }
          const response = Object.assign(res, {
            status(code: number) {
              res.statusCode = code
              return res
            },
            json(value: unknown) {
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(value))
            },
            send(body: Buffer) {
              res.end(body)
            },
          })
          const { default: handler } = await import(entry)
          await handler(
            {
              query,
              body: data ? JSON.parse(data) : undefined,
              headers: req.headers,
              method: req.method,
            },
            response,
          )
        } catch {
          res.statusCode = 503
          res.end('{}')
        }
      })
    }
  }
  return { name: 'trade-api', configureServer: install, configurePreviewServer: install }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = process.env.RADAR_PYTHON_URL || env.DEV_API_PROXY_TARGET?.trim() || 'http://localhost:8787'
  const apiProxy = {
    '/api': {
      target: proxyTarget,
      changeOrigin: true,
      secure: true,
    },
  }

  return {
    plugins: [react(), tradePlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.trade.local/**'] },
      port: 5173,
      host: true,
      proxy: apiProxy,
    },
    preview: {
      port: 4173,
      host: true,
      proxy: apiProxy,
    },
  }
})
