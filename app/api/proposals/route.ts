import { join } from 'node:path'
import { review } from '@/lib/planning/inbox'
import { isLocalRequest, boundedJson } from '@/lib/planning/local-origin'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const enabled =
  process.env.TRACKER_LOCAL_MCP === '1' ||
  (process.env.NODE_ENV === 'development' && process.env.TRACKER_LOCAL_MCP !== 'off')
const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  })
export async function POST(req: Request) {
  const deny = () => reply({ error: 'unavailable' }, 404)
  if (!enabled || !isLocalRequest(req.headers, true)) return deny()
  try {
    const body = await boundedJson(req, 256)
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1)
      return deny()
    if ('setup' in body && body.setup === true) {
      const port = new URL(req.url).port || '4783'
      return reply({
        mcpServers: {
          purrgress: {
            command: process.execPath,
            args: ['--experimental-strip-types', join(process.cwd(), 'scripts/mcp.mjs')],
            env: { TRACKER_PORT: port },
          },
        },
      })
    }
    if (!('ticket' in body) || typeof body.ticket !== 'string') return deny()
    const plan = await review(join(process.cwd(), '.local', 'proposals'), body.ticket)
    if (plan) return reply({ plan })
  } catch {
    /* Missing, invalid and expired tickets share one response. */
  }
  return deny()
}
