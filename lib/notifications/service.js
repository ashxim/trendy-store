import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { getNotificationSettings } from '@/lib/notifications/settings'
import { normalizeAlgerianPhone, waMeUrl } from '@/lib/notifications/phone'
import {
  buildVariables,
  renderTemplate,
  missingFieldsForTemplate,
  normalizeDeliveryType,
  defaultTemplateForOrder,
} from '@/lib/notifications/templates'
import { getWhatsAppProvider, whatsappProvidersStatus } from '@/lib/notifications/whatsapp'
import { cloudApiStatus } from '@/lib/notifications/whatsapp/providers/cloudApi'
import { notifyOrderEvent } from '@/services/telegram'

const CHANNEL = 'whatsapp'

function isMissingTableError(error) {
  const msg = String(error?.message || error?.code || '')
  return /customer_notifications|42P01|PGRST205|schema cache|does not exist/i.test(msg)
}

function dbError(error) {
  if (isMissingTableError(error)) return 'جدول إشعارات العملاء غير موجود. طبّق ملف SQL الجديد أولًا.'
  return error?.message || 'خطأ في قاعدة البيانات.'
}

export async function getOrderRow(orderId) {
  const { data, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).maybeSingle()
  if (error) throw new Error(error.message)
  return data || null
}

export async function getOrderNotifications(orderId) {
  if (!isSupabaseConfigured()) return []
  try {
    const { data, error } = await supabaseAdmin
      .from('customer_notifications')
      .select('*')
      .eq('order_id', orderId)
      .eq('channel', CHANNEL)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) return []
    return data || []
  } catch (e) {
    return []
  }
}

async function insertNotification(row) {
  const now = new Date().toISOString()
  const { data, error } = await supabaseAdmin
    .from('customer_notifications')
    .insert([{ channel: CHANNEL, ...row, created_at: now, updated_at: now }])
    .select('*')
    .maybeSingle()
  return { data, error }
}

async function updateNotification(id, fields) {
  const { data, error } = await supabaseAdmin
    .from('customer_notifications')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .maybeSingle()
  return { data, error }
}

async function logSkipped(order, templateKey, reason, message = '') {
  if (!isSupabaseConfigured()) return null
  const { data } = await insertNotification({
    order_id: order.id,
    template_key: templateKey,
    status: 'skipped',
    error: String(reason || '').slice(0, 500),
    message_text: message || null,
  })
  return data || null
}

export function formatSettingsForClient(settings) {
  return {
    provider: settings.provider,
    providerSource: settings.providerSource,
    senderNumber: settings.senderNumber || '',
    templates: Object.values(settings.templates).map((t) => ({
      key: t.key,
      name: t.name,
      description: t.description,
      body: t.body,
      metaName: t.metaName,
      language: t.language,
      metaVariables: t.metaVariables,
    })),
    triggers: settings.triggers,
  }
}

function makePreview(order, templateKey, settings) {
  const template = settings.templates[templateKey]
  if (!template) return null
  const variables = buildVariables(order, settings)
  const message = renderTemplate(template.body, variables)
  const phone = normalizeAlgerianPhone(order.phone_number)
  return {
    templateKey,
    templateName: template.name,
    message,
    phone,
    waUrl: phone ? waMeUrl(phone, message) : '',
    missingFields: missingFieldsForTemplate(order, templateKey),
    provider: settings.provider,
    consent: order.whatsapp_opt_in === true,
  }
}

/* Everything the order notifications block needs in one response. */
export async function getOrderNotificationData(orderId) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  let order
  try { order = await getOrderRow(orderId) } catch (e) { return { ok: false, error: e.message } }
  if (!order) return { ok: false, error: 'الطلب غير موجود.' }
  const settings = await getNotificationSettings()
  const notifications = await getOrderNotifications(orderId)
  const previews = {}
  for (const key of Object.keys(settings.templates)) {
    previews[key] = makePreview(order, key, settings)
  }
  return {
    ok: true,
    order,
    settings: formatSettingsForClient(settings),
    notifications,
    previews,
    suggestedTemplate: defaultTemplateForOrder(order),
    deliveryType: normalizeDeliveryType(order),
    providerStatus: {
      ...whatsappProvidersStatus(),
      cloud: cloudApiStatus(),
    },
  }
}

