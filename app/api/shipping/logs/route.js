import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { carrierName, getShippingAdapter } from '@/lib/shipping/index'
import { statusMapRows } from '@/lib/shipping/statusMap'

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const { searchParams } = new URL(request.url)
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit'), 10) || 30))
    let logs = []
    let logsError = null
    const { data, error } = await supabaseAdmin
      .from('shipping_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) logsError = error.message
    else logs = data || []

    const orderIds = Array.from(new Set(logs.map((l) => l.order_id).filter(Boolean)))
    const numberById = {}
    if (orderIds.length) {
      const { data: orders } = await supabaseAdmin.from('orders').select('id, order_number').in('id', orderIds)
      ;(orders || []).forEach((o) => { numberById[o.id] = o.order_number })
    }
    logs = logs.map((l) => ({ ...l, order_number: l.order_id ? (numberById[l.order_id] || null) : null }))
    const adapter = getShippingAdapter()
    return NextResponse.json({
      logs,
      logsReady: !logsError,
      logsError,
      carrier: { name: carrierName(), configured: adapter.configured, manual: Boolean(adapter.isManual) },
      statusMap: statusMapRows(),
    })
  } catch (error) {
    console.error('[API Shipping Logs] error:', error.message)
    return NextResponse.json({ error: 'فشل تحميل سجل الشحن.' }, { status: 500 })
  }
}
