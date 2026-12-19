const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
export function duration(n: number) {
  if (n > 0 && n < 0.1) return '< 0,1 phút'
  if (n >= 60 && Number.isInteger(n)) {
    const minutes = n % 60
    return Math.floor(n / 60) + ' giờ' + (minutes ? ' ' + minutes + ' phút' : '')
  }
  return number.format(n) + ' phút'
}
