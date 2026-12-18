import { supabaseAdmin } from '@/lib/supabase'
import { ORDER_STATUSES, normalizeStatus } from '@/lib/orderStatuses'

export { ORDER_STATUSES }
const PAGE = 1000

/* Old rows may still have legacy status values before the migration runs. */
const LEGACY_BY_STATUS = {
  new: ['new', 'Pending'],
  confirmed: ['confirmed', 'Confirmed'],
  shipped: ['shipped', 'Shipped'],
  delivered: ['delivered', 'Delivered'],
  cancelled: ['cancelled', 'Cancelled'],
}

function normalizeRow(row) {
  return row ? { ...row, status: normalizeStatus(row.status) } : row
}

function clean(value, max = 120) {
  const s = value == null ? '' : String(value).trim()
  return s ? s.slice(0, max) : ''
}

function cleanDate(value) {
  const s = clean(value, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''
}

/* Search text goes into a PostgREST OR filter, so strip filter syntax. */
function cleanSearch(value) {
  return clean(value, 60).replace(/[%_,()\\]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function parseOrderFilters(searchParams) {
  const kind = clean(searchParams.get('kind'), 20)
  return {
    from: cleanDate(searchParams.get('from')),
    to: cleanDate(searchParams.get('to')),
    status: ORDER_STATUSES.includes(searchParams.get('status')) ? searchParams.get('status') : '',
    wilaya: clean(searchParams.get('wilaya')),
    q: cleanSearch(searchParams.get('q')),
    kind: ['product', 'offer'].includes(kind) ? kind : 'all',
  }
}

export function normalizeFilters(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const kind = clean(src.kind, 20)
  return {
    from: cleanDate(src.from),
    to: cleanDate(src.to),
    status: ORDER_STATUSES.includes(src.status) ? src.status : '',
    wilaya: clean(src.wilaya),
    q: cleanSearch(src.q),
    kind: ['product', 'offer'].includes(kind) ? kind : 'all',
  }
}

export function lineKind(item, order) {
  return (item?.kind === 'offer' || item?.offerId || item?.offer_id || order?.offer_id) ? 'offer' : 'product'
}

export function matchesKind(order, kind) {
  if (!kind || kind === 'all') return true
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ kind: order.offer_id ? 'offer' : 'product' }]
  return items.some((it) => lineKind(it, order) === kind)
}

function applyDbFilters(query, filters) {
  if (filters.from) query = query.gte('created_at', `${filters.from}T00:00:00`)
  if (filters.to) query = query.lte('created_at', `${filters.to}T23:59:59.999`)
  if (filters.status) query = query.in('status', LEGACY_BY_STATUS[filters.status] || [filters.status])
  if (filters.wilaya) query = query.eq('wilaya', filters.wilaya)
  if (filters.q) query = query.or(`customer_name.ilike.%${filters.q}%,phone_number.ilike.%${filters.q}%`)
  return query
}

/* All matching orders, newest first. Pages through Supabase 1000 rows at a
   time so large tables do not hit the row limit. */
export async function fetchOrders(rawFilters, { max = 5000 } = {}) {
  const filters = normalizeFilters(rawFilters)
  const out = []
  let offset = 0
  while (out.length < max) {
    let query = supabaseAdmin
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE - 1)
    query = applyDbFilters(query, filters)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    const rows = (data || []).map(normalizeRow)
    rows.forEach((o) => {
      if (matchesKind(o, filters.kind)) out.push(o)
    })
    if (rows.length < PAGE) break
    offset += PAGE
  }
  return out.slice(0, max)
}

export async function fetchOrdersByIds(ids) {
  const cleanIds = Array.from(new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean)))
  const out = []
  for (let i = 0; i < cleanIds.length; i += 200) {
    const chunk = cleanIds.slice(i, i + 200)
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .in('id', chunk)
      .order('created_at', { ascending: true })
    if (error) throw new Error(error.message)
    out.push(...(data || []).map(normalizeRow))
  }
  return out
}
