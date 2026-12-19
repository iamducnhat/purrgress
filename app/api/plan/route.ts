import { suggestedEvidence } from '@/lib/planning/evidence'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { isLocalRequest, boundedJson } from '@/lib/planning/local-origin'
import { plannerInput, proposedPlan, requestBody, guardLocalFacts } from '@/lib/planning/proposal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const enabled =
  process.platform === 'darwin' &&
  (process.env.TRACKER_LOCAL_AI === 'apple' ||
    (process.env.NODE_ENV === 'development' && process.env.TRACKER_LOCAL_AI !== 'off'))
const reply = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const known = [
  'too_long',
  'unexpected_number',
  'out_of_scope',
  'wrong_audience',
  'declined',
  'language',
  'busy',
  'duplicate',
  'bad_goal',
  'bad_links',
  'invalid_output',
  'generation',
  'unavailable',
  'private',
  'timeout',
  'invalid',
  'cancelled',
]
let active = false

function run(input: string | null, signal: AbortSignal): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const binary = path.join(process.cwd(), '.local', 'planner.apple')
    const fail = (code: string) => reject(new Error(code))
    if (signal.aborted) return fail('cancelled')
    const child = execFile(
      binary,
      input === null ? ['--status'] : [],
      {
        timeout: input === null ? 6500 : 90000,
        signal,
        maxBuffer: 128 * 1024,
        encoding: 'utf8',
        env: {
          NODE_ENV: process.env.NODE_ENV,
          HOME: process.env.HOME,
          TMPDIR: process.env.TMPDIR,
          PATH: '/usr/bin:/bin',
          LANG: 'en_US.UTF-8',
        },
      },
      (error, stdout) => {
        if (signal.aborted) return fail('cancelled')
        if (error) return fail(error.killed ? 'timeout' : 'unavailable')
        try {
          const data = JSON.parse(stdout)
          if (data.error) return fail(known.includes(data.error) ? data.error : 'generation')
          resolve(data)
        } catch {
          fail('invalid_output')
        }
      },
    )
    child.stdin?.on('error', () => fail('unavailable'))
    child.stdin?.end(input ?? '')
  })
}

export async function GET(request: Request) {
  if (!enabled || !isLocalRequest(request.headers)) return reply({ languages: [] })
  try {
    const status = await run(null, request.signal)
    return reply({ languages: status.languages ?? [] })
  } catch {
    return reply({ languages: [] })
  }
}

export async function POST(request: Request) {
  if (!enabled || !isLocalRequest(request.headers, true)) return reply({ error: 'unavailable' }, 403)
  if (active) return reply({ error: 'busy' }, 429)
  active = true
  try {
    const data = await boundedJson(request, 48 * 1024)
    const input = requestBody(data)
    const prompt = plannerInput(input)
    const output = await run(JSON.stringify(prompt), request.signal)
    const grounded = guardLocalFacts(input.base, output, prompt)
    const result = proposedPlan(input.base, grounded)
    const coverage = suggestedEvidence(result.plan, output.evidence)
    return reply({ ...result, coverage, notes: [...result.notes, ...grounded.gates] })
  } catch (error) {
    const code = error instanceof Error && known.includes(error.message) ? error.message : 'invalid'
    return reply({ error: code }, code === 'busy' ? 429 : code === 'timeout' ? 504 : 422)
  } finally {
    active = false
  }
}
