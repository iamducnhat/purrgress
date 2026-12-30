import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'

const types = {
  '.xml': 'application/xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}
const root = resolve(process.argv.includes('--hosted') ? 'dist/hosted' : 'out')
const port = Number(process.argv[2] || 4784)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid preview port')
await readFile(resolve(root, 'index.html'))
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  // Local static previews never contact a checkout provider.
  if (path === '/api/billing/availability' && process.argv.includes('--hosted')) {
    res.writeHead(200, { 'Content-Type': types['.json'] })
    return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({enabled:false}))
  }
  if (path === '/purrgress') return res.writeHead(308, { Location: '/purrgress/' }).end()
  const relative = path.replace(/^\/(?:purrgress\/)?/, '') || 'index.html'
  const file = /^(?:(?:vi\/)?(?:guides|tools|(?:features|how-to|compare|use-cases|tools|templates)\/[a-z0-9-]+)|tour|templates|pricing|projects|report|(?:help|terms|privacy|refunds|security)(?:-vi)?(?:-tab)?)$/.test(relative) ? relative+'.html' : relative
  const type = types[extname(file)]
  if (!type || !/^(?:[a-z-]+\/)*[a-z0-9-][a-z0-9~_.-]*$/i.test(file)) return res.writeHead(404).end()
  try {
    const data = await readFile(resolve(root, file))
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/purrgress/'))