export async function prepareNotificationPreview(orderId, templateKey) {
  const settings = await getNotificationSettings()
  const order = await getOrderRow(orderId)
  if (!order) return { ok: false, error: 'الطلب غير موجود.' }
  const template = settings.templates[templateKey]
  if (!template) return { ok: false, error: 'القالب غير موجود.' }
  return { ok: true, preview: makePreview(order, templateKey, settings), settings }
}

async function sendViaCloud(order, templateKey, message, settings, notificationRow) {
  const provider = getWhatsAppProvider('cloud_api')
  const res = await provider.send({ order, templateKey, phone: order.phone_number, settings, message })
  if (res.ok) {
    const { data } = await updateNotification(notificationRow.id, {
      status: 'sent',
      sent_at: new Date().toISOString(),
      error: null,
      provider: 'cloud_api',
      provider_message_id: res.providerMessageId || null,
    })
    return { ok: true, notification: data || notificationRow, provider: 'cloud_api', message: res.message || 'تم إرسال الرسالة.' }
  }
  const { data } = await updateNotification(notificationRow.id, {
    status: 'failed',
    error: String(res.error || 'فشل إرسال الرسالة.').slice(0, 500),
    provider: 'cloud_api',
  })
  try {
    await notifyOrderEvent('whatsapp_failed', order, { error: res.error || 'فشل إرسال رسالة واتساب للعميل.' })
  } catch (e) { /* fail-safe */ }
  return { ok: false, error: res.error || 'فشل إرسال الرسالة.', notification: data || notificationRow }
}

/* Core sender. Never throws to callers and never blocks order processing. */
export async function sendCustomerNotification(order, templateKey, { trigger = 'manual', resend = false, auto = false } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  try {
    const settings = await getNotificationSettings()
    const template = settings.templates[templateKey]
    if (!template) return { ok: false, error: 'القالب غير موجود.' }

    if (order.whatsapp_opt_in !== true) {
      const notification = await logSkipped(order, templateKey, 'العميل لم يوافق على استقبال تحديثات واتساب.')
      return { ok: false, code: 'NO_CONSENT', skipped: true, error: 'العميل لم يوافق على استقبال تحديثات واتساب.', notification }
    }
    const phone = normalizeAlgerianPhone(order.phone_number)
    if (!phone) {
      const notification = await logSkipped(order, templateKey, 'رقم هاتف العميل غير صحيح.')
      return { ok: false, code: 'BAD_PHONE', skipped: true, error: 'رقم هاتف العميل غير صحيح.', notification }
    }

    const preview = makePreview(order, templateKey, settings)
    const missing = preview.missingFields
    const dedupeKey = `${order.id}:${CHANNEL}:${templateKey}`

    let existing = null
    if (!resend) {
      let q = supabaseAdmin
        .from('customer_notifications')
        .select('*')
        .eq('order_id', order.id)
        .eq('channel', CHANNEL)
        .eq('template_key', templateKey)
        .order('created_at', { ascending: false })
        .limit(1)
      const { data } = await q.maybeSingle()
      existing = data || null
    }

    if (!resend && existing && ['sent', 'pending'].includes(existing.status) && !auto) {
      return {
        ok: true,
        duplicate: true,
        pending: existing.status === 'pending',
        manual: settings.provider === 'manual',
        notification: existing,
        message: existing.status === 'sent' ? 'تم إرسال هذه الرسالة مسبقًا لهذا الطلب.' : 'الرسالة جاهزة في قائمة الإرسال.',
        waUrl: existing.status === 'pending' ? preview.waUrl : '',
      }
    }
    if (!resend && existing && existing.status === 'sent') {
      return { ok: true, duplicate: true, notification: existing, message: 'تم إرسال هذه الرسالة مسبقًا لهذا الطلب.' }
    }

    if (auto && missing.length) {
      const reason = `معلومات ناقصة من شركة التوصيل: ${missing.join('، ')}`
      if (existing && existing.status === 'skipped') {
        const { data } = await updateNotification(existing.id, { error: reason, message_text: preview.message, provider: settings.provider })
        return { ok: false, code: 'MISSING_FIELDS', skipped: true, error: reason, notification: data || existing }
      }
      const now = new Date().toISOString()
      const { data, error } = await insertNotification({
        order_id: order.id,
        template_key: templateKey,
        status: 'skipped',
        error: reason,
        message_text: preview.message,
        provider: settings.provider,
        dedupe_key: dedupeKey,
      })
      if (error && isMissingTableError(error)) return { ok: false, code: 'DB_ERROR', error: dbError(error) }
      return { ok: false, code: 'MISSING_FIELDS', skipped: true, error: reason, notification: data || { created_at: now } }
    }

    /* Reuse a skipped/failed row when the admin sends it again. */
    let row = null
    if (!resend && existing && ['skipped', 'failed'].includes(existing.status)) {
      const { data } = await updateNotification(existing.id, {
        status: 'pending',
        error: null,
        message_text: preview.message,
        provider: settings.provider,
        dedupe_key: dedupeKey,
      })
      row = data
    } else {
      const { data, error } = await insertNotification({
        order_id: order.id,
        template_key: templateKey,
        status: 'pending',
        message_text: preview.message,
        provider: settings.provider,
        dedupe_key: resend ? null : dedupeKey,
        metadata: { trigger },
      })
      if (error) {
        if (/duplicate key|23505/i.test(error.message || '')) {
          return { ok: true, duplicate: true, notification: existing || null, message: 'الرسالة قيد الإرسال أو أُرسلت مسبقًا.' }
        }
        return { ok: false, code: 'DB_ERROR', error: dbError(error) }
      }
      row = data
    }
    if (!row) return { ok: false, error: 'تعذر حفظ سجل الرسالة.' }

    if (settings.provider === 'manual') {
      return {
        ok: true,
        manual: true,
        pending: true,
        notification: row,
        message: preview.message,
        waUrl: preview.waUrl,
        note: 'افتح واتساب من الرقم 213772627280 (WHATSAPP_SENDER_NUMBER) وأرسل الرسالة، ثم سجّلها كمرسلة.',
      }
    }
    return await sendViaCloud(order, templateKey, preview.message, settings, row)
  } catch (e) {
    console.warn('[Notifications] send failed:', e.message)
    return { ok: false, error: e.message || 'فشل إرسال رسالة واتساب.' }
  }
}

