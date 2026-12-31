// Inventory for a review, not a count of all possible runtime states.
// Run from the repository root. No project files or live services are opened.
import ts from 'typescript'
import { reviewPicker } from './picker-review.mjs'
import { readFileSync } from 'node:fs'
import { relative } from 'node:path'

const roots = ['app', 'components', 'web']
const files = roots.flatMap((root) => ts.sys.readDirectory(root, ['.tsx'])).sort()
const config = ts.parseJsonConfigFileContent(
  ts.parseConfigFileTextToJson('tsconfig.json', readFileSync('tsconfig.json', 'utf8')).config,
  ts.sys,
  process.cwd(),
)
const program = ts.createProgram(
  files,
  { ...config.options, noEmit: true },
  ts.createCompilerHost(config.options),
)
const checker = program.getTypeChecker()
const source = (node) => relative(process.cwd(), node.getSourceFile().fileName)
const rows = []
const tags = new Set()
const edges = new Set()
const uses = []
const unlabelled = []
const slots = []
const nativeDialogs = []
const unnamedSelects = []
const extraArrows = []
const labels = (node) => {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxElement(p) && p.openingElement.tagName.getText() === 'label') return true
    if (ts.isFunctionLike(p)) break
  }
  return false
}
function resolvesTo(node) {
  const sym = checker.getSymbolAtLocation(node)
  return sym && sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym
}
function declarationOf(tag) {
  const sym = resolvesTo(tag)
  const decl = sym?.valueDeclaration ?? sym?.declarations?.[0]
  if (
    decl &&
    ts.isExportAssignment(decl) &&
    ts.isCallExpression(decl.expression) &&
    decl.expression.expression.getText() === 'memo'
  )
    return decl.expression.arguments[0]
  if (!decl || !ts.isVariableDeclaration(decl) || !decl.initializer) return decl
  const call = decl.initializer
  // Resolve React.lazy(() => import('./Component')) to the default export.
  if (!ts.isCallExpression(call) || call.expression.getText() !== 'lazy') return decl
  const arrow = call.arguments[0]
  const body = arrow && ts.isArrowFunction(arrow) && arrow.body
  if (!body || !ts.isCallExpression(body) || body.expression.kind !== ts.SyntaxKind.ImportKeyword)
    return decl
  const moduleSymbol = resolvesTo(body.arguments[0])
  const component =
    moduleSymbol && checker.getExportsOfModule(moduleSymbol).find((s) => s.name === 'default')
  return component?.valueDeclaration ?? decl
}
const containsJsx = (node) =>
  ts.isJsxElement(node) ||
  ts.isJsxSelfClosingElement(node) ||
  ts.isJsxFragment(node) ||
  !!ts.forEachChild(node, containsJsx)
const selects = []
const actions = []
const legacy = []
const local = (name) => roots.includes(name.split('/')[0]) && name.endsWith('.tsx')

for (const file of files) {
  const tree = program.getSourceFile(file)
  const desc = {
    file,
    components: new Set(),
    children: new Set(),
    buttons: 0,
    selects: 0,
    dialogs: 0,
  }
  function walk(node, parent = '(page)') {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node)
    ) {
      const name =
        node.name?.getText(tree) ??
        (ts.isVariableDeclaration(node.parent) ? node.parent.name.getText(tree) : '')
      if (name && /^[A-Z]/.test(name) && node.body && containsJsx(node.body)) {
        desc.components.add(name)
        parent = name
      }
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
      const name = node.tagName.getText(tree)
      const attrs = new Map(
        node.attributes.properties.map((p) => [
          p.name?.getText(tree),
          p.initializer?.getText(tree),
        ]),
      )
      const ref = { file, line, parent }
      if (name === 'dialog') nativeDialogs.push(ref)
      if (name === 'button') {
        desc.buttons++
        const kids = node.parent.children?.filter((c) => !ts.isJsxText(c) || c.text.trim()) ?? []
        if (
          !attrs.has('aria-label') &&
          !attrs.has('aria-labelledby') &&
          !attrs.has('title') &&
          (!kids.length ||
            kids.every((k) => ts.isJsxSelfClosingElement(k) && /size=/.test(k.getText(tree))))
        )
          unlabelled.push(ref)
      }
      if (name === 'select') {
        desc.selects++
        const explicit = attrs.has('aria-label') || attrs.has('aria-labelledby')
        const check = reviewPicker(node)
        if (check.extraArrow) extraArrows.push(ref)
        const label = explicit
          ? 'aria'
          : labels(node) || check.namedById
            ? 'label'
            : attrs.has('id')
              ? 'check-id'
              : 'check-parent'
        selects.push({ ...ref, label })
        if (label.startsWith('check')) unnamedSelects.push(ref)
      }
      if (['div', 'span', 'li', 'p'].includes(name) && attrs.has('onClick') && !attrs.has('role'))
        actions.push(ref)
      if (/^['"]dialog['"]$/.test(attrs.get('role') ?? '') && !file.endsWith('/BoardDialog.tsx'))
        legacy.push(ref)
      if (name === 'BoardDialog') desc.dialogs++
      if (/^[A-Z]/.test(name)) {
        const decl = declarationOf(node.tagName)
        if (decl && local(source(decl))) {
          // Element aliases, varying icons and render props are slots, not
          // additional component definitions.
          if (
            !ts.isFunctionDeclaration(decl) &&
            !ts.isFunctionExpression(decl) &&
            !(
              ts.isVariableDeclaration(decl) &&
              decl.initializer &&
              (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))
            )
          ) {
            slots.push({ ...ref, tag: name })
            return ts.forEachChild(node, (child) => walk(child, parent))
          }
          const ident = decl.name?.getText() ?? name
          const child = source(decl) + '#' + ident
          const owner = file + '#' + parent
          desc.children.add(child)
          tags.add(child)
          edges.add(owner + ' → ' + child)
          uses.push({ ...ref, child })
        }
      }
    }
    ts.forEachChild(node, (child) => walk(child, parent))
  }
  walk(tree)
  rows.push({ ...desc, components: [...desc.components], children: [...desc.children].sort() })
}
const sum = (key) => rows.reduce((n, x) => n + x[key], 0)
const counts = {
  files: rows.length,
  definitions: rows.reduce((n, x) => n + x.components.length, 0),
  directlyResolved: tags.size,
  directPairs: edges.size,
  renderSites: uses.length,
  slotSites: slots.length,
  buttons: sum('buttons'),
  selects: selects.length,
  sharedDialogSites: sum('dialogs'),
  nativeDialogs: nativeDialogs.length,
}
console.log(
  JSON.stringify(
    {
      counts,
      rows,
      edges: [...edges].sort(),
      uses,
      selects,
      slots,
      nativeDialogs,
      review: { unlabelled, unnamedSelects, extraArrows, actions, legacy },
    },
    null,
    2,
  ),
)
