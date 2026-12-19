import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { getOrderNotificationData } from '@/lib/notifications/service'

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const orderId = String(new URL(request.url).searchParams.get('orderId') || '').trim()
    if (!orderId) return NextResponse.json({ error: 'orderId is required' }, { status: 400 })
    const res = await getOrderNotificationData(orderId)
    return NextResponse.json(res, { status: res.ok ? 200 : 400 })
  } catch (error) {
    console.error('[API Notifications] GET error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل تحميل إشعارات الطلب.' }, { status: 500 })
  }
}
