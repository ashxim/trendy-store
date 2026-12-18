import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/adminAuth'
import { getOrderLabel } from '@/lib/shipping/service'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const { searchParams } = new URL(request.url)
    const orderId = String(searchParams.get('orderId') || '').trim()
    if (!UUID_RE.test(orderId)) return NextResponse.json({ ok: false, error: 'orderId is required' }, { status: 400 })
    const res = await getOrderLabel(orderId)
    if (!res.ok) return NextResponse.json(res, { status: res.code === 'CARRIER_NOT_CONFIGURED' ? 409 : 502 })
    return NextResponse.json(res)
  } catch (error) {
    console.error('[API Shipping Label] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل جلب ملصق الشحن.' }, { status: 500 })
  }
}
