import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { bulkShipOrders, shipOrder } from '@/lib/shipping/service'
import { carrierName, getShippingAdapter } from '@/lib/shipping/index'

export const maxDuration = 60

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const ids = Array.isArray(body.ids) ? body.ids : (body.id ? [body.id] : [])
    const list = Array.from(new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))).slice(0, 50)
    if (!list.length) return NextResponse.json({ error: 'ids are required' }, { status: 400 })
    const rawLabels = body.productLabels && typeof body.productLabels === 'object' ? body.productLabels : {}
    const productLabels = {}
    for (const id of list) {
      const value = rawLabels[id] ?? (list.length === 1 ? body.productLabel : '')
      if (typeof value === 'string' && value.trim()) productLabels[id] = value.trim().slice(0, 255)
    }
    if (list.length === 1 && body.single) {
      const res = await shipOrder(list[0], { by: 'admin', productLabel: productLabels[list[0]] || null })
      return NextResponse.json(res)
    }
    const out = await bulkShipOrders(list, { by: 'admin', productLabels })
    return NextResponse.json({ ...out, carrier: carrierName(), configured: getShippingAdapter().configured })
  } catch (error) {
    console.error('[API Shipping Ship] error:', error.message)
    return NextResponse.json({ error: 'فشل إرسال الطلبات إلى شركة التوصيل.' }, { status: 500 })
  }
}
