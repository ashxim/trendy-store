import { formatPrice, discountPercent, formatPriceIsolated } from '@/lib/formatPrice'

/* Kept for older imports. New code uses lib/formatPrice + <Price />. */
export function formatDA(value) {
  return formatPrice(value)
}

export { discountPercent, formatPrice, formatPriceIsolated }

export function slugify(input) {
  const base = String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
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
