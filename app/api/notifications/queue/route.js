import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { getNotificationQueue } from '@/lib/notifications/service'

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const limit = Math.min(100, Math.max(1, parseInt(new URL(request.url).searchParams.get('limit'), 10) || 50))
    const res = await getNotificationQueue({ limit })
    return NextResponse.json(res)
  } catch (error) {
    console.error('[API Notification Queue] error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل تحميل قائمة الرسائل.', items: [] }, { status: 500 })
  }
}
