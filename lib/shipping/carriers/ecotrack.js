/* Delivery Express (Ecotrack) adapter.
   Uses the existing env vars:
     DELIVERY_API_URL    base URL, e.g. https://your-store.ecotrack.dz
     DELIVERY_API_TOKEN  API token (sent as Authorization: Bearer ...)

   Ecotrack single-order endpoints take query parameters only, and business
   errors can come back as HTTP 200 with { success: false, message, error }. */

import { mapCarrierStatus } from '@/lib/shipping/statusMap'
import { normalizePhone } from '@/lib/shipping/validate'

const API_TIMEOUT_MS = 15000
const ORDER_TYPE_DELIVERY = 1
const NOTIFICATION_STATUS = 'notification_on_order'

function getConfig() {
  const rawBase = String(process.env.DELIVERY_API_URL || '').trim()
  const baseUrl = rawBase.replace(/\/+$/, '').replace(/\/api\/v1$/i, '')
  const token = String(process.env.DELIVERY_API_TOKEN || '').trim().replace(/^bearer\s+/i, '')
  return { baseUrl, token }
}

export function isEcotrackConfigured() {
  const { baseUrl, token } = getConfig()
  return /^https:\/\//i.test(baseUrl) && Boolean(token)
}

function carrierError(message, code = 'CARRIER_ERROR', details = null) {
  const err = new Error(String(message || 'فشل الاتصال بشركة التوصيل.'))
  err.code = code
  if (details) err.details = details
  return err
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function entries(value) {
  if (Array.isArray(value)) return value
  if (isRecord(value)) return Object.values(value)
  return []
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== ''
}

function parseApiError(body, fallback) {
  if (!isRecord(body)) {
    if (typeof body === 'string' && body.trim()) return body.trim().slice(0, 500)
    return fallback
  }
  if (isRecord(body.errors)) {
    const parts = []
    for (const [field, value] of Object.entries(body.errors)) {
      const list = Array.isArray(value) ? value : [value]
      for (const msg of list) {
        if (typeof msg === 'string' && msg.trim()) parts.push(`${field}: ${msg.trim()}`)
      }
    }
    if (parts.length) return parts.join(' · ')
  }
  if (typeof body.message === 'string' && body.message.trim()) return body.message.trim()
  if (typeof body.error === 'string' && body.error.trim()) return body.error.trim()
  return fallback
}

async function request(method, path, query = {}, { raw = false } = {}) {
  const { baseUrl, token } = getConfig()
  if (!baseUrl || !token) throw carrierError('إعدادات Delivery Express غير مكتملة (DELIVERY_API_URL / DELIVERY_API_TOKEN).', 'CARRIER_NOT_CONFIGURED')

  const url = new URL(`${baseUrl}/api/v1${path}`)
  for (const [key, value] of Object.entries(query)) {
    if (hasValue(value)) url.searchParams.set(key, String(value).trim())
  }

  let res
  try {
    res = await fetch(url.toString(), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: raw ? '*/*' : 'application/json',
      },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    })
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') {
      throw carrierError('انتهت مهلة الاتصال بشركة التوصيل.', 'TIMEOUT')
    }
    throw carrierError(`تعذر الاتصال بشركة التوصيل: ${e.message}`, 'CARRIER_ERROR')
  }

  if (raw) {
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      let parsed = null
      try { parsed = JSON.parse(text) } catch (e) { /* not JSON */ }
      throw carrierError(parseApiError(parsed, `فشل تحميل الملصق (${res.status}).`), res.status === 429 ? 'RATE_LIMITED' : 'CARRIER_ERROR')
    }
    const contentType = String(res.headers.get('content-type') || '').toLowerCase()
    const buffer = Buffer.from(await res.arrayBuffer())
    if (contentType.includes('json') || contentType.includes('html')) {
      let parsed = null
      try { parsed = JSON.parse(buffer.toString('utf8')) } catch (e) { /* ignore */ }
      if (parsed && parsed.success === false) throw carrierError(parseApiError(parsed, 'رفضت شركة التوصيل تحميل الملصق.'), 'CARRIER_REJECTED')
      if (contentType.includes('html')) throw carrierError('لم ترجع شركة التوصيل ملف PDF للملصق.', 'CARRIER_ERROR')
    }
    return { buffer, contentType }
  }

  let body = null
  const text = await res.text().catch(() => '')
  if (text) {
    try { body = JSON.parse(text) } catch (e) { body = text }
  }

  if (!res.ok) {
    const message = parseApiError(body, `فشل طلب شركة التوصيل (${res.status}).`)
    const code = res.status === 429 ? 'RATE_LIMITED' : res.status === 401 || res.status === 403 ? 'AUTH_FAILED' : 'CARRIER_ERROR'
    throw carrierError(message, code)
  }
  if (isRecord(body) && body.success === false) {
    throw carrierError(parseApiError(body, 'رفضت شركة التوصيل الطلب.'), 'CARRIER_REJECTED')
  }
  if (isRecord(body) && body.status === 'error') {
    throw carrierError(parseApiError(body, 'رفضت شركة التوصيل الطلب.'), 'CARRIER_REJECTED')
  }
  return body
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function resolveCommune(order) {
  const wilayaId = Number(order.wilaya_id)
  const wanted = normalizeText(order.commune)
  let list = []
  try {
    const data = await request('GET', '/get/communes', { wilaya_id: wilayaId })
    list = entries(data)
      .filter(isRecord)
      .map((c) => ({
        nom: String(c.nom ?? c.name ?? c.commune ?? '').trim(),
        wilaya_id: Number(c.wilaya_id ?? wilayaId),
        code_postal: hasValue(c.code_postal) ? String(c.code_postal).trim() : '',
        has_stop_desk: Number(c.has_stop_desk) === 1,
      }))
      .filter((c) => c.nom && (!Number.isFinite(c.wilaya_id) || c.wilaya_id === wilayaId))
  } catch (e) {
    /* Fall back to the commune text saved on the order when lookup fails. */
  }
  let match = null
  if (wanted) {
    match = list.find((c) => normalizeText(c.nom) === wanted) || null
    if (!match) {
      match = list.find((c) => normalizeText(c.nom).includes(wanted) || wanted.includes(normalizeText(c.nom))) || null
    }
  }
  return match || { nom: String(order.commune || '').trim(), code_postal: '', has_stop_desk: false }
}

