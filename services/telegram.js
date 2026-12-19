import { formatPrice } from '@/lib/formatPrice'
import { statusLabel } from '@/lib/orderStatuses'

/* Telegram notifications — fail-safe: every function catches its own errors and
   never throws, so an order is never lost when Telegram is down.

   Env vars:
     TELEGRAM_BOT_TOKEN          bot token from BotFather (required)
     TELEGRAM_CHAT_ID            group chat id (negative for groups)
     TELEGRAM_MESSAGE_THREAD_ID  optional topic/thread id inside the group
     TELEGRAM_ALLOWED_USER_IDS   optional comma list of user ids allowed to press buttons
     TELEGRAM_WEBHOOK_SECRET     secret checked on /api/telegram/webhook
     NEXT_PUBLIC_SITE_URL        used for the dashboard link
*/

const TELEGRAM_API = 'https://api.telegram.org/bot'
const TIMEOUT_MS = 10000

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function siteUrl() {
  return String(process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

function dashboardUrl(orderId) {
  const base = siteUrl()
  if (!base) return null
  return orderId ? `${base}/admin?tab=orders&order=${encodeURIComponent(orderId)}` : `${base}/admin`
}

function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
}

async function apiCall(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return { ok: false, error: 'TELEGRAM_BOT_TOKEN is missing' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${TELEGRAM_API}${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      return { ok: false, error: json.description || `Telegram HTTP ${res.status}` }
    }
    return { ok: true, result: json.result }
  } catch (e) {
    return { ok: false, error: e.name === 'AbortError' ? 'Telegram timeout' : e.message }
  } finally {
    clearTimeout(timer)
  }
}

/* Low-level HTML message sender. Never throws. */
export async function sendTelegramMessage(text, { replyMarkup = null, chatId = null } = {}) {
  const target = chatId || process.env.TELEGRAM_CHAT_ID
  if (!process.env.TELEGRAM_BOT_TOKEN || !target) {
    console.warn('[Telegram] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID')
    return { ok: false, error: 'Telegram is not configured' }
  }
  const payload = {
    chat_id: target,
    text: String(text || '').slice(0, 4096),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  }
  const threadId = process.env.TELEGRAM_MESSAGE_THREAD_ID
  if (threadId != null && String(threadId).trim() !== '') {
    const n = Number(threadId)
    if (Number.isInteger(n)) payload.message_thread_id = n
  }
  if (replyMarkup) payload.reply_markup = replyMarkup
  const res = await apiCall('sendMessage', payload)
  if (!res.ok) console.error('[Telegram] sendMessage error:', res.error)
  return res
}

export async function answerCallbackQuery(callbackQueryId, text = '') {
  return apiCall('answerCallbackQuery', { callback_query_id: callbackQueryId, text: String(text).slice(0, 200) })
}

export async function editTelegramMessage(chatId, messageId, payload) {
  if (!chatId || !messageId) return { ok: false, error: 'Missing chat/message id' }
  return apiCall('editMessageText', { chat_id: chatId, message_id: messageId, parse_mode: 'HTML', disable_web_page_preview: true, ...payload })
}

function normalizeItems(order) {
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ name: order.productName || order.product_name || '', quantity: order.quantity || 1, unitPrice: order.productPrice || order.product_price || 0, subtotal: order.productPrice || order.product_price || 0 }]
  return items.map((it) => ({
    name: it.name || '',
    quantity: Math.max(1, Number(it.quantity ?? it.qty) || 1),
    unitPrice: Number(it.unitPrice ?? it.unit_price ?? it.price) || 0,
    subtotal: Number(it.subtotal ?? it.total) || 0,
  }))
}

function itemsBlock(order) {
  return normalizeItems(order).map((it, i) => {
    const subtotal = it.subtotal || it.unitPrice * it.quantity
    return `${i + 1}. ${escapeHtml(it.name)} — ${it.quantity} × ${escapeHtml(formatPrice(it.unitPrice))} = ${escapeHtml(formatPrice(subtotal))}`
  }).join('\n')
}

