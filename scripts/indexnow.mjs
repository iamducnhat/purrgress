import { randomBytes, createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { PUBLIC_SITE } from '../lib/public-links.ts'

// This per-host file is publicly verifiable on the live site, but never goes
// into a source checkout, a fork, the sitemap, a log or the standalone build.
const keyFile = 'hosted/indexnow.local.json'
const stateFile = 'hosted/indexnow-sent.local.json'
const validKey = /^[0-9a-f]{48}$/
async function key() {
  const { token } = JSON.parse(await readFile(keyFile, 'utf8'))
  if (!validKey.test(token)) throw Error('Invalid local IndexNow file')
  return token
}
export async function includeIndexKey(emit) {
  try {
    const token = await key()
    await emit(token + '.txt', token)
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
}

export function indexUrls(xml) {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  if (!urls.length || urls.length > 10000 || new Set(urls).size !== urls.length)
    throw Error('Check sitemap count')
  for (const address of urls) {
    const url = new URL(address)
    if (
      url.origin !== new URL(PUBLIC_SITE).origin ||
      url.href !== address ||
      !/^\/(?:|pricing|templates|(?:help|terms|security|refunds|privacy)(?:-vi)?|(?:vi\/)?(?:guides|tools|(?:features|how-to|use-cases|compare|tools|templates)\/[a-z0-9-]+))$/.test(
        url.pathname,
      ) ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    )
      throw Error('Unexpected sitemap address')
  }
  return urls
}
async function main(action) {
  if (action === 'init') {
    await mkdir('hosted', { recursive: true })
    await writeFile(keyFile, JSON.stringify({ token: randomBytes(24).toString('hex') }) + '\n', {
      mode: 0o600,
      flag: 'wx',
    })
    console.log('IndexNow initialized. Build and deploy before submitting.')
    return
  }
  if (!['check', 'submit'].includes(action)) throw Error('Choose init, check or submit')
  const token = await key()
  const get = async (url) => {
    const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(18000) })
    if (!r.ok) throw Error('Live asset failed with HTTP ' + r.status)
    return r.text()
  }
  if ((await get(PUBLIC_SITE + token + '.txt')) !== token) throw Error('Verify the live host key')
  const live = await get(PUBLIC_SITE + 'sitemap.xml')
  if (live !== (await readFile('dist/hosted/sitemap.xml', 'utf8')))
    throw Error('Deployment does not match local manifest')
  const urls = indexUrls(live)
  let previous = {}
  try {
    previous = JSON.parse(await readFile(stateFile, 'utf8'))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  const available = {}
  const changed = []
  for (let i = 0; i < urls.length; i += 5) {
    await Promise.all(
      urls.slice(i, i + 5).map(async (address) => {
        const html = await get(address)
        if (
          !html.includes('rel="canonical" href="' + address + '"') ||
          /name="robots" content="noindex/.test(html)
        )
          throw Error('Not canonical or not indexable ' + address)
        const content = html
          .replace(/<script(?! type="application\/ld\+json")[^>]*>[\s\S]*?<\/script>/g, '')
          .replace(/<link rel="(?:stylesheet|preload)"[^>]*>/g, '')
        available[address] = createHash('sha256').update(content).digest('hex')
        if (available[address] !== previous[address]) changed.push(address)
      }),
    )
  }
  console.log(urls.length, 'canonical live pages,', changed.length, 'new or changed')
  if (action !== 'submit' || !changed.length) return
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({ host: new URL(PUBLIC_SITE).host, key: token, urlList: changed.sort() }),
  })
  console.log('IndexNow HTTP', res.status)
  if (![200, 202].includes(res.status)) throw Error('Provider rejected the submission')
  await writeFile(stateFile, JSON.stringify(available, null, 2) + '\n', { mode: 0o600 })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv[2]).catch((e) => {
    console.error(e.message.replace(/[a-f0-9]{48}/gi, '[key]'))
    process.exitCode = 1
  })
