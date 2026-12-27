// Tiny arithmetic grammar shared by the browser, importer and both MCP servers.
// There is no host evaluator. A variable can only name another numeric field.
type Tree = { num: number } | { ref: string } | { op: string; args: Tree[] }
type Token = { value: string; start: number; end: number }
type Definition = { key: string; type: string; formula?: string; default?: string }
const functions: Record<string, number> = { ceil: 1, floor: 1, round: 1, abs: 1, min: 2, max: 2 }
function reject(): never {
  throw Error('formula')
}
function tokensFor(source: string) {
  if (typeof source !== 'string' || source.length > 240) reject()
  const result: Token[] = []
  const token =
    /\s+|\{\{\s*[A-Za-z][\w.-]{0,47}\s*\}\}|[A-Za-z][\w.]{0,47}|(?:0|[1-9]\d{0,9})(?:\.\d{1,8})?|[()+*/,-]/gy
  let k = 0
  while (k < source.length) {
    token.lastIndex = k
    const match = token.exec(source)
    if (!match || result.length > 100) reject()
    const value = match[0]
    if (value.trim()) result.push({ value, start: k, end: token.lastIndex })
    k = token.lastIndex
  }
  return result
}
export function expression(source: string) {
  const tokens = tokensFor(source)
  const refs = new Set<string>()
  const positions = new Map<Token, string>()
  let index = 0,
    depth = 0
  const read = () => tokens[index]?.value
  function accept(value: string) {
    if (read() !== value) return false
    index++
    return true
  }
  function group(): Tree {
    if (++depth > 24) reject()
    const result = term()
    depth--
    return result
  }
  function term(): Tree {
    if (accept('-')) return { op: 'neg', args: [group()] }
    if (accept('+')) return group()
    if (accept('(')) {
      const tree = sum()
      if (!accept(')')) reject()
      return tree
    }
    const token = tokens[index++]
    if (!token) reject()
    const { value } = token
    if (/^\d/.test(value)) return { num: Number(value) }
    if (!/^[A-Za-z{]/.test(value)) reject()
    if (accept('(')) {
      if (!Object.hasOwn(functions, value)) reject()
      const args = [sum()]
      if (accept(',')) args.push(sum())
      if (!accept(')') || args.length !== functions[value]) reject()
      return { op: value, args }
    }
    const key = value.startsWith('{{') ? value.slice(2, -2).trim() : value
    refs.add(key)
    positions.set(token, key)
    return { ref: key }
  }
  function product() {
    let left = group()
    while (read() === '*' || read() === '/')
      left = { op: tokens[index++].value, args: [left, group()] }
    return left
  }
  function sum() {
    let left = product()
    while (read() === '+' || read() === '-')
      left = { op: tokens[index++].value, args: [left, product()] }
    return left
  }
  const tree = sum()
  if (index !== tokens.length) reject()
  return {
    tree,
    refs,
    rename: (names: Map<string, string>) => {
      let copy = source
      for (const [token, key] of [...positions].reverse()) {
        if (!names.has(key)) continue
        copy = copy.slice(0, token.start) + '{{' + names.get(key) + '}}' + copy.slice(token.end)
      }
      return copy
    },
  }
}

export function formulaGraph(fields: Definition[]) {
  const byKey = new Map(fields.map((f) => [f.key, f]))
  const order = new Map<string, ReturnType<typeof expression>>()
  const visiting = new Set<string>()
  function visit(field: Definition) {
    const { key, formula } = field
    if (formula === undefined || order.has(key)) return
    if (visiting.has(key) || field.type !== 'number' || field.default !== undefined) reject()
    visiting.add(key)
    const parsed = expression(formula)
    for (const ref of parsed.refs) {
      const input = byKey.get(ref)
      if (!input || input.type !== 'number') reject()
      visit(input)
    }
    order.set(key, parsed)
    visiting.delete(key)
  }
  for (const f of fields) visit(f)
  return order
}
export function calculate(tree: Tree, values: Record<string, string>): number {
  if ('num' in tree) return tree.num
  if ('ref' in tree) {
    if (!Object.hasOwn(values, tree.ref) || !values[tree.ref]) reject()
    const num = Number(values[tree.ref])
    if (!Number.isFinite(num)) reject()
    return num
  }
  const [a, b] = tree.args.map((n) => calculate(n, values))
  let out: number
  switch (tree.op) {
    case '+':
      out = a + b
      break
    case '-':
      out = a - b
      break
    case '*':
      out = a * b
      break
    case '/':
      out = a / b
      break
    case 'neg':
      out = -a
      break
    case 'ceil':
      out = Math.ceil(a)
      break
    case 'floor':
      out = Math.floor(a)
      break
    case 'round':
      out = Math.round(a)
      break
    case 'abs':
      out = Math.abs(a)
      break
    case 'min':
      out = Math.min(a, b)
      break
    case 'max':
      out = Math.max(a, b)
      break
    default:
      reject()
  }
  if (!Number.isFinite(out) || Math.abs(out) > Number.MAX_SAFE_INTEGER) reject()
  // Avoid ceil(0.1 * 3 * 10) yielding 4 from floating-point noise.
  return Number(out.toPrecision(15))
}