function adLine(order) {
  const tracking = order.tracking || {}
  const parts = []
  const source = order.utm_source || tracking.utm_source
  const campaign = order.utm_campaign || tracking.utm_campaign
  const content = order.utm_content || tracking.utm_content
  const fbclid = order.fbclid || tracking.fbclid
  if (source) parts.push(`utm_source=${source}`)
  if (campaign) parts.push(`utm_campaign=${campaign}`)
  if (content) parts.push(`utm_content=${content}`)
  if (fbclid) parts.push('fbclid')
  return parts.length ? escapeHtml(parts.join(' · ')) : ''
}

function newOrderMessage(order, { orderId = null, orderNumber = null } = {}) {
  const number = orderNumber || order.orderNumber || order.order_number || '—'
  const dateValue = order.orderDate || order.created_at || new Date().toISOString()
  const lines = [
    '🛍 <b>طلب جديد — Skinova</b>',
    `🧾 الطلب: <code>${escapeHtml(number)}</code>`,
    `👤 العميل: ${escapeHtml(order.customerName || order.customer_name || '—')}`,
    `📱 الهاتف: ${escapeHtml(order.phoneNumber || order.phone_number || '—')}`,
    `📍 الولاية: ${escapeHtml(order.wilaya || '—')}${order.wilayaId ? ` (${escapeHtml(order.wilayaId)})` : ''}`,
    `🏙 البلدية: ${escapeHtml(order.commune || '—')}`,
    `🚚 التوصيل: ${order.deliveryMethod === 'stopdesk' ? 'مكتب الاستلام (Stopdesk)' : 'إلى المنزل'}${order.deliveryMethod === 'stopdesk' && order.desk ? ` — ${escapeHtml(order.desk)}` : ''}`,
    `🏠 العنوان: ${escapeHtml(order.address || '—')}`,
  ]
  if (order.notes) lines.push(`📝 ملاحظات: ${escapeHtml(order.notes)}`)
  lines.push('', '📦 المنتجات:', itemsBlock(order), '')
  lines.push(`🚚 سعر التوصيل: ${escapeHtml(formatPrice(order.deliveryPrice ?? order.delivery_price ?? 0))}`)
  lines.push(`💵 المجموع (COD): <b>${escapeHtml(formatPrice(order.totalPrice ?? order.total_price ?? 0))}</b>`)
  if (order.offerSlug) lines.push(`🎁 عرض: ${escapeHtml(order.offerSlug)}`)
  const ad = adLine(order)
  if (ad) lines.push(`📣 المصدر: ${ad}`)
  const dash = dashboardUrl(orderId)
  if (dash) lines.push(`🔗 <a href="${escapeHtml(dash)}">فتح الطلب في لوحة التحكم</a>`)
  lines.push(`🕒 ${escapeHtml(new Date(dateValue).toLocaleString('en-GB'))}`)
  return lines.join('\n')
}

/* New order notification with optional inline buttons. */
export async function notifyNewOrder(order, { orderId = null, orderNumber = null } = {}) {
  if (!telegramConfigured()) return { ok: false, error: 'Telegram is not configured' }
  const rows = []
  if (orderId) {
    rows.push([
      { text: '✅ تأكيد', callback_data: `confirm:${orderId}` },
      { text: '❌ إلغاء', callback_data: `cancel:${orderId}` },
    ])
  }
  const dash = dashboardUrl(orderId)
  if (dash) rows.push([{ text: '📊 فتح في لوحة التحكم', url: dash }])
  const replyMarkup = rows.length ? { inline_keyboard: rows } : null
  try {
    return await sendTelegramMessage(newOrderMessage(order, { orderId, orderNumber }), { replyMarkup })
  } catch (e) {
    console.error('[Telegram] notifyNewOrder failed:', e.message)
    return { ok: false, error: e.message }
  }
}

