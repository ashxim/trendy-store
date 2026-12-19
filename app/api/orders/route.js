import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { fetchOrders, parseOrderFilters, normalizeFilters, ORDER_STATUSES } from '@/lib/ordersQuery'
import { normalizeStatus } from '@/lib/orderStatuses'
import { statusChangeFields } from '@/lib/orderLifecycle'
import { notifyOrderEvent } from '@/services/telegram'
import { handleCarrierNotificationTrigger } from '@/lib/notifications/service'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Orders storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const { searchParams } = new URL(request.url)
    const filters = parseOrderFilters(searchParams)
    const limit = Math.min(5000, Math.max(1, parseInt(searchParams.get('limit'), 10) || 5000))
    const [orders, statsRes] = await Promise.all([
      fetchOrders(filters, { max: limit }),
      supabaseAdmin.from('orders').select('total_price,status,created_at'),
    ])
    if (statsRes.error) throw new Error(statsRes.error.message)
    const now = new Date()
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    let todayCount = 0
    let revenue = 0
    let total = 0
    const counts = {}
    ORDER_STATUSES.forEach((s) => { counts[s] = 0 })
    ;(statsRes.data || []).forEach((o) => {
      total += 1
      const status = normalizeStatus(o.status)
      counts[status] = (counts[status] || 0) + 1
      if (o.created_at) {
        const d = new Date(o.created_at)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        if (key === todayKey) todayCount += 1
      }
      /* Revenue card counts delivered orders only (same rule as accounting). */
      if (status === 'delivered') revenue += Math.max(0, Number(o.total_price) || 0)
    })
    return NextResponse.json({
      orders,
      stats: { total, todayCount, revenue, pending: counts.new || 0, counts },
    })
  } catch (error) {
    console.error('[API Orders] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 })
  }
}

export async function PATCH(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json().catch(() => ({}))
    const id = String(body.id || '').trim()
    const status = String(body.status || '').trim()
    if (!id || !UUID_RE.test(id)) return NextResponse.json({ error: 'Valid id is required' }, { status: 400 })
    if (status && !ORDER_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Invalid status', statuses: ORDER_STATUSES }, { status: 400 })
    }
    const { data: existing, error: findError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', id)
      .maybeSingle()
    if (findError) throw new Error(findError.message)
    if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    /* Manual carrier details fallback editable from the dashboard. */
    const deliveryFields = {}
    const textFields = {
      office_code: 100,
      office_name: 200,
      office_address: 300,
      office_maps_url: 500,
      driver_name: 150,
      driver_phone: 40,
    }
    if ('delivery_type' in body) {
      const type = String(body.delivery_type || '').trim().toLowerCase()
      if (!['home', 'office', ''].includes(type)) return NextResponse.json({ error: 'Invalid delivery_type' }, { status: 400 })
      deliveryFields.delivery_type = type || null
    }
    for (const [key, max] of Object.entries(textFields)) {
      if (key in body) deliveryFields[key] = body[key] == null ? null : (String(body[key]).trim().slice(0, max) || null)
    }
    if ('whatsapp_opt_in' in body) deliveryFields.whatsapp_opt_in = Boolean(body.whatsapp_opt_in)

    if (!status && !Object.keys(deliveryFields).length) {
      return NextResponse.json({ error: 'No valid fields provided' }, { status: 400 })
    }

    let fields = { ...deliveryFields }
    let statusChanged = false
    if (status) {
      statusChanged = status !== normalizeStatus(existing.status)
      fields = statusChanged
        ? statusChangeFields(existing, status, {
            by: 'admin',
            note: typeof body.note === 'string' ? body.note : '',
            extra: deliveryFields,
          })
        : { ...fields }
      if (!Object.keys(fields).length) fields = { updated_at: new Date().toISOString() }
    }
    const { data, error } = await supabaseAdmin
      .from('orders')
      .update(fields)
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (error) {
      if (/column .* does not exist|schema cache|PGRST204/i.test(error.message || '')) {
        return NextResponse.json({ error: 'طبّق ملف SQL الجديد لإشعارات واتساب أولًا.' }, { status: 400 })
      }
      throw new Error(error.message)
    }
    if (!data) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    if (statusChanged && ['confirmed', 'delivered', 'returned', 'cancelled', 'failed', 'shipped'].includes(status)) {
      try {
        await notifyOrderEvent(status === 'cancelled' ? 'cancelled' : status, { ...existing, ...fields })
      } catch (e) { /* Telegram is fail-safe */ }
      try {
        await handleCarrierNotificationTrigger(data, { changedStatus: status })
      } catch (e) { /* WhatsApp is fail-safe */ }
    }
    return NextResponse.json({ order: data })
  } catch (error) {
    console.error('[API Orders] PATCH error:', error.message)
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 })
  }
}

/* Hard delete. Chosen over soft delete because the owner wants deleted orders
   to disappear for good. order_items rows are removed first and the foreign key
   also has ON DELETE CASCADE. Body: { ids: [...] } or { filters: {...} }. */
export async function DELETE(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json().catch(() => ({}))
    let ids = Array.isArray(body.ids)
      ? body.ids.map((id) => String(id || '').trim()).filter((id) => UUID_RE.test(id))
      : null
    if (!ids) {
      if (body.filters && typeof body.filters === 'object') {
        const rows = await fetchOrders(normalizeFilters(body.filters), { max: 20000 })
        ids = rows.map((o) => o.id)
      } else {
        return NextResponse.json({ error: 'ids or filters are required' }, { status: 400 })
      }
    }
    ids = Array.from(new Set(ids))
    if (!ids.length) return NextResponse.json({ deleted: 0 })

    let deleted = 0
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100)
      const { error: itemsError } = await supabaseAdmin.from('order_items').delete().in('order_id', chunk)
      if (itemsError) {
        /* order_items may not exist in an older database; cascade still covers it. */
        console.warn('[API Orders] DELETE order_items warning:', itemsError.message)
      }
      const { data, error } = await supabaseAdmin.from('orders').delete().in('id', chunk).select('id')
      if (error) throw new Error(error.message)
      deleted += (data || []).length
    }
    return NextResponse.json({ deleted })
  } catch (error) {
    console.error('[API Orders] DELETE error:', error.message)
    return NextResponse.json({ error: 'Failed to delete orders' }, { status: 500 })
  }
}