/* Delivery Express only needs a short label. Use the brand / first word
   (for example "Arencia Vitamin C Booster Shot" -> "Arencia"). */
export function shortProductName(name) {
  let text = String(name || '').trim()
  if (!text) return ''
  /* Drop Arabic/French descriptions after a dash, pipe or colon. Keep
     hyphenated names such as "Bio-Taches" together. */
  text = text.split(/\s+[-—–|:]\s+|[—–|]/)[0].trim()
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  let take = 1
  /* Keep titles like "Dr. Althea" as one brand. */
  if (/^(dr\.?|prof\.?)$/i.test(words[0])) take = Math.min(2, words.length)
  return words.slice(0, take).join(' ')
}

function productLabel(order) {
  const items = Array.isArray(order.items) ? order.items : []
  const names = items.length
    ? items.filter((it) => it && it.name).map((it) => shortProductName(it.name))
    : [shortProductName(order.product_name)]
  const unique = Array.from(new Set(names.filter(Boolean)))
  const text = unique.join(', ') || shortProductName(order.product_name) || 'Produit'
  return text.slice(0, 255)
}

function extractTracking(body) {
  const keys = ['tracking', 'tracking_number', 'tracking_id', 'numero_tracking', 'n_tracking', 'track']
  const from = (node) => {
    if (!isRecord(node)) return null
    for (const key of keys) {
      if (hasValue(node[key])) return String(node[key]).trim()
    }
    return null
  }
  if (!isRecord(body)) return null
  return from(body)
    || (isRecord(body.data) ? (from(body.data) || from(body.data.order)) : null)
    || from(body.order)
    || null
}

function buildCreateQuery(order, shipment, commune) {
  const isStopDesk = (order.delivery_method === 'stopdesk') || shipment?.deliveryMethod === 'stopdesk'
  const phone = normalizePhone(order.phone_number)
  const address = String(order.address || order.desk || order.commune || order.wilaya || '').trim()
  const query = {
    reference: String(order.order_number || '').trim(),
    nom_client: String(order.customer_name || '').trim(),
    telephone: phone,
    adresse: address,
    commune: commune.nom || String(order.commune || '').trim(),
    code_wilaya: Number(order.wilaya_id),
    montant: Math.max(0, Math.round(Number(order.total_price) || 0)),
    produit: productLabel(order),
    type: ORDER_TYPE_DELIVERY,
    stop_desk: isStopDesk ? 1 : 0,
    weight: shipment?.weightKg || 0.5,
  }
  if (String(order.notes || '').trim()) query.remarque = String(order.notes).trim().slice(0, 255)
  if (isStopDesk) {
    const postal = hasValue(commune.code_postal)
      ? commune.code_postal
      : (/^\d+$/.test(String(order.desk_id || '').trim()) ? String(order.desk_id).trim() : '')
    if (postal) query.code_postal = postal
  }
  const phone2 = normalizePhone(order.phone_number_2 || order.phone2 || '')
  if (/^0[5-7]\d{8}$/.test(phone2) && phone2 !== phone) query.telephone_2 = phone2
  return query
}

function pickTrackingInfo(body, tracking) {
  const root = isRecord(body) && body.data !== undefined && body.activity === undefined ? body.data : body
  if (Array.isArray(root)) {
    const found = root.find((r) => isRecord(r) && hasValue(r.tracking) && String(r.tracking).trim() === tracking)
    if (found) return found
    return isRecord(root[0]) ? root[0] : {}
  }
  if (!isRecord(root)) return {}
  if (root.activity === undefined && isRecord(root[tracking])) return root[tracking]
  return root
}

