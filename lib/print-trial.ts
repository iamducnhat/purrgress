// Deliberately restricted to the two visible sample controls. Never reuse
// arbitrary template fields or any work-in-progress in a shared address.
export const printChoices = { pages: [2, 4, 8, 12, 24, 48], languages: [1, 2, 3, 4, 5, 6, 7, 8] }
export function printSizes(value: string | null) {
  const match = /^([0-9]{1,2})x([1-8])$/.exec(value ?? '')
  if (!match || !printChoices.pages.some((v) => String(v) === match[1])) return
  return { pages: match[1], languages: match[2] }
}
