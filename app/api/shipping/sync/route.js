import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { refreshOrderStatus, syncInTransitOrders } from '@/lib/shipping/service'

export const maxDuration = 60

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

/* Manual refresh (admin token): POST { orderId } for one order, or {} for all. */
export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    if (body.orderId) {
      const res = await refreshOrderStatus(String(body.orderId), { by: 'admin' })
      return NextResponse.json(res)
    }
    const res = await syncInTransitOrders({ max: 100 })
    return NextResponse.json(res, { status: res.ok ? 200 : 200 })
  } catch (error) {
    console.error('[API Shipping Sync] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل تحديث حالات الطلبات.' }, { status: 500 })
  }
}

/* Vercel Cron (GET). Protected by CRON_SECRET when set; otherwise admin token. */
export async function GET(request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  const cronSecret = process.env.CRON_SECRET || ''
  const auth = request.headers.get('authorization') || ''
  if (cronSecret) {
    if (auth !== `Bearer ${cronSecret}`) return unauthorized()
  } else if (!isAdminRequest(request)) {
    return unauthorized()
  }
  try {
    const res = await syncInTransitOrders({ max: 100 })
    return NextResponse.json(res)
  } catch (error) {
    console.error('[API Shipping Cron] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل تحديث حالات الطلبات.' }, { status: 500 })
  }
}