const EVENT_TITLES = {
  confirmed: '✅ تم تأكيد الطلب',
  shipped: '🚚 تم إرسال الطلب إلى شركة التوصيل',
  ready_to_ship: '📦 الطلب جاهز للإرسال',
  delivered: '🎉 تم تسليم الطلب',
  returned: '↩️ تم إرجاع الطلب',
  cancelled: '❌ تم إلغاء الطلب',
  failed: '⚠️ فشل تسليم الطلب / لا إجابة',
  carrier_error: '🚨 خطأ من API شركة التوصيل',
  whatsapp_failed: '⚠️ فشل إرسال رسالة واتساب للعميل',
}

export async function notifyOrderEvent(type, order, extra = {}) {
  if (!telegramConfigured()) return { ok: false, error: 'Telegram is not configured' }
  const title = EVENT_TITLES[type] || `تحديث الطلب: ${escapeHtml(type)}`
  const id = order?.id || null
  const number = order?.order_number || order?.orderNumber || '—'
  const lines = [
    `<b>${title} — Skinova</b>`,
    `🧾 الطلب: <code>${escapeHtml(number)}</code>`,
    `👤 العميل: ${escapeHtml(order?.customer_name || order?.customerName || '—')}`,
    `📱 الهاتف: ${escapeHtml(order?.phone_number || order?.phoneNumber || '—')}`,
    `📍 الولاية: ${escapeHtml(order?.wilaya || '—')}`,
    `📌 الحالة: ${escapeHtml(statusLabel(order?.status))}`,
  ]
  const tracking = extra.trackingNumber || order?.tracking_number || null
  if (tracking) lines.push(`🔢 رقم التتبع: <code>${escapeHtml(tracking)}</code>`)
  if (order?.carrier_tracking_url) lines.push(`🔗 <a href="${escapeHtml(order.carrier_tracking_url)}">تتبع الطرد</a>`)
  if (order?.total_price != null) lines.push(`💵 المبلغ (COD): ${escapeHtml(formatPrice(order.total_price))}`)
  if (extra.error) lines.push(`⚠️ السبب: ${escapeHtml(String(extra.error).slice(0, 500))}`)
  if (type === 'carrier_error') lines.push('💡 يمكنك إعادة المحاولة من لوحة التحكم بعد التحقق من البيانات.')
  const dash = dashboardUrl(id)
  if (dash) lines.push(`🔗 <a href="${escapeHtml(dash)}">فتح الطلب في لوحة التحكم</a>`)
  try {
    return await sendTelegramMessage(lines.join('\n'))
  } catch (e) {
    console.error('[Telegram] notifyOrderEvent failed:', e.message)
    return { ok: false, error: e.message }
  }
}

/* Backwards-compatible entry used by older callers. */
export async function sendTelegramNotification(order) {
  return notifyNewOrder(order, {
    orderId: order?.id || null,
    orderNumber: order?.orderNumber || order?.order_number || null,
  })
}

export async function sendTelegramTest() {
  const chatId = process.env.TELEGRAM_CHAT_ID || ''
  const lines = [
    '✅ <b>رسالة اختبار — Skinova</b>',
    'الاتصال مع البوت يعمل بنجاح.',
    `💬 Chat ID: <code>${escapeHtml(chatId)}</code>`,
  ]
  if (!telegramConfigured()) {
    return { ok: false, error: 'أضف TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID في إعدادات البيئة أولًا.' }
  }
  try {
    const res = await sendTelegramMessage(lines.join('\n'))
    return res.ok ? { ok: true, message: 'تم إرسال رسالة الاختبار.' } : { ok: false, error: res.error || 'فشل إرسال رسالة الاختبار.' }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}

export function telegramStatus() {
  return {
    configured: telegramConfigured(),
    hasThreadId: Boolean(process.env.TELEGRAM_MESSAGE_THREAD_ID),
    hasWebhookSecret: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
    allowedUsersCount: String(process.env.TELEGRAM_ALLOWED_USER_IDS || '').split(',').map((s) => s.trim()).filter(Boolean).length,
  }
}
