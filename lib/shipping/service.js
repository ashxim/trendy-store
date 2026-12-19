import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { getShippingAdapter } from '@/lib/shipping/index'
import { mapCarrierStatus } from '@/lib/shipping/statusMap'
import { validateShipmentOrder } from '@/lib/shipping/validate'
import { statusChangeFields } from '@/lib/orderLifecycle'
import { normalizeStatus, IN_TRANSIT_STATUSES } from '@/lib/orderStatuses'
import { notifyOrderEvent } from '@/services/telegram'
import { handleCarrierNotificationTrigger } from '@/lib/notifications/service'
import { extractShipmentDetailsFromPayload } from '@/lib/shipping/carriers/ecotrack'

const LOCK_STALE_MS = 5 * 60 * 1000
const API_TIMEOUT_MS = 20000

const NEW_ORDER_COLUMNS = [
  'delivery_type', 'office_code', 'office_name', 'office_address', 'office_maps_url',
  'driver_name', 'driver_phone', 'whatsapp_opt_in',
]

/* Update an order; if the notification migration is not applied yet, retry
   without the new columns so shipping keeps working. */
async function updateOrderFields(orderId, fields) {
  let res = await supabaseAdmin.from('orders').update(fields).eq('id', orderId).select('*').maybeSingle()
  if (res.error && /column .* does not exist|schema cache|PGRST204/i.test(res.error.message || '')) {
    const legacy = { ...fields }
    for (const key of NEW_ORDER_COLUMNS) delete legacy[key]
    res = await supabaseAdmin.from('orders').update(legacy).eq('id', orderId).select('*').maybeSingle()
  }
  return res
}

function setIfPresent(extra, key, value, max = 500) {
  if (value == null) return
  const text = String(value).trim().slice(0, max)
  if (text) extra[key] = text
}

function addDeliveryFields(extra, data, order) {
  const type = String(data?.deliveryType || '').trim().toLowerCase()
  if (['home', 'office'].includes(type)) extra.delivery_type = type
  else if (!order?.delivery_type) extra.delivery_type = order?.delivery_method === 'stopdesk' ? 'office' : 'home'
  setIfPresent(extra, 'office_code', data?.officeCode, 100)
  setIfPresent(extra, 'office_name', data?.officeName, 200)
  setIfPresent(extra, 'office_address', data?.officeAddress, 300)
  let maps = data?.officeMapsUrl
  if (!maps && data?.officeLatitude != null && data?.officeLongitude != null) {
    const lat = Number(data.officeLatitude)
    const lng = Number(data.officeLongitude)
    if (Number.isFinite(lat) && Number.isFinite(lng)) maps = `https://www.google.com/maps?q=${lat},${lng}`
  }
  setIfPresent(extra, 'office_maps_url', maps, 500)
  setIfPresent(extra, 'driver_name', data?.driverName, 150)
  setIfPresent(extra, 'driver_phone', data?.driverPhone, 40)
}

