import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { getNotificationSettings, saveNotificationSettings } from '@/lib/notifications/settings'
import { formatSettingsForClient } from '@/lib/notifications/service'
import { whatsappProvidersStatus } from '@/lib/notifications/whatsapp'
import { cloudApiStatus } from '@/lib/notifications/whatsapp/providers/cloudApi'

function payload(settings) {
  return {
    ok: true,
    settings: formatSettingsForClient(settings),
    providerStatus: { ...whatsappProvidersStatus(), cloud: cloudApiStatus() },
  }
}

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const settings = await getNotificationSettings()
    return NextResponse.json(payload(settings))
  } catch (error) {
    console.error('[API Notification Settings] GET error:', error.message)
    return NextResponse.json({ ok: false, error: 'فشل تحميل إعدادات الإشعارات.' }, { status: 500 })
  }
}

export async function PUT(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const settings = await saveNotificationSettings(body || {})
    return NextResponse.json(payload(settings))
  } catch (error) {
    console.error('[API Notification Settings] PUT error:', error.message)
    return NextResponse.json({ ok: false, error: error.message || 'فشل حفظ الإعدادات.' }, { status: 500 })
  }
}
