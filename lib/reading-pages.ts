// Let people browse a long, variable-width catalogue without shortening a
// single title. A page break falls between entries, never inside a name.
// The first visible entry is kept as an anchor when the viewport changes.
export function readingPages<T>(
  rows: readonly T[],
  capacity: number,
  weight: (row: T, previous?: T) => number,
  maxRows = 8,
) {
  const pages: { first: number; rows: T[] }[] = []
  let sum = 0
  rows.forEach((row, i) => {
    const page = pages.at(-1)
    const width = Math.max(1, weight(row, page?.rows.at(-1)))
    if (!page || sum + width > capacity || page.rows.length >= maxRows) {
      pages.push({ first: i, rows: [row] })
      // A repeated category needs its heading again at the top of a new page.
      sum = page ? Math.max(1, weight(row)) : width
    } else {
      page.rows.push(row)
      sum += width
    }
  })
  return pages
}
export function atAnchor(pages: { first: number }[], anchor: number) {
  return Math.max(
    0,
    pages.findLastIndex((p) => p.first <= anchor),
  )
}
