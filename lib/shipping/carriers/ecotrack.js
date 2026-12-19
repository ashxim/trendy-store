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
const DESKS_CACHE_TTL_MS = 10 * 60 * 1000
const desksCache = { at: 0, list: [] }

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

/* Default product text sent to Delivery Express: full product names joined
   with " + ". The admin can edit this text before sending the order. */
export function defaultCarrierProductLabel(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const parts = items
    .filter((it) => it && it.name)
    .map((it) => `${String(it.name).trim()}${Number(it.quantity) > 1 ? ` x${Number(it.quantity)}` : ''}`)
    .filter(Boolean)
  const text = parts.join(' + ') || String(order?.product_name || '').trim() || 'Produit'
  return text.slice(0, 255)
}

function productLabel(order, customLabel) {
  const custom = String(customLabel || '').trim()
  if (custom) return custom.slice(0, 255)
  return defaultCarrierProductLabel(order)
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

function buildCreateQuery(order, shipment, commune, customLabel) {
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
    produit: productLabel(order, customLabel),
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

function firstValue(sources, keys) {
  for (const src of sources) {
    if (!isRecord(src)) continue
    for (const key of keys) {
      const val = src[key]
      if (hasValue(val) && typeof val !== 'object') return String(val).trim()
    }
  }
  return ''
}

function firstObject(sources, keys) {
  for (const src of sources) {
    if (!isRecord(src)) continue
    for (const key of keys) {
      if (isRecord(src[key])) return src[key]
    }
  }
  return null
}

function toCoordinate(value) {
  if (!hasValue(value)) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function mapsUrlFrom(lat, lng, rawUrl) {
  const raw = String(rawUrl || '').trim()
  if (raw) {
    if (/^https?:\/\//i.test(raw)) return raw
    const coord = raw.match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/)
    if (coord) return `https://www.google.com/maps?q=${coord[1]},${coord[2]}`
  }
  if (lat != null && lng != null) return `https://www.google.com/maps?q=${lat},${lng}`
  return ''
}

function rawDate(row) {
  if (!isRecord(row)) return ''
  const date = String(row.date || '').trim()
  const time = String(row.time || '').trim()
  if (date) {
    const text = /\d{2}:\d{2}/.test(date) ? date : `${date} ${time || '00:00:00'}`
    const ts = Date.parse(text.replace(' ', 'T'))
    if (Number.isFinite(ts)) return new Date(ts).toISOString()
    return text
  }
  const fallback = firstValue([row], ['updated_at', 'last_update', 'updatedAt', 'created_at', 'date_livraison'])
  if (fallback) {
    const ts = Date.parse(fallback)
    return Number.isFinite(ts) ? new Date(ts).toISOString() : fallback
  }
  return ''
}

function normalizeDeliveryTypeValue(value) {
  if (typeof value === 'boolean') return value ? 'office' : 'home'
  const raw = String(value == null ? '' : value).trim().toLowerCase()
  if (!raw) return ''
  if (['1', 'true', 'yes', 'office', 'stopdesk', 'stop_desk', 'stop desk', 'desk', 'point', 'pickup'].includes(raw)) return 'office'
  if (['0', 'false', 'no', 'home', 'domicile', 'door', 'livraison'].includes(raw)) return 'home'
  return ''
}

/* Normalize the carrier payload into the fields the store uses.
   Sources: /get/tracking/info activity (tracking history) and
   /get/orders/status record (status, desk_* fields, driver_phone and
   activity rows with driver/station). Missing fields stay empty. */
function extractShipmentDetails(info, rows = [], latestRow = null, statusRecord = null, orderRecord = null) {
  const last = latestRow || rows[rows.length - 1] || {}
  const statusActivity = entries(statusRecord?.activity).filter(isRecord)
  const lastStatus = statusActivity[statusActivity.length - 1] || {}
  const reasons = entries(orderRecord?.status_reason).filter(isRecord)
  const lastReason = reasons[reasons.length - 1] || {}
  const nested = [info?.order, info?.delivery, info?.colis, info?.shipment, info?.data, info?.details].filter(isRecord)
  const nonOrderSources = [lastReason, statusRecord, lastStatus, last, info, ...nested].filter(isRecord)
  const sources = [orderRecord, ...nonOrderSources].filter(isRecord)
  const officeObj = firstObject(sources, ['office', 'desk', 'stopdesk', 'stop_desk', 'point_retrait', 'pickup_point'])
  const driverObj = firstObject(sources, ['driver', 'livreur', 'chauffeur', 'courier'])
  /* Do not read the customer address/phone from the order record as office/driver data. */
  const officeSources = officeObj ? [officeObj, ...nonOrderSources] : nonOrderSources
  const driverSources = driverObj ? [driverObj, ...sources] : sources

  const rawType = firstValue([orderRecord, lastReason, statusRecord, lastStatus, last, info, ...nested].filter(isRecord), ['stop_desk', 'stopdesk', 'is_stop_desk', 'delivery_type', 'deliveryType', 'type_livraison'])
  let deliveryType = normalizeDeliveryTypeValue(rawType)
  let officeName = firstValue(officeSources, ['office_name', 'officeName', 'desk_name', 'nom_desk', 'nom_office', 'stopdesk_name', 'hub_name', 'nom', 'name'])
  const deskCommune = firstValue(officeSources, ['desk_commune'])
  const officeAddress = firstValue(officeSources, ['desk_address', 'office_address', 'officeAddress', 'desk_address', 'adresse_desk', 'adresse_office', 'adresse', 'address', 'location', 'localisation']) || deskCommune
  const officeCode = firstValue(officeSources, ['office_code', 'officeCode', 'desk_code', 'code_desk', 'code_office', 'code_postal', 'code'])
  if (!deliveryType) {
    if (firstValue(officeSources, ['desk_address', 'desk_map_link']) || officeName || officeObj) deliveryType = 'office'
    else if (rawType === '' && officeCode) deliveryType = 'office'
  }
  /* For stop-desk orders the latest carrier remark station is the pickup office. */
  if (!officeName && deliveryType === 'office') officeName = firstValue([lastReason, lastStatus], ['station'])
  const officeLatitude = toCoordinate(firstValue(officeSources, ['office_latitude', 'officeLatitude', 'latitude', 'lat', 'desk_lat', 'desk_latitude']))
  const officeLongitude = toCoordinate(firstValue(officeSources, ['office_longitude', 'officeLongitude', 'longitude', 'lng', 'lon', 'desk_lng', 'desk_longitude']))
  const officeMapsUrl = mapsUrlFrom(officeLatitude, officeLongitude, firstValue(officeSources, ['desk_map_link', 'office_maps_url', 'maps_url', 'map_url', 'maps_link', 'map', 'google_maps_url', 'location_url', 'url_map']))
  const driverName = firstValue(driverSources, ['driver_name', 'driverName', 'nom_livreur', 'livreur_name', 'livreur', 'driver', 'chauffeur_name', 'chauffeur', 'nom', 'name'])
  const driverPhone = firstValue(driverSources, ['driver_phone', 'driverPhone', 'telephone_livreur', 'phone_livreur', 'livreur_phone', 'livreur_tel', 'driver_tel'])
  const carrierStatus = firstValue([orderRecord, statusRecord, lastStatus, last, info, ...nested], ['status', 'state', 'statut', 'last_status', 'carrier_status'])
  const lastUpdate = rawDate(lastReason) || rawDate(lastStatus) || isoFromCarrierDate(orderRecord?.last_updated_at) || rawDate(last) || firstValue([info, ...nested], ['last_update', 'updated_at', 'updatedAt', 'date_derniere_mise_a_jour'])
  return {
    deliveryType: deliveryType || '',
    officeCode: officeCode || '',
    officeName: officeName || '',
    officeAddress: officeAddress || '',
    officeLatitude,
    officeLongitude,
    officeMapsUrl: officeMapsUrl || '',
    driverName: driverName || '',
    driverPhone: driverPhone || '',
    carrierStatus: carrierStatus || '',
    lastUpdate: lastUpdate || '',
    deliveryFee: toNumber(orderRecord?.tarif_prestation),
    returnFee: toNumber(orderRecord?.tarif_retour),
    deliveredAt: isoFromCarrierDate(orderRecord?.livred_at) || '',
  }
}

function toNumber(value) {
  if (!hasValue(value)) return null
  const n = Number(String(value).trim())
  return Number.isFinite(n) ? n : null
}

function isoFromCarrierDate(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  const ts = Date.parse(text.includes('T') ? text : text.replace(' ', 'T'))
  return Number.isFinite(ts) ? new Date(ts).toISOString() : text
}

export function extractShipmentDetailsFromPayload(payload) {
  if (!isRecord(payload)) return extractShipmentDetails({}, [])
  const inner = isRecord(payload.data) ? payload.data : payload
  const nested = [inner.order, inner.delivery, inner.colis, inner.shipment].filter(isRecord)
  const detail = extractShipmentDetails(inner, [], null)
  if (detail.driverName || detail.driverPhone || detail.officeName || detail.officeAddress) return detail
  for (const node of nested) {
    const part = extractShipmentDetails(node, [], null)
    for (const key of Object.keys(detail)) {
      if (!detail[key] && part[key]) detail[key] = part[key]
    }
  }
  return detail
}

/* /get/orders/status?trackings=X&status=all returns the live status plus
   desk_* fields, driver_phone and activity rows with station/driver.
   Failure is ignored so tracking history still works. */
async function fetchOrderStatus(tracking) {
  try {
    const body = await request('GET', '/get/orders/status', { trackings: tracking, status: 'all' })
    const data = isRecord(body) && isRecord(body.data) ? body.data : isRecord(body) ? body : {}
    if (isRecord(data[tracking])) return data[tracking]
    const key = Object.keys(data).find((k) => String(k).trim() === tracking)
    return key && isRecord(data[key]) ? data[key] : null
  } catch (e) {
    return null
  }
}

/* /get/orders?tracking=X returns the order record, including stop_desk (0/1),
   driver_name, driver_phone, status_reason remarks and tarif_prestation /
   tarif_retour. Failure is ignored. */
async function fetchOrderRecord(tracking) {
  try {
    const body = await request('GET', '/get/orders', { tracking })
    const list = Array.isArray(body) ? body : Array.isArray(body?.data) ? body.data : isRecord(body?.data) ? [body.data] : []
    const found = list.find((r) => isRecord(r) && String(r.tracking || '').trim() === tracking)
    return found || (isRecord(list[0]) && (!list[0].tracking || String(list[0].tracking).trim() === tracking) ? list[0] : null)
  } catch (e) {
    return null
  }
}

async function fetchTrackingSnapshot(tracking) {
  const [body, statusRecord, orderRecord] = await Promise.all([
    request('GET', '/get/tracking/info', { tracking }),
    fetchOrderStatus(tracking),
    fetchOrderRecord(tracking),
  ])
  const info = pickTrackingInfo(body, tracking)
  const rows = entries(info.activity)
    .filter(isRecord)
    .filter((a) => !hasValue(a.tracking) || String(a.tracking).trim() === tracking)
    .map((row, index) => ({ row, index, ts: eventTimestamp(row, index) }))
    .sort((a, b) => (a.ts === b.ts ? a.index - b.index : a.ts - b.ts))
  /* Prefer the live order status from /get/orders, then /get/orders/status. */
  let latestKey = null
  for (const rec of [orderRecord, statusRecord]) {
    const key = rec && hasValue(rec.status) ? String(rec.status).trim() : ''
    if (key && key.toLowerCase() !== NOTIFICATION_STATUS && key.toLowerCase() !== 'all') {
      latestKey = key
      break
    }
  }
  if (!latestKey) {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const key = String(rows[i].row.status || '').trim()
      if (key && key.toLowerCase() !== NOTIFICATION_STATUS) {
        latestKey = key
        break
      }
    }
  }
  if (!latestKey && isRecord(info)) {
    const key = String(info.status || info.state || '').trim()
    if (key && key.toLowerCase() !== NOTIFICATION_STATUS) latestKey = key
  }
  const details = extractShipmentDetails(info, rows, rows[rows.length - 1]?.row || null, statusRecord, orderRecord)
  return { info, rows, latestKey, details, orderRecord }
}

function normalizeDesk(d, fallback = {}) {
  if (!isRecord(d)) return null
  const loc = isRecord(d.location) ? d.location : null
  const wilaya = isRecord(d.wilaya) ? d.wilaya : null
  const name = String(d.name ?? d.hub_name ?? d.nom ?? '').trim()
  if (!name && !d.map && !d.adresse) return null
  return {
    name,
    code: String(d.code ?? d.desk_code ?? d.code_desk ?? d.code_postal ?? d.map ?? d.id ?? '').trim(),
    code_wilaya: String(d.code_wilaya ?? wilaya?.code_wilaya ?? fallback.wilaya_id ?? '').trim(),
    wilaya: String(d.wilaya && typeof d.wilaya === 'string' ? d.wilaya : (loc?.wilaya || '')).trim(),
    commune: String(d.commune ?? loc?.commune ?? '').trim(),
    adresse: String(d.adresse ?? loc?.adresse ?? d.address ?? '').trim(),
    map: String(d.map ?? loc?.map ?? '').trim(),
    phone: String(d.phone ?? loc?.phone ?? '').trim(),
  }
}

async function getDesksCached() {
  if (desksCache.list.length && Date.now() - desksCache.at < DESKS_CACHE_TTL_MS) return desksCache.list
  const data = await request('GET', '/get/desks')
  const list = []
  if (isRecord(data) && Array.isArray(data.other_desks)) {
    for (const d of data.other_desks) { const desk = normalizeDesk(d); if (desk) list.push(desk) }
  } else if (Array.isArray(data)) {
    for (const d of data) { const desk = normalizeDesk(d); if (desk) list.push(desk) }
  }
  if (isRecord(data) && isRecord(data.my_desk)) {
    const mine = data.my_desk
    const loc = isRecord(mine.location) ? mine.location : mine
    const desk = normalizeDesk({ ...mine, ...loc, name: mine.hub_name || mine.name || loc.commune }, { wilaya_id: loc?.wilaya?.code_wilaya })
    if (desk) list.push(desk)
  }
  desksCache.list = list
  desksCache.at = Date.now()
  return list
}

const ecotrackAdapter = {
  name: 'ecotrack',
  isManual: false,
  get configured() {
    return isEcotrackConfigured()
  },

  async createShipment(order, shipment, options = {}) {
    if (!isEcotrackConfigured()) throw carrierError('إعدادات Delivery Express غير مكتملة.', 'CARRIER_NOT_CONFIGURED')
    if (!Number.isInteger(Number(order.wilaya_id)) || Number(order.wilaya_id) < 1 || Number(order.wilaya_id) > 58) {
      throw carrierError('رمز الولاية غير صحيح للإرسال إلى شركة التوصيل.', 'VALIDATION')
    }
    const commune = await resolveCommune(order)
    const query = buildCreateQuery(order, shipment, commune, options.productLabel)
    if (!query.telephone) throw carrierError('رقم الهاتف غير صحيح.', 'VALIDATION')
    if (!query.adresse) throw carrierError('العنوان مطلوب للإرسال إلى شركة التوصيل.', 'VALIDATION')

    const body = await request('POST', '/create/order', query)
    const tracking = extractTracking(body)
    if (!tracking) throw carrierError('لم ترجع شركة التوصيل رقم تتبع للطلب.', 'CARRIER_REJECTED')

    let office = null
    const isStopDesk = order.delivery_method === 'stopdesk'
    if (isStopDesk) {
      try { office = await this.resolveOffice(order) } catch (e) { /* resolve later on sync */ }
    }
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
      deliveryType: isStopDesk ? 'office' : 'home',
      officeCode: isStopDesk ? String(order.desk_id || order.desk || '').trim() || null : null,
      officeName: office?.officeName || order.desk || null,
      officeAddress: office?.officeAddress || (isStopDesk ? order.address : null) || null,
      officeMapsUrl: office?.officeMapsUrl || null,
      message: `تم إنشاء الشحنة لدى Delivery Express — رقم التتبع: ${tracking}`,
    }
  },

  /* Resolve a selected office / stop desk to a name, address and map link.
     The desk list is cached for 10 minutes. */
  async resolveOffice(order) {
    const code = String(order?.desk_id || order?.office_code || order?.desk || '').trim()
    const name = String(order?.desk || '').trim()
    const wilayaId = String(order?.wilaya_id || '').trim()
    const commune = normalizeText(order?.commune || '')
    let list = []
    try { list = await getDesksCached() } catch (e) { list = [] }
    let match = null
    if (code) {
      match = list.find((d) => d.code && (d.code === code || normalizeText(d.map) === normalizeText(code)))
    }
    if (!match && name) match = list.find((d) => normalizeText(d.name) === normalizeText(name) || normalizeText(d.map) === normalizeText(name))
    if (!match && name) match = list.find((d) => normalizeText(d.name).includes(normalizeText(name)) || normalizeText(name).includes(normalizeText(d.name)))
    if (!match && commune) {
      match = list.find((d) => (!wilayaId || String(d.code_wilaya) === wilayaId) && normalizeText(d.commune) === commune)
        || list.find((d) => (!wilayaId || String(d.code_wilaya) === wilayaId) && normalizeText(d.adresse).includes(commune))
    }
    if (!match) {
      return { officeCode: code || null, officeName: name || null, officeAddress: String(order?.address || '').trim() || null, officeMapsUrl: null }
    }
    return {
      officeCode: code || match.code || null,
      officeName: match.name || name || null,
      officeAddress: match.adresse || match.commune || String(order?.address || '').trim() || null,
      officeMapsUrl: mapsUrlFrom(null, null, match.map) || null,
    }
  },

  /* Normalized shipment details from the carrier tracking API.
     Missing fields come back as empty strings / null. */
  async getShipmentDetails(trackingNumber) {
    const tracking = String(trackingNumber || '').trim()
    if (!tracking) throw carrierError('لا يوجد رقم تتبع لهذا الطلب.', 'VALIDATION')
    const snapshot = await fetchTrackingSnapshot(tracking)
    const details = snapshot.details
    const carrierStatus = snapshot.latestKey || details.carrierStatus || 'prete_a_expedier'
    const mapped = snapshot.latestKey ? (mapCarrierStatus(snapshot.latestKey) || 'shipped') : 'ready_to_ship'
    return {
      ok: true,
      deliveryType: details.deliveryType || '',
      officeCode: details.officeCode || '',
      officeName: details.officeName || '',
      officeAddress: details.officeAddress || '',
      officeLatitude: details.officeLatitude,
      officeLongitude: details.officeLongitude,
      officeMapsUrl: details.officeMapsUrl || '',
      driverName: details.driverName || '',
      driverPhone: details.driverPhone || '',
      deliveryFee: details.deliveryFee,
      returnFee: details.returnFee,
      deliveredAt: details.deliveredAt || '',
      carrierStatus,
      status: mapped,
      lastUpdate: details.lastUpdate || '',
      deliveryFee: details.deliveryFee,
      returnFee: details.returnFee,
      deliveredAt: details.deliveredAt || '',
    }
  },

  async getStatus(order) {
    const tracking = String(order.tracking_number || order.carrier_id || order.carrier_reference || '').trim()
    if (!tracking) throw carrierError('لا يوجد رقم تتبع لهذا الطلب.', 'VALIDATION')
    const snapshot = await fetchTrackingSnapshot(tracking)
    if (!snapshot.latestKey) {
      return {
        ...snapshot.details,
        ok: true,
        carrierStatus: 'prete_a_expedier',
        status: 'ready_to_ship',
        trackingUrl: null,
        labelUrl: null,
      }
    }
    const mapped = mapCarrierStatus(snapshot.latestKey) || 'shipped'
    return {
      ...snapshot.details,
      ok: true,
      carrierStatus: snapshot.latestKey,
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