function withTimeout(promise, ms, label = 'Carrier API') {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timeout after ${Math.round(ms / 1000)}s`)
      err.code = 'TIMEOUT'
      reject(err)
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export async function logShipping({ orderId = null, carrier = null, action, ok = false, message = '', details = null }) {
  const line = `[Shipping] ${action} order=${orderId || '-'} ok=${ok} ${message || ''}`.trim()
  if (ok) console.log(line)
  else console.error(line)
  if (!isSupabaseConfigured()) return
  try {
    await supabaseAdmin.from('shipping_logs').insert([{
      order_id: orderId,
      carrier,
      action,
      ok,
      message: String(message || '').slice(0, 1000),
      details: details || null,
    }])
  } catch (e) {
    console.warn('[Shipping] log insert skipped:', e.message)
  }
}

async function getOrder(orderId) {
  const { data, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

/* Send one confirmed order to the carrier.
   Idempotent: a lock column prevents double clicks / double bulk runs, and an
   order that already has a tracking number or carrier reference is refused. */
export async function shipOrder(orderId, { by = 'admin', productLabel = null } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  const adapter = getShippingAdapter()
  const carrier = adapter.name
  let order
  try {
    order = await getOrder(orderId)
  } catch (e) {
    return { ok: false, code: 'DB_ERROR', error: e.message }
  }
  if (!order) return { ok: false, code: 'NOT_FOUND', error: 'الطلب غير موجود.' }
  if (order.tracking_number || order.carrier_reference) {
    return { ok: false, code: 'ALREADY_SENT', error: 'تم إرسال هذا الطلب مسبقًا إلى شركة التوصيل.' }
  }
  const status = normalizeStatus(order.status)
  if (status !== 'confirmed') {
    return { ok: false, code: 'NOT_CONFIRMED', error: 'يجب تأكيد الطلب أولًا قبل إرساله إلى شركة التوصيل.' }
  }

  const check = validateShipmentOrder(order)
  if (!check.valid) {
    const error = check.errors.map((e) => e.message).join(' · ')
    await supabaseAdmin.from('orders').update({ shipment_error: error }).eq('id', orderId)
    await logShipping({ orderId, carrier, action: 'create', ok: false, message: `VALIDATION: ${error}`, details: { errors: check.errors } })
    return { ok: false, code: 'VALIDATION', error, errors: check.errors }
  }

  /* Atomic lock: only one request can move this order forward. */
  const now = new Date()
  const staleIso = new Date(now.getTime() - LOCK_STALE_MS).toISOString()
  const { data: locked, error: lockError } = await supabaseAdmin
    .from('orders')
    .update({
      shipment_lock: now.toISOString(),
      shipment_attempts: (Number(order.shipment_attempts) || 0) + 1,
      last_shipment_attempt_at: now.toISOString(),
    })
    .eq('id', orderId)
    .is('tracking_number', null)
    .or(`shipment_lock.is.null,shipment_lock.lt.${staleIso}`)
    .select('*')
    .maybeSingle()
  if (lockError) return { ok: false, code: 'DB_ERROR', error: lockError.message }
  if (!locked) {
    const fresh = await getOrder(orderId).catch(() => null)
    if (fresh && (fresh.tracking_number || fresh.carrier_reference)) {
      return { ok: false, code: 'ALREADY_SENT', error: 'تم إرسال هذا الطلب مسبقًا إلى شركة التوصيل.' }
    }
    return { ok: false, code: 'LOCKED', error: 'الطلب قيد الإرسال حاليًا. انتظر قليلًا ثم أعد المحاولة.' }
  }
  order = locked

  async function fail(code, message) {
    try {
      await supabaseAdmin.from('orders').update({ shipment_lock: null, shipment_error: String(message || '').slice(0, 1000) }).eq('id', orderId)
    } catch (e) { console.warn('[Shipping] unlock failed:', e.message) }
    await logShipping({ orderId, carrier, action: 'create', ok: false, message })
    try { await notifyOrderEvent('carrier_error', order, { error: message }) } catch (e) { /* fail-safe */ }
    return { ok: false, code, error: message }
  }

  let result
  try {
    result = await withTimeout(adapter.createShipment(order, check.shipment, { productLabel }), API_TIMEOUT_MS, 'Carrier createShipment')
  } catch (e) {
    return fail(e.code || 'CARRIER_ERROR', e.message || 'فشل الاتصال بشركة التوصيل.')
  }
  if (!result || result.ok === false) {
    return fail(result?.code || 'CARRIER_REJECTED', result?.message || result?.error || 'رفضت شركة التوصيل الطلب.')
  }

  const nextStatus = result.status && ['ready_to_ship', 'shipped'].includes(normalizeStatus(result.status))
    ? normalizeStatus(result.status)
    : 'ready_to_ship'
  const nowIso = new Date().toISOString()
  const extra = {
    tracking_number: result.trackingNumber || result.tracking_number || null,
    carrier_reference: result.carrierReference || result.reference || null,
    carrier_id: result.carrierId || result.carrier_id || null,
    carrier_status: result.carrierStatus || result.carrier_status || nextStatus,
    carrier_tracking_url: result.trackingUrl || null,
    carrier_label_url: result.labelUrl || null,
    shipped_at: order.shipped_at || nowIso,
    shipment_lock: null,
    shipment_error: null,
  }
  if (order.delivery_method === 'stopdesk') {
    extra.delivery_type = 'office'
    setIfPresent(extra, 'office_code', result.officeCode || order.desk_id || order.desk, 100)
    setIfPresent(extra, 'office_name', result.officeName || order.desk, 200)
    setIfPresent(extra, 'office_address', result.officeAddress || order.address, 300)
    setIfPresent(extra, 'office_maps_url', result.officeMapsUrl, 500)
  } else {
    extra.delivery_type = 'home'
  }
  ['driverName', 'driverPhone', 'officeCode', 'officeName', 'officeAddress', 'officeMapsUrl'].forEach((key) => {
    if (result[key]) addDeliveryFields(extra, { [key]: result[key] }, order)
  })
  const fields = statusChangeFields(order, nextStatus, {
    by,
    note: result.manual ? 'جاهز للإرسال (وضع يدوي)' : 'أُرسل إلى شركة التوصيل',
    extra,
  })
  const { data: updated, error: updateError } = await updateOrderFields(orderId, fields)
  if (updateError) return fail('DB_ERROR', updateError.message)

  await logShipping({
    orderId, carrier, action: 'create', ok: true,
    message: result.manual ? 'manual ready_to_ship' : `created tracking=${extra.tracking_number || '-'}`,
    details: { manual: Boolean(result.manual), trackingNumber: extra.tracking_number, carrierReference: extra.carrier_reference },
  })
  if (!result.manual) {
    await notifyOrderEvent('shipped', updated || { ...order, ...fields }, { trackingNumber: extra.tracking_number }).catch(() => {})
  }
  return {
    ok: true,
    order: updated || { ...order, ...fields },
    trackingNumber: extra.tracking_number,
    manual: Boolean(result.manual),
    message: result.message || 'تم إرسال الطلب إلى شركة التوصيل.',
  }
}

/* Send many orders in bulk. Safe retry: already sent orders return ALREADY_SENT
   and are never created twice. */
export async function bulkShipOrders(ids, { by = 'admin', productLabels = {} } = {}) {
  const list = Array.from(new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean)))
  const results = []
  for (let i = 0; i < list.length; i += 4) {
    const chunk = list.slice(i, i + 4)
    const settled = await Promise.all(chunk.map(async (id) => {
      try {
        const res = await shipOrder(id, { by, productLabel: productLabels?.[id] || null })
        return { id, ok: Boolean(res.ok), error: res.ok ? null : res.error, code: res.ok ? null : res.code, trackingNumber: res.trackingNumber || null, manual: Boolean(res.manual) }
      } catch (e) {
        return { id, ok: false, code: 'ERROR', error: e.message || 'خطأ غير متوقع' }
      }
    }))
    results.push(...settled)
  }
  const success = results.filter((r) => r.ok).length
  return { results, summary: { total: results.length, success, failed: results.length - success } }
}

/* Apply a carrier status update (from sync or webhook) to one order. */
export async function applyCarrierUpdate(order, data, { by = 'carrier', action = 'sync', note = '' } = {}) {
  const from = normalizeStatus(order.status)
  const mapped = data.status ? normalizeStatus(data.status) : mapCarrierStatus(data.carrierStatus, from)
  if (!mapped) return { ok: false, error: 'تعذر مطابقة حالة شركة التوصيل.' }

  const nowIso = new Date().toISOString()
  const extra = {}
  if (data.carrierStatus != null) extra.carrier_status = String(data.carrierStatus).slice(0, 120)
  if (data.trackingUrl) extra.carrier_tracking_url = data.trackingUrl
  if (data.labelUrl) extra.carrier_label_url = data.labelUrl
  if (data.reference && !order.carrier_reference) extra.carrier_reference = String(data.reference).slice(0, 200)
  if (data.deliveryFee != null && Number.isFinite(Number(data.deliveryFee))) extra.carrier_delivery_fee = Math.max(0, Math.round(Number(data.deliveryFee)))
  if (data.returnFee != null && Number.isFinite(Number(data.returnFee))) extra.carrier_return_fee = Math.max(0, Math.round(Number(data.returnFee)))
  if (['shipped', 'delivered'].includes(mapped) && !order.shipped_at) extra.shipped_at = data.shippedAt || nowIso
  if (mapped === 'delivered' && data.deliveredAt && !order.delivered_at) extra.delivered_at = data.deliveredAt

  /* Save office / driver details and delivery type from the carrier API. */
  addDeliveryFields(extra, data, order)

  const changedStatus = mapped !== from
  const changedFee = (extra.carrier_delivery_fee != null && extra.carrier_delivery_fee !== order.carrier_delivery_fee)
    || (extra.carrier_return_fee != null && extra.carrier_return_fee !== order.carrier_return_fee)
  const detailsChanged = ['delivery_type', 'office_code', 'office_name', 'office_address', 'office_maps_url', 'driver_name', 'driver_phone']
    .some((key) => extra[key] != null && String(extra[key]) !== String(order[key] ?? ''))
  const carrierChanged = extra.carrier_status != null && extra.carrier_status !== order.carrier_status
  if (!changedStatus && !changedFee && !detailsChanged && !carrierChanged) return { ok: true, changed: false, order }

  let fields
  if (changedStatus) {
    fields = statusChangeFields(order, mapped, { by, note: note || `تحديث من شركة التوصيل (${extra.carrier_status || mapped})`, extra })
  } else {
    fields = { ...extra }
    if (!fields.delivered_at && extra.delivered_at) fields.delivered_at = extra.delivered_at
  }
  if (changedStatus && extra.delivered_at == null && mapped === 'delivered' && !order.delivered_at) {
    fields.delivered_at = nowIso
  }
  const { data: updated, error } = await updateOrderFields(order.id, fields)
  if (error) {
    await logShipping({ orderId: order.id, carrier: order.carrier_id || null, action, ok: false, message: error.message })
    return { ok: false, error: error.message }
  }
  const merged = updated || { ...order, ...fields }
  await logShipping({
    orderId: order.id, action, ok: true,
    message: `${from} -> ${mapped} (carrier: ${data.carrierStatus || '-'})`,
    details: { carrierStatus: data.carrierStatus || null, deliveryType: extra.delivery_type || null },
  })
  if (changedStatus && ['delivered', 'returned', 'cancelled', 'failed'].includes(mapped)) {
    const type = mapped === 'cancelled' ? 'cancelled' : mapped
    await notifyOrderEvent(type, merged, { trackingNumber: merged.tracking_number }).catch(() => {})
  }
  /* WhatsApp customer update: on status change or when missing delivery
     details arrive from the carrier. Idempotent per order + template. */
  if (changedStatus || detailsChanged) {
    try {
      await handleCarrierNotificationTrigger(merged, { changedStatus: changedStatus ? mapped : normalizeStatus(merged.status) })
    } catch (e) { /* WhatsApp is fail-safe */ }
  }
  return { ok: true, changed: true, status: mapped, order: merged }
}

async function refreshOne(order, adapter, { by = 'admin', action = 'sync' } = {}) {
  if (!order.tracking_number && !order.carrier_id && !order.carrier_reference) {
    return { ok: false, code: 'NO_TRACKING', error: 'لا يوجد رقم تتبع أو مرجع لدى شركة التوصيل.' }
  }
  try {
    const data = await withTimeout(adapter.getStatus(order), API_TIMEOUT_MS, 'Carrier getStatus')
    if (!data || data.ok === false) {
      const message = data?.message || data?.error || 'فشل استعلام حالة الطلب من شركة التوصيل.'
      await logShipping({ orderId: order.id, carrier: adapter.name, action, ok: false, message })
      return { ok: false, error: message }
    }
    if (data.manual) return { ok: true, changed: false, order, manual: true }
    return await applyCarrierUpdate(order, data, { by, action, note: 'تحديث الحالة من شركة التوصيل' })
  } catch (e) {
    await logShipping({ orderId: order.id, carrier: adapter.name, action, ok: false, message: e.message })
    return { ok: false, error: e.message }
  }
}

export async function refreshOrderStatus(orderId, { by = 'admin' } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  const adapter = getShippingAdapter()
  if (!adapter.configured) return { ok: false, code: 'CARRIER_NOT_CONFIGURED', error: 'لم يتم ربط API شركة التوصيل بعد.' }
  let order
  try { order = await getOrder(orderId) } catch (e) { return { ok: false, error: e.message } }
  if (!order) return { ok: false, code: 'NOT_FOUND', error: 'الطلب غير موجود.' }
  return refreshOne(order, adapter, { by })
}

/* Refresh all in-transit orders (ready_to_ship / shipped with tracking). */
export async function syncInTransitOrders({ max = 100 } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  const adapter = getShippingAdapter()
  if (!adapter.configured) {
    return { ok: false, code: 'CARRIER_NOT_CONFIGURED', error: 'لم يتم ربط API شركة التوصيل بعد.', checked: 0, results: [] }
  }
  if (adapter.isManual) {
    return { ok: true, manual: true, message: 'الوضع اليدوي: لا يوجد مزامنة تلقائية. اربط API شركة التوصيل لتشغيلها.', checked: 0, results: [] }
  }
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .in('status', IN_TRANSIT_STATUSES)
    .not('tracking_number', 'is', null)
    .order('shipped_at', { ascending: true })
    .limit(max)
  if (error) return { ok: false, error: error.message }
  const orders = data || []
  const results = []
  for (const order of orders) {
    const res = await refreshOne(order, adapter, { by: 'cron', action: 'sync' })
    results.push({ id: order.id, orderNumber: order.order_number, ok: res.ok, changed: Boolean(res.changed), error: res.error || null })
  }
  return { ok: true, checked: orders.length, changed: results.filter((r) => r.changed).length, failed: results.filter((r) => !r.ok).length, results }
}

export async function getOrderLabel(orderId) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  const adapter = getShippingAdapter()
  if (!adapter.configured) return { ok: false, code: 'CARRIER_NOT_CONFIGURED', error: 'لم يتم ربط API شركة التوصيل بعد.' }
  let order
  try { order = await getOrder(orderId) } catch (e) { return { ok: false, error: e.message } }
  if (!order) return { ok: false, code: 'NOT_FOUND', error: 'الطلب غير موجود.' }
  try {
    const res = await withTimeout(adapter.getLabel(order), API_TIMEOUT_MS, 'Carrier getLabel')
    if (!res || res.ok === false) {
      const message = res?.message || res?.error || 'طباعة الملصق غير مدعومة من شركة التوصيل.'
      return { ok: false, error: message }
    }
    if (res.url) {
      try { await supabaseAdmin.from('orders').update({ carrier_label_url: res.url }).eq('id', orderId) } catch (e) { /* best-effort */ }
      return { ok: true, url: res.url }
    }
    if (res.pdfBase64) {
      return { ok: true, pdfBase64: res.pdfBase64, contentType: res.contentType || 'application/pdf', filename: res.filename || `label-${order.order_number || orderId}.pdf` }
    }
    return { ok: false, error: 'لم ترجع شركة التوصيل رابط ملصق.' }
  } catch (e) {
    await logShipping({ orderId, carrier: adapter.name, action: 'label', ok: false, message: e.message })
    return { ok: false, error: e.message }
  }
}

/* Incoming carrier webhook. Payload field names vary by carrier: look for
   reference / tracking / status in common shapes. */
export async function handleCarrierWebhook(payload) {
  if (!isSupabaseConfigured()) return { ok: false, status: 503, error: 'Not configured' }
  const body = payload && typeof payload === 'object' ? payload : {}
  const inner = body.data && typeof body.data === 'object' ? body.data : body
  const tracking = inner.tracking_number || inner.trackingNumber || inner.tracking || inner.awb || body.tracking || null
  const reference = inner.reference || inner.reference_order || inner.carrier_reference || inner.order_ref || body.reference || null
  const rawStatus = inner.status || inner.state || inner.statut || body.status || body.event || null
  if (!rawStatus) return { ok: false, status: 400, error: 'Missing status' }
  const carrierStatus = typeof rawStatus === 'object' ? (rawStatus.code || rawStatus.label || rawStatus.name) : String(rawStatus)

  let order = null
  if (reference) {
    const { data } = await supabaseAdmin.from('orders').select('*').eq('carrier_reference', String(reference)).limit(1).maybeSingle()
    order = data || null
  }
  if (!order && reference) {
    const { data } = await supabaseAdmin.from('orders').select('*').eq('order_number', String(reference)).limit(1).maybeSingle()
    order = data || null
  }
  if (!order && tracking) {
    const { data } = await supabaseAdmin.from('orders').select('*').eq('tracking_number', String(tracking)).limit(1).maybeSingle()
    order = data || null
  }
  if (!order) return { ok: false, status: 404, error: 'Order not found' }

  const status = mapCarrierStatus(carrierStatus, null)
  if (!status) {
    await logShipping({ orderId: order.id, action: 'webhook', ok: false, message: `Unmapped carrier status: ${carrierStatus}`, details: body })
    return { ok: false, status: 422, error: `Unmapped carrier status: ${carrierStatus}` }
  }
  const fee = inner.delivery_fee ?? inner.deliveryFee ?? inner.fee ?? inner.frais ?? inner.montant_livraison
  const returnFee = inner.return_fee ?? inner.returnFee ?? inner.frais_retour
  const details = extractShipmentDetailsFromPayload(body)
  /* When the webhook only has a status, fetch full tracking details (office,
     driver) from the carrier API. Failure is ignored. */
  if (order.tracking_number) {
    const adapter = getShippingAdapter()
    if (!adapter.isManual && typeof adapter.getShipmentDetails === 'function' && adapter.configured) {
      try {
        const live = await withTimeout(adapter.getShipmentDetails(order.tracking_number), API_TIMEOUT_MS, 'Carrier getShipmentDetails')
        if (live && live.ok !== false) {
          for (const key of Object.keys(details)) {
            if (!details[key] && live[key] != null && live[key] !== '') details[key] = live[key]
          }
        }
      } catch (e) { /* best-effort */ }
    }
  }
  const res = await applyCarrierUpdate(order, {
    status,
    carrierStatus,
    trackingUrl: inner.tracking_url || inner.trackingUrl || inner.url_suivi || null,
    labelUrl: inner.label_url || inner.labelUrl || null,
    deliveryFee: fee,
    returnFee,
    reference,
    deliveredAt: inner.delivered_at || inner.deliveredAt || null,
    deliveryType: details.deliveryType || '',
    officeCode: details.officeCode || '',
    officeName: details.officeName || '',
    officeAddress: details.officeAddress || '',
    officeLatitude: details.officeLatitude,
    officeLongitude: details.officeLongitude,
    officeMapsUrl: details.officeMapsUrl || '',
    driverName: details.driverName || '',
    driverPhone: details.driverPhone || '',
  }, { by: 'carrier_webhook', action: 'webhook', note: `Webhook: ${carrierStatus}` })
  return { ok: res.ok, status: res.ok ? 200 : 500, changed: Boolean(res.changed), error: res.error }
}
