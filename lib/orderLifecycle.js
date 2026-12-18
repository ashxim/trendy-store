import { normalizeStatus } from '@/lib/orderStatuses'

/* Append one entry to an order's status_history jsonb array. */
export function pushHistory(history, entry) {
  const list = Array.isArray(history) ? history.slice(-99) : []
  list.push({ at: new Date().toISOString(), ...entry })
  return list
}

/* Build the fields for a status change: new status, history entry and
   automatic timestamps (delivered_at). Returns an object for .update(). */
export function statusChangeFields(order, nextStatus, { by = 'admin', note = '', extra = {} } = {}) {
  const from = order?.status ? normalizeStatus(order.status) : null
  const to = normalizeStatus(nextStatus)
  const now = new Date().toISOString()
  const entry = { from, to, by, note: String(note || '').slice(0, 300) }
  const fields = {
    status: to,
    status_history: pushHistory(order?.status_history, entry),
    ...extra,
  }
  if (to === 'delivered' && !order?.delivered_at) fields.delivered_at = now
  return fields
}
