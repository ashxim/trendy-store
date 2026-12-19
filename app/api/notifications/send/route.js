import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { getOrderRow, markManualSent, sendCustomerNotification } from '@/lib/notifications/service'

export async function POST(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const orderId = String(body.orderId || '').trim()
    const templateKey = String(body.templateKey || '').trim()
    const resend = Boolean(body.resend)
    if (!orderId || !templateKey) return NextResponse.json({ ok: false, error: 'orderId and templateKey are required' }, { status: 400 })
    if (body.markManualSent) {
      const res = await markManualSent(orderId, templateKey, { resend, notificationId: body.notificationId || null })
      return NextResponse.json(res, { status: res.ok ? 200 : 400 })
    }
    const order = await getOrderRow(orderId)
    if (!order) return NextResponse.json({ ok: false, error: 'الطلب غير موجود.' }, { status: 404 })
    const res = await sendCustomerNotification(order, templateKey, { trigger: 'manual', resend })
    return NextResponse.json(res, { status: res.ok || res.duplicate ? 200 : 400 })
  } catch (error) {
    console.error('[API Notifications Send] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل إرسال رسالة واتساب.' }, { status: 500 })
  }
}
