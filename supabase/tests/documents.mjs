import { readFileSync } from 'node:fs'
import { libraryOriginals } from '../../lib/originals.ts'
import { appendToProject } from '../../lib/compose.ts'
import release from '../../docs/examples/ra-mat-ban-cap-nhat.vi.json' with { type: 'json' }
const read = (p) =>
  JSON.parse(readFileSync(new URL('../../contracts/' + p, import.meta.url), 'utf8'))
const fixture = read('fixtures/cases.json')
const base = read(fixture.base)
const quote = (v) => "'" + v.replaceAll("'", "''") + "'"
const literal = (v) => quote(JSON.stringify(v)) + '::jsonb'
console.log(`create function tests.is_valid(doc text) returns boolean language plpgsql as $$
begin perform tracker_internal.assert_plan(doc::jsonb); return true;
exception when others then
  if sqlstate in ('P0001','22P05','22P02') then return false; end if;
  raise;
end $$;`)
for (const file of ['studio', 'solo', 'photo-book']) {
  const key = file.replace('-', '_')
  const source = literal(read('examples/' + file + '.json'))
  console.log(
    'create function tests.' +
      key +
      '() returns jsonb language sql as $test$ select ' +
      source +
      ' $test$;',
  )
  console.log(`select tests.expect('example ${key}', tests.is_valid(tests.${key}()::text));`)
}
for (const item of fixture.cases) {
  const doc = structuredClone(base)
  function patch(pointer, value, remove = false) {
    const parts = pointer
      .slice(1)
      .split('/')
      .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
    let node = doc
    for (const prop of parts.slice(0, -1)) node = node[prop]
    const last = parts.at(-1)
    if (remove) delete node[last]
    else node[last] = value
  }
  for (const op of ['replace', 'add'])
    for (const [path, value] of Object.entries(item[op] ?? {})) patch(path, value)
  for (const path of item.remove ?? []) patch(path, undefined, true)
  console.log(
    `select tests.expect(${quote(item.name)}, tests.is_valid(${quote(JSON.stringify(doc))})=${item.valid === true});`,
  )
}

console.log(`create function tests.decisions() returns jsonb language sql as $$ select ${literal(read('examples/decisions.json'))} $$;`)
console.log(
  `create function tests.workflow() returns jsonb language sql as $$ select ${literal(read('examples/workflow.json'))} $$;`,
)

// Generate a real composer output so client and SQL slider ID rules stay in sync.
const originals = libraryOriginals('vi')
const book = originals['photo-book']
const layout = book.plan.tasks.filter((t) => t.periodId === 'p2').map((t) => t.id)
const combined = appendToProject(book, originals['proof-pages'], layout).template
const recipe = appendToProject(combined, release, layout).template
console.log(
  `create function tests.project_recipe() returns jsonb language sql as $$ select ${literal(recipe)} $$;`,
)
