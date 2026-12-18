/* One price format for the whole site: "2 500 د.ج".
   Thousands are grouped with a non-breaking space so a price never splits
   across two lines, and digits stay Latin everywhere. */

export const CURRENCY = 'د.ج'
const GROUP_SEP = '\u00A0' // non-breaking space

export function formatNumber(value) {
  const n = Math.round(Number(value) || 0)
  const abs = Math.abs(n)
  const grouped = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEP)
  return (n < 0 ? '-' : '') + grouped
}

export function formatPrice(value) {
  return `${formatNumber(value)}${GROUP_SEP}${CURRENCY}`
}

/* For plain-text places (HTML attributes, option labels, notifications):
   wraps the price in Unicode LTR isolates so it cannot flip inside RTL text. */
export function formatPriceIsolated(value) {
  return `\u2066${formatPrice(value)}\u2069`
}

export function discountPercent(price, compare) {
  const sale = Number(price) || 0
  const regular = Number(compare) || 0
  if (!(regular > sale) || regular <= 0) return 0
  return Math.round(((regular - sale) / regular) * 100)
}
