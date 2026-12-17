export function formatDA(value) {
  const n = Number(value) || 0
  return n.toLocaleString('en-US').replace(/,/g, ' ') + ' د.ج'
}

export function discountPercent(price, compare) {
  const sale = Number(price) || 0
  const regular = Number(compare) || 0
  if (!(regular > sale) || regular <= 0) return 0
  return Math.round(((regular - sale) / regular) * 100)
}

export function slugify(input) {
  const base = String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return base || 'item'
}

export function normalizeImage(src) {
  const s = String(src || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return '/' + s
}