/* Called by dashboard when the admin clicked "Send via WhatsApp" (manual provider).
   It records the click as sent manually with a timestamp. */
export async function markManualSent(orderId, templateKey, { resend = false, notificationId = null } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.' }
  try {
    const order = await getOrderRow(orderId)
    if (!order) return { ok: false, error: 'الطلب غير موجود.' }
    const settings = await getNotificationSettings()
    const template = settings.templates[templateKey]
    if (!template) return { ok: false, error: 'القالب غير موجود.' }
    if (order.whatsapp_opt_in !== true) return { ok: false, code: 'NO_CONSENT', error: 'العميل لم يوافق على استقبال تحديثات واتساب.' }
    const phone = normalizeAlgerianPhone(order.phone_number)
    if (!phone) return { ok: false, code: 'BAD_PHONE', error: 'رقم هاتف العميل غير صحيح.' }
    const preview = makePreview(order, templateKey, settings)
    const now = new Date().toISOString()
    let row = null
    if (notificationId) {
      const { data } = await updateNotification(notificationId, {
        status: 'sent', sent_at: now, error: null, provider: 'manual', message_text: preview.message, updated_at: now,
      })
      row = data
    }
    if (!row && !resend) {
      const { data: existing } = await supabaseAdmin
        .from('customer_notifications')
        .select('*')
        .eq('order_id', orderId)
        .eq('channel', CHANNEL)
        .eq('template_key', templateKey)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (existing) {
        if (existing.status === 'sent') {
          return { ok: true, duplicate: true, manual: true, notification: existing, message: 'تم إرسال هذه الرسالة مسبقًا لهذا الطلب.', waUrl: preview.waUrl }
        }
        const { data: updated } = await updateNotification(existing.id, {
          status: 'sent', sent_at: now, error: null, provider: 'manual', message_text: preview.message,
        })
        row = updated
      }
    }
    if (!row) {
      const { data, error } = await insertNotification({
        order_id: orderId,
        template_key: templateKey,
        status: 'sent',
        sent_at: now,
        provider: 'manual',
        message_text: preview.message,
        dedupe_key: resend ? null : `${orderId}:${CHANNEL}:${templateKey}`,
        metadata: { trigger: 'manual' },
      })
      if (error) {
        if (/duplicate key|23505/i.test(error.message || '')) {
          const { data: existing } = await supabaseAdmin
            .from('customer_notifications').select('*')
            .eq('dedupe_key', `${orderId}:${CHANNEL}:${templateKey}`).maybeSingle()
          row = existing
        } else return { ok: false, error: dbError(error) }
      } else row = data
    }
    return { ok: true, manual: true, notification: row, message: preview.message, waUrl: preview.waUrl }
  } catch (e) {
    return { ok: false, error: e.message || 'فشل تسجيل الرسالة.' }
  }
}

