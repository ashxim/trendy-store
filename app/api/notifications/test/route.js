import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { sendTestNotification } from '@/lib/notifications/service'

export async function POST(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const phone = String(body.phone || body.number || '').trim()
    const templateKey = String(body.templateKey || 'office_pickup').trim()
    if (!phone) return NextResponse.json({ ok: false, error: 'أدخل رقم الهاتف أولًا.' }, { status: 400 })
    const res = await sendTestNotification(phone, templateKey)
    return NextResponse.json(res, { status: res.ok ? 200 : 400 })
  } catch (error) {
    console.error('[API Notification Test] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل إرسال رسالة الاختبار.' }, { status: 500 })
  }
}
