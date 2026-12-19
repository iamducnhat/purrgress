// Compare the browser parser with the portable examples and fixture expectations.
// Run with Node 24 and --experimental-strip-types. This script performs no writes.
import { readFileSync } from 'node:fs'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const fixture = JSON.parse(read('./fixtures/cases.json'))
const base = JSON.parse(read('./' + fixture.base))
const differences = []

function apply(obj, path, value, remove = false) {
  const parts = path
    .slice(1)
    .split('/')
    .map((p) => p.replaceAll('~1', '/').replaceAll('~0', '~'))
  let node = obj
  for (const part of parts.slice(0, -1)) node = node[part]
  const key = parts.at(-1)
  if (remove) delete node[key]
  else node[key] = value
}

function check(name, source, valid, expected = []) {
  try {
    const result = parseProjectPlanJson(source)
    const actual = result.plan !== null && !result.issues.some((i) => i.severity === 'error')
    if (actual !== valid)
      differences.push({
        name,
        expectedValid: valid,
        actualValid: actual,
        codes: result.issues.map((i) => i.code),
      })
    for (const item of expected) {
      if (
        !result.issues.some(
          (i) =>
            i.severity === (item.severity ?? 'error') && i.code === item.code && i.path === item.path,
        )
      ) {
        differences.push({
          name,
          missingIssue: item,
          actual: result.issues.map((i) => [i.code, i.path]),
        })
      }
    }
  } catch (error) {
    differences.push({ name, exception: error instanceof Error ? error.message : String(error) })
  }
}

for (const name of ['studio', 'solo', 'photo-book', 'tracking'])
  check('example ' + name, read('./examples/' + name + '.json'), true)
for (const test of fixture.cases) {
  const obj = structuredClone(base)
  for (const op of ['replace', 'add']) {
    for (const [path, value] of Object.entries(test[op] ?? {})) apply(obj, path, value)
  }
  for (const path of test.remove ?? []) apply(obj, path, undefined, true)
  check(test.name, JSON.stringify(obj), test.valid === true, test.expect)
}
check('duplicate JSON key', read('./fixtures/duplicate-key.json'), false)
for (const difference of differences) process.stdout.write(JSON.stringify(difference) + '\n')
if (differences.length) process.exitCode = 1
