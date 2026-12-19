import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseProjectPlanJson } from '../plan-validation.ts'
import type { ProjectPlan } from '../types'

// The random key travels in a URL fragment and is never a query parameter.
const duration = 2 * 60 * 60 * 1000
const stamp = Buffer.from('PT1')
const location = (root: string, key: Buffer) =>
  join(root, createHash('sha256').update(key).digest('hex') + '.draft')

async function prune(root: string, now: number) {
  const entries = await readdir(root, { withFileTypes: true })
  let count = 0
  for (const entry of entries) {
    if (!entry.isFile() || !/^[0-9a-f]{64}\.draft$/.test(entry.name)) continue
    const path = join(root, entry.name)
    const info = await stat(path).catch(() => null)
    if (!info) continue
    if (info.mtimeMs < now - duration) await unlink(path).catch(() => {})
    else count++
  }
  return count
}

export async function propose(root: string, plan: ProjectPlan, now = Date.now()) {
  const data = JSON.stringify(plan)
  if (!parseProjectPlanJson(data).plan) throw new Error('invalid')
  await mkdir(root, { mode: 0o700, recursive: true })
  if ((await prune(root, now)) >= 32) throw new Error('full')
  const key = randomBytes(32),
    nonce = randomBytes(12)
  const expiry = Buffer.alloc(8)
  expiry.writeBigUInt64BE(BigInt(now + duration))
  const header = Buffer.concat([stamp, expiry, nonce])
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(header)
  const content = Buffer.concat([
    header,
    cipher.update(data, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  await writeFile(location(root, key), content, { flag: 'wx', mode: 0o600 })
  return { ticket: key.toString('base64url'), expiresAt: new Date(now + duration).toISOString() }
}

export async function review(
  root: string,
  ticket: string,
  now = Date.now(),
): Promise<ProjectPlan | null> {
  if (typeof ticket !== 'string' || !/^[\w-]{43}$/.test(ticket)) return null
  const key = Buffer.from(ticket, 'base64url')
  if (key.length !== 32 || key.toString('base64url') !== ticket) return null
  try {
    const file = await open(location(root, key), constants.O_RDONLY | constants.O_NOFOLLOW)
    let content
    try {
      const meta = await file.stat()
      if (!meta.isFile() || meta.size < 40 || meta.size > 2 * 1024 * 1024 + 39) return null
      content = await file.readFile()
    } finally {
      await file.close()
    }
    if (!content.subarray(0, 3).equals(stamp) || content.readBigUInt64BE(3) <= BigInt(now)) return null
    const cipher = createDecipheriv('aes-256-gcm', key, content.subarray(11, 23))
    cipher.setAAD(content.subarray(0, 23))
    cipher.setAuthTag(content.subarray(-16))
    const plan = Buffer.concat([cipher.update(content.subarray(23, -16)), cipher.final()])
    return parseProjectPlanJson(plan.toString('utf8')).plan
  } catch {
    return null
  }
}