function eventTimestamp(row, fallbackIndex) {
  const date = String(row?.date || '').trim()
  const time = String(row?.time || '').trim()
  if (date) {
    const text = /\d{2}:\d{2}/.test(date) ? date : `${date} ${time || '00:00:00'}`
    const ts = Date.parse(text.replace(' ', 'T'))
    if (Number.isFinite(ts)) return ts
  }
  return fallbackIndex
}

const ecotrackAdapter = {
  name: 'ecotrack',
  isManual: false,
  get configured() {
    return isEcotrackConfigured()
  },

  async createShipment(order, shipment) {
    if (!isEcotrackConfigured()) throw carrierError('إعدادات Delivery Express غير مكتملة.', 'CARRIER_NOT_CONFIGURED')
    if (!Number.isInteger(Number(order.wilaya_id)) || Number(order.wilaya_id) < 1 || Number(order.wilaya_id) > 58) {
      throw carrierError('رمز الولاية غير صحيح للإرسال إلى شركة التوصيل.', 'VALIDATION')
    }
    const commune = await resolveCommune(order)
    const query = buildCreateQuery(order, shipment, commune)
    if (!query.telephone) throw carrierError('رقم الهاتف غير صحيح.', 'VALIDATION')
    if (!query.adresse) throw carrierError('العنوان مطلوب للإرسال إلى شركة التوصيل.', 'VALIDATION')

    const body = await request('POST', '/create/order', query)
    const tracking = extractTracking(body)
    if (!tracking) throw carrierError('لم ترجع شركة التوصيل رقم تتبع للطلب.', 'CARRIER_REJECTED')

    return {
      ok: true,
      manual: false,
      trackingNumber: tracking,
      carrierReference: String(order.order_number || '').trim() || null,
      carrierId: null,
      carrierStatus: 'prete_a_expedier',
      status: 'ready_to_ship',
      trackingUrl: null,
      labelUrl: null,
      message: `تم إنشاء الشحنة لدى Delivery Express — رقم التتبع: ${tracking}`,
    }
  },

  async getStatus(order) {
    const tracking = String(order.tracking_number || order.carrier_id || order.carrier_reference || '').trim()
    if (!tracking) throw carrierError('لا يوجد رقم تتبع لهذا الطلب.', 'VALIDATION')
    const body = await request('GET', '/get/tracking/info', { tracking })
    const info = pickTrackingInfo(body, tracking)
    const rows = entries(info.activity)
      .filter(isRecord)
      .filter((a) => !hasValue(a.tracking) || String(a.tracking).trim() === tracking)
      .map((row, index) => ({ row, index, ts: eventTimestamp(row, index) }))
      .sort((a, b) => (a.ts === b.ts ? a.index - b.index : a.ts - b.ts))

    let latestKey = null
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const key = String(rows[i].row.status || '').trim()
      if (key && key.toLowerCase() !== NOTIFICATION_STATUS) {
        latestKey = key
        break
      }
    }
    if (!latestKey) {
      return {
        ok: true,
        carrierStatus: 'prete_a_expedier',
        status: 'ready_to_ship',
        trackingUrl: null,
        labelUrl: null,
      }
    }
    const mapped = mapCarrierStatus(latestKey) || 'shipped'
    return {
      ok: true,
      carrierStatus: latestKey,
      status: mapped,
      trackingUrl: null,
      labelUrl: null,
    }
  },

  async cancelShipment(order) {
    const tracking = String(order.tracking_number || order.carrier_id || '').trim()
    if (!tracking) throw carrierError('لا يوجد رقم تتبع لإلغاء الشحنة.', 'VALIDATION')
    const body = await request('DELETE', '/delete/order', { tracking })
    if (isRecord(body) && body.delete === 'fail') {
      return { ok: false, message: 'رفضت شركة التوصيل حذف الطلب (ربما تم تأكيده/إرساله مسبقًا).' }
    }
    return { ok: true, message: 'تم حذف الشحنة من شركة التوصيل.' }
  },

  async getLabel(order) {
    const tracking = String(order.tracking_number || order.carrier_id || '').trim()
    if (!tracking) throw carrierError('لا يوجد رقم تتبع لطباعة الملصق.', 'VALIDATION')
    const { buffer, contentType } = await request('GET', '/get/order/label', { tracking }, { raw: true })
    if (!buffer?.length) throw carrierError('ملف الملصق فارغ.', 'CARRIER_ERROR')
    return {
      ok: true,
      pdfBase64: buffer.toString('base64'),
      contentType: contentType || 'application/pdf',
      filename: `label-${order.order_number || tracking}.pdf`,
    }
  },
}

export default ecotrackAdapter
