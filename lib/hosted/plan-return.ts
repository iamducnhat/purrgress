// Only a landing URL may open the billing panel. This is a display hint.
// The server checks the account and plan independently of the URL.
export function planReturn(url: URL): boolean {
  if (url.hash && url.hash !== '#home') return false
  const values = url.searchParams.getAll('billing')
  return values.length === 1 && (values[0] === 'return' || values[0] === 'sandbox')
}