export async function sendTestNotification(phoneRaw, templateKey = 'office_pickup') {
  try {
    const settings = await getNotificationSettings()
    const template = settings.templates[templateKey]
    if (!template) return { ok: false, error: 'القالب غير موجود.' }
    const phone = normalizeAlgerianPhone(phoneRaw)
    if (!phone) return { ok: false, error: 'أدخل رقم هاتف جزائري صحيح.' }
    const sampleOrder = {
      id: null,
      order_number: 'SK-TEST-0001',
      customer_name: 'عميل تجريبي',
      phone_number: phone,
      total_price: 3500,
      tracking_number: 'TEST123456',
      delivery_type: templateKey === 'office_pickup' ? 'office' : 'home',
      office_name: 'مكتب الجزائر — وسط المدينة',
      office_address: 'شارع ديدوش مراد، الجزائر العاصمة',
      office_maps_url: 'https://maps.google.com/?q=36.7538,3.0588',
      driver_name: 'عامل التوصيل التجريبي',
      driver_phone: '0550000000',
      store_name: settings.storeName,
    }
    const message = renderTemplate(template.body, buildVariables(sampleOrder, settings))
    if (settings.provider === 'manual') {
      return {
        ok: true,
        manual: true,
        message,
        waUrl: waMeUrl(phone, message),
        note: 'افتح الرابط وأرسل الرسالة من واتساب. هذه رسالة اختبار ولا تُحفظ في الطلبات.',
      }
    }
    const provider = getWhatsAppProvider('cloud_api')
    const res = await provider.send({ order: sampleOrder, templateKey, phone, settings, message })
    return res.ok
      ? { ok: true, provider: 'cloud_api', messageId: res.providerMessageId, messageContent: message, message: 'تم إرسال رسالة الاختبار عبر Cloud API.' }
      : { ok: false, error: res.error || 'فشل إرسال رسالة الاختبار.', messageContent: message }
  } catch (e) {
    return { ok: false, error: e.message || 'فشل إرسال رسالة الاختبار.' }
  }
}

/* Automatic trigger after a status change from carrier webhook / cron / dashboard. */
export async function handleCarrierNotificationTrigger(order, { changedStatus = null } = {}) {
  if (!order || order.whatsapp_opt_in !== true) return { ok: true, skipped: true }
  try {
    const settings = await getNotificationSettings()
    const type = normalizeDeliveryType(order)
    const keys = []
    if (changedStatus === 'confirmed') keys.push('confirmed')
    if (changedStatus === 'shipped') keys.push(type === 'office' ? 'shipped_office' : 'shipped_home')
    if (changedStatus === 'failed') keys.push('failed')
    if (changedStatus === 'returned') keys.push('returned')
    const results = []
    for (const triggerKey of keys) {
      const trigger = settings.triggers[triggerKey]
      if (!trigger?.enabled || !trigger.template) continue
      const res = await sendCustomerNotification(order, trigger.template, { trigger: triggerKey, auto: true })
      results.push({ triggerKey, templateKey: trigger.template, ok: Boolean(res.ok), duplicate: Boolean(res.duplicate), skipped: Boolean(res.skipped), error: res.error || null })
    }
    return { ok: true, results }
  } catch (e) {
    console.warn('[Notifications] trigger failed:', e.message)
    return { ok: false, error: e.message }
  }
}

