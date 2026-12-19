import { normalizeAlgerianPhone } from '@/lib/notifications/phone'
import { buildVariables, normalizeProvider } from '@/lib/notifications/templates'
import { rateLimit } from '@/lib/rateLimit'

/* Official WhatsApp Business Cloud API (Meta) provider.
   Uses approved message templates only. No unofficial libraries.

   Env vars:
     WHATSAPP_SENDER_NUMBER         213772627280 (only for order messages)
     WHATSAPP_CLOUD_TOKEN           permanent token
     WHATSAPP_PHONE_NUMBER_ID       phone number id in Meta
     WHATSAPP_BUSINESS_ACCOUNT_ID   WhatsApp business account id
     WHATSAPP_APP_SECRET            webhook signature secret
     WHATSAPP_WEBHOOK_VERIFY_TOKEN  webhook verify token
*/

const GRAPH_VERSION = 'v21.0'
const TIMEOUT_MS = 15000
const MAX_ATTEMPTS = 3
const RETRY_DELAYS_MS = [500, 1500]

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function cloudConfig() {
  return {
    token: String(process.env.WHATSAPP_CLOUD_TOKEN || '').trim(),
    phoneNumberId: String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    businessAccountId: String(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim(),
    senderNumber: String(process.env.WHATSAPP_SENDER_NUMBER || '').trim(),
    appSecret: String(process.env.WHATSAPP_APP_SECRET || '').trim(),
    verifyToken: String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim(),
  }
}

function isCloudConfigured() {
  const cfg = cloudConfig()
  return Boolean(cfg.token && cfg.phoneNumberId)
}

function paramText(value) {
  const text = String(value == null ? '' : value).trim()
  return (text || '—').slice(0, 1024)
}

export function buildTemplatePayload({ order, templateKey, phone, settings }) {
  const template = settings?.templates?.[templateKey]
  if (!template) return null
  const vars = buildVariables(order, settings)
  const keys = Array.isArray(template.metaVariables) ? template.metaVariables : []
  const parameters = keys.map((key) => ({ type: 'text', text: paramText(vars[key]) }))
  return {
    messaging_product: 'whatsapp',
    to: phone,
    type: 'template',
    template: {
      name: template.metaName || `skinova_${templateKey}`,
      language: { code: template.language || 'ar' },
      components: [{ type: 'body', parameters }],
    },
  }
}

async function graphFetch(payload) {
  const cfg = cloudConfig()
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(cfg.phoneNumberId)}/messages`
  let lastError = ''
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      const base = RETRY_DELAYS_MS[attempt - 1] || 1500
      await sleep(base + Math.floor(Math.random() * 250))
    }
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json?.messages?.[0]?.id) {
        return { ok: true, messageId: json.messages[0].id }
      }
      const errMsg = json?.error?.message || `WhatsApp Cloud API HTTP ${res.status}`
      lastError = errMsg
      const retryable = res.status === 429 || res.status >= 500
      if (!retryable) break
      const retryAfter = Number(res.headers.get('retry-after'))
      if (Number.isFinite(retryAfter) && retryAfter > 0) await sleep(Math.min(retryAfter, 5) * 1000)
    } catch (e) {
      lastError = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'انتهت مهلة WhatsApp Cloud API' : (e.message || 'خطأ اتصال')
    }
  }
  return { ok: false, error: lastError || 'فشل إرسال رسالة واتساب.' }
}

const cloudApiProvider = {
  name: 'cloud_api',
  get configured() {
    return isCloudConfigured()
  },
  isManual: false,

  async send({ order, templateKey, phone, settings, message }) {
    if (!isCloudConfigured()) {
      return { ok: false, error: 'إعدادات WhatsApp Cloud API غير مكتملة (WHATSAPP_CLOUD_TOKEN / WHATSAPP_PHONE_NUMBER_ID).' }
    }
    const target = normalizeAlgerianPhone(phone || order?.phone_number)
    if (!target) return { ok: false, error: 'رقم هاتف العميل غير صحيح.' }

    /* Small in-memory rate limit: max 20 sends per second per server instance. */
    const limited = rateLimit('whatsapp-cloud-send', { limit: 20, windowMs: 1000 })
    if (!limited.ok) {
      return { ok: false, error: 'تم تجاوز حد الإرسال مؤقتًا. أعد المحاولة بعد ثانية.' }
    }

    const payload = buildTemplatePayload({ order, templateKey, phone: target, settings })
    if (!payload) return { ok: false, error: 'القالب غير موجود.' }
    const res = await graphFetch(payload)
    if (!res.ok) {
      /* Keep rendered text for dashboard preview, but return the provider error. */
      return { ok: false, error: res.error, message }
    }
    return { ok: true, providerMessageId: res.messageId, phone: target }
  },
}

export function cloudApiStatus() {
  const cfg = cloudConfig()
  return {
    configured: isCloudConfigured(),
    hasToken: Boolean(cfg.token),
    hasPhoneNumberId: Boolean(cfg.phoneNumberId),
    hasBusinessAccountId: Boolean(cfg.businessAccountId),
    hasSenderNumber: Boolean(cfg.senderNumber),
    hasAppSecret: Boolean(cfg.appSecret),
    hasVerifyToken: Boolean(cfg.verifyToken),
    senderNumber: cfg.senderNumber || '',
  }
}

export { normalizeProvider }
export default cloudApiProvider
