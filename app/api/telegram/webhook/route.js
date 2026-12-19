import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { statusChangeFields } from '@/lib/orderLifecycle'
import { normalizeStatus } from '@/lib/orderStatuses'
import { answerCallbackQuery, editTelegramMessage, notifyOrderEvent } from '@/services/telegram'
import { handleCarrierNotificationTrigger } from '@/lib/notifications/service'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function allowedUsers() {
  return String(process.env.TELEGRAM_ALLOWED_USER_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

/* Telegram webhook: handles inline buttons "confirm:<orderId>" and
   "cancel:<orderId>". Verifies the secret header set with setWebhook and only
   accepts actions from TELEGRAM_ALLOWED_USER_IDS. */
export async function POST(request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET || ''
  if (!secret) return NextResponse.json({ ok: false, error: 'Webhook secret is not configured' }, { status: 503 })
  const provided = request.headers.get('x-telegram-bot-api-secret-token') || ''
  if (provided !== secret) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ ok: false, error: 'Not configured' }, { status: 503 })

  let update
  try {
    update = await request.json()
  } catch (e) {
    return NextResponse.json({ ok: true }) // always 200 to Telegram on bad body
  }

  const cq = update?.callback_query
  if (!cq || !cq.data) return NextResponse.json({ ok: true })

  const userId = String(cq.from?.id || '')
  const allowed = allowedUsers()
  if (!allowed.length || !allowed.includes(userId)) {
    await answerCallbackQuery(cq.id, 'غير مسموح لك بهذا الإجراء.')
    return NextResponse.json({ ok: true })
  }

  const [action, orderId] = String(cq.data || '').split(':')
  if (!['confirm', 'cancel'].includes(action) || !UUID_RE.test(orderId || '')) {
    await answerCallbackQuery(cq.id, 'زر غير معروف.')
    return NextResponse.json({ ok: true })
  }

  try {
    const { data: order, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!order) {
      await answerCallbackQuery(cq.id, 'الطلب غير موجود.')
      return NextResponse.json({ ok: true })
    }
    const current = normalizeStatus(order.status)
    const target = action === 'confirm' ? 'confirmed' : 'cancelled'

    if (action === 'confirm' && current !== 'new') {
      await answerCallbackQuery(cq.id, `لا يمكن تأكيد طلب حالته: ${current}`)
      return NextResponse.json({ ok: true })
    }
    if (action === 'cancel' && ['delivered', 'returned'].includes(current)) {
      await answerCallbackQuery(cq.id, `لا يمكن إلغاء طلب حالته: ${current}`)
      return NextResponse.json({ ok: true })
    }

    const by = `telegram:${cq.from?.username || userId}`
    const fields = statusChangeFields(order, target, {
      by,
      note: action === 'confirm' ? 'تم التأكيد من تلغرام' : 'تم الإلغاء من تلغرام',
    })
    const { error: updateError } = await supabaseAdmin.from('orders').update(fields).eq('id', orderId)
    if (updateError) throw new Error(updateError.message)

    await answerCallbackQuery(cq.id, action === 'confirm' ? 'تم تأكيد الطلب ✅' : 'تم إلغاء الطلب ❌')

    const msg = cq.message
    if (msg?.chat?.id && msg?.message_id) {
      const oldText = String(msg.text || msg.caption || '').slice(0, 3500)
      const suffix = action === 'confirm'
        ? `\n\n✅ <b>تم التأكيد</b> بواسطة ${cq.from?.username ? '@' + cq.from.username.replace(/[<>&]/g, '') : 'المشرف'}`
        : `\n\n❌ <b>تم الإلغاء</b> بواسطة ${cq.from?.username ? '@' + cq.from.username.replace(/[<>&]/g, '') : 'المشرف'}`
      await editTelegramMessage(msg.chat.id, msg.message_id, { text: oldText + suffix })
    }
    try {
      await notifyOrderEvent(action === 'confirm' ? 'confirmed' : 'cancelled', { ...order, ...fields })
    } catch (e) { /* fail-safe */ }
    if (action === 'confirm') {
      try {
        await handleCarrierNotificationTrigger({ ...order, ...fields }, { changedStatus: 'confirmed' })
      } catch (e) { /* WhatsApp is fail-safe */ }
    }
  } catch (e) {
    console.error('[API Telegram Webhook] error:', e.message)
    await answerCallbackQuery(cq.id, 'حدث خطأ. حاول مجددًا.')
  }
  return NextResponse.json({ ok: true })
}
