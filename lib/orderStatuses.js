/* Order lifecycle used by the dashboard, shipping and accounting.
   new -> confirmed -> ready_to_ship -> shipped -> delivered
   plus cancelled, returned, failed (no answer / failed delivery). */

export const ORDER_STATUSES = [
  'new',
  'confirmed',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
  'failed',
]

export const ORDER_STATUS_META = {
  new: { label: 'جديد', cls: 'st-pending', color: '#B45309' },
  confirmed: { label: 'مؤكد', cls: 'st-confirmed', color: '#1D4ED8' },
  ready_to_ship: { label: 'جاهز للإرسال', cls: 'st-ready', color: '#0E7490' },
  shipped: { label: 'تم الشحن', cls: 'st-shipped', color: '#6D28D9' },
  delivered: { label: 'تم التسليم', cls: 'st-delivered', color: '#15803D' },
  cancelled: { label: 'ملغى', cls: 'st-cancelled', color: '#B91C1C' },
  returned: { label: 'مرتجع', cls: 'st-returned', color: '#9F1239' },
  failed: { label: 'فشل التسليم / لا إجابة', cls: 'st-failed', color: '#C2410C' },
}

export const LEGACY_STATUS_MAP = {
  Pending: 'new',
  Confirmed: 'confirmed',
  Shipped: 'shipped',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
  new: 'new',
  confirmed: 'confirmed',
  ready_to_ship: 'ready_to_ship',
  shipped: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
  returned: 'returned',
  failed: 'failed',
}

export function normalizeStatus(value) {
  const raw = String(value || '').trim()
  return LEGACY_STATUS_MAP[raw] || 'new'
}

export function statusLabel(value) {
  const status = normalizeStatus(value)
  return ORDER_STATUS_META[status]?.label || status
}

export function statusMeta(value) {
  const status = normalizeStatus(value)
  return { status, ...(ORDER_STATUS_META[status] || ORDER_STATUS_META.new) }
}

/* Statuses that mean the parcel is with the carrier. */
export const IN_TRANSIT_STATUSES = ['ready_to_ship', 'shipped']

/* Terminal statuses. */
export const FINAL_STATUSES = ['delivered', 'cancelled', 'returned', 'failed']