/* Queue for the dashboard: pending notifications + eligible orders not sent yet. */
export async function getNotificationQueue({ limit = 50 } = {}) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'قاعدة البيانات غير مهيأة.', items: [] }
  try {
    const settings = await getNotificationSettings()
    const items = []
    const seen = new Set()

    const { data: pending, error: pendingErr } = await supabaseAdmin
      .from('customer_notifications')
      .select('*')
      .eq('channel', CHANNEL)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(limit)
    if (pendingErr && isMissingTableError(pendingErr)) {
      return { ok: false, error: dbError(pendingErr), items: [] }
    }
    const pendingRows = pending || []
    const orderIds = Array.from(new Set(pendingRows.map((r) => r.order_id).filter(Boolean)))
    let orderMap = {}
    if (orderIds.length) {
      const { data: orders } = await supabaseAdmin.from('orders').select('*').in('id', orderIds)
      orderMap = Object.fromEntries((orders || []).map((o) => [o.id, o]))
    }
    for (const row of pendingRows) {
      const order = orderMap[row.order_id]
      if (!order || order.whatsapp_opt_in !== true) continue
      const preview = makePreview(order, row.template_key, settings)
      if (!preview) continue
      const key = `${order.id}:${row.template_key}`
      if (seen.has(key)) continue
      seen.add(key)
      items.push({
        orderId: order.id,
        orderNumber: order.order_number,
        customerName: order.customer_name,
        phone: order.phone_number,
        templateKey: row.template_key,
        templateName: preview.templateName,
        message: row.message_text || preview.message,
        waUrl: preview.waUrl,
        missingFields: preview.missingFields,
        notificationId: row.id,
        status: 'pending',
        createdAt: row.created_at,
      })
    }

    /* Also find eligible orders that have no notification row yet (for example
       orders shipped before this feature was installed). */
    const { data: orders } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('whatsapp_opt_in', true)
      .in('status', ['confirmed', 'shipped', 'failed', 'returned'])
      .order('updated_at', { ascending: false })
      .limit(limit)
    const candidateOrders = orders || []
    if (candidateOrders.length) {
      const ids = candidateOrders.map((o) => o.id)
      const { data: sentRows } = await supabaseAdmin
        .from('customer_notifications')
        .select('order_id, template_key, status')
        .in('order_id', ids)
        .eq('channel', CHANNEL)
      const sentSet = new Set((sentRows || []).filter((r) => ['sent', 'pending'].includes(r.status)).map((r) => `${r.order_id}:${r.template_key}`))
      for (const order of candidateOrders) {
        if (items.length >= limit) break
        let triggerKey = null
        if (order.status === 'confirmed') triggerKey = 'confirmed'
        else if (order.status === 'shipped') triggerKey = normalizeDeliveryType(order) === 'office' ? 'shipped_office' : 'shipped_home'
        else if (order.status === 'failed') triggerKey = 'failed'
        else if (order.status === 'returned') triggerKey = 'returned'
        if (!triggerKey) continue
        const trigger = settings.triggers[triggerKey]
        if (!trigger?.enabled) continue
        const templateKey = trigger.template
        const key = `${order.id}:${templateKey}`
        if (seen.has(key) || sentSet.has(key)) continue
        const preview = makePreview(order, templateKey, settings)
        if (!preview) continue
        seen.add(key)
        items.push({
          orderId: order.id,
          orderNumber: order.order_number,
          customerName: order.customer_name,
          phone: order.phone_number,
          templateKey,
          templateName: preview.templateName,
          message: preview.message,
          waUrl: preview.waUrl,
          missingFields: preview.missingFields,
          notificationId: null,
          status: 'pending',
          createdAt: order.updated_at || order.created_at,
        })
      }
    }
    return {
      ok: true,
      items,
      settings: formatSettingsForClient(settings),
      providerStatus: { ...whatsappProvidersStatus(), cloud: cloudApiStatus() },
    }
  } catch (e) {
    return { ok: false, error: e.message || 'فشل تحميل قائمة الرسائل.', items: [] }
  }
}
