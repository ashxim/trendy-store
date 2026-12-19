import { formatNumber, CURRENCY } from '@/lib/formatPrice'

export const TEMPLATE_VARIABLES = [
  'customer_name',
  'order_number',
  'tracking_number',
  'total',
  'office_name',
  'office_address',
  'maps_link',
  'driver_name',
  'driver_phone',
  'store_name',
]

export const VARIABLE_HELP = [
  { key: 'customer_name', label: 'اسم العميل' },
  { key: 'order_number', label: 'رقم الطلب' },
  { key: 'tracking_number', label: 'رقم التتبع' },
  { key: 'total', label: 'المبلغ المطلوب (COD)' },
  { key: 'office_name', label: 'اسم المكتب' },
  { key: 'office_address', label: 'عنوان المكتب' },
  { key: 'maps_link', label: 'رابط الموقع' },
  { key: 'driver_name', label: 'اسم عامل التوصيل' },
  { key: 'driver_phone', label: 'هاتف عامل التوصيل' },
  { key: 'store_name', label: 'اسم المتجر' },
]

export const DEFAULT_TEMPLATES = {
  office_pickup: {
    key: 'office_pickup',
    name: 'وصول الطلب إلى مكتب الاستلام',
    description: 'توصيل إلى المكتب (Stop desk).',
    metaName: 'skinova_office_pickup',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'office_name', 'office_address', 'maps_link', 'total', 'tracking_number'],
    body: [
      'مرحباً {customer_name}،',
      'طلبيتك رقم {order_number} من {store_name} وصلت إلى مكتب التوصيل:',
      '{office_name}',
      '{office_address}',
      'الموقع: {maps_link}',
      'المبلغ المطلوب: {total}',
      'رقم التتبع: {tracking_number}',
    ].join('\n'),
  },
  home_delivery: {
    key: 'home_delivery',
    name: 'خرج الطلب للتوصيل إلى المنزل',
    description: 'توصيل إلى المنزل مع بيانات عامل التوصيل.',
    metaName: 'skinova_home_delivery',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'driver_name', 'driver_phone', 'total'],
    body: [
      'مرحباً {customer_name}،',
      'طلبيتك رقم {order_number} من {store_name} خرجت للتوصيل.',
      'عامل التوصيل: {driver_name}',
      'رقم عامل التوصيل: {driver_phone}',
      'المبلغ المطلوب: {total}',
    ].join('\n'),
  },
  order_confirmed: {
    key: 'order_confirmed',
    name: 'تأكيد الطلب',
    description: 'اختياري: يُرسل عند تأكيد الطلب.',
    metaName: 'skinova_order_confirmed',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'total'],
    body: [
      'مرحباً {customer_name}،',
      'تم تأكيد طلبيتك رقم {order_number} من {store_name}.',
      'المبلغ المطلوب عند الاستلام: {total}',
    ].join('\n'),
  },
  order_shipped: {
    key: 'order_shipped',
    name: 'تم شحن الطلب',
    description: 'اختياري: رسالة عامة عند شحن الطلب.',
    metaName: 'skinova_order_shipped',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'tracking_number'],
    body: [
      'مرحباً {customer_name}،',
      'طلبيتك رقم {order_number} من {store_name} أصبحت قيد التوصيل.',
      'رقم التتبع: {tracking_number}',
    ].join('\n'),
  },
  delivery_failed: {
    key: 'delivery_failed',
    name: 'فشل التسليم / لا إجابة',
    description: 'اختياري: عندما لا يرد العميل أو يفشل التسليم.',
    metaName: 'skinova_delivery_failed',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'tracking_number'],
    body: [
      'مرحباً {customer_name}،',
      'لم نتمكن من تسليم طلبيتك رقم {order_number} من {store_name}.',
      'رقم التتبع: {tracking_number}',
      'سنتواصل معك لتحديد موعد جديد.',
    ].join('\n'),
  },
  order_returned: {
    key: 'order_returned',
    name: 'إرجاع الطلب',
    description: 'اختياري: عند إرجاع الطلب إلى المتجر.',
    metaName: 'skinova_order_returned',
    language: 'ar',
    metaVariables: ['customer_name', 'order_number', 'store_name', 'tracking_number'],
    body: [
      'مرحباً {customer_name}،',
      'تمت إعادة طلبيتك رقم {order_number} من {store_name} إلى المتجر.',
      'رقم التتبع: {tracking_number}',
    ].join('\n'),
  },
}

export const TRIGGER_DEFS = [
  { key: 'shipped_office', label: 'وصول الطلب إلى مكتب الاستلام', defaultTemplate: 'office_pickup', defaultEnabled: true },
  { key: 'shipped_home', label: 'خرج الطلب للتوصيل إلى المنزل', defaultTemplate: 'home_delivery', defaultEnabled: true },
  { key: 'confirmed', label: 'تأكيد الطلب', defaultTemplate: 'order_confirmed', defaultEnabled: false },
  { key: 'failed', label: 'فشل التسليم / لا إجابة', defaultTemplate: 'delivery_failed', defaultEnabled: false },
  { key: 'returned', label: 'إرجاع الطلب', defaultTemplate: 'order_returned', defaultEnabled: false },
]

export const DEFAULT_TRIGGERS = TRIGGER_DEFS.reduce((acc, def) => {
  acc[def.key] = { enabled: def.defaultEnabled, template: def.defaultTemplate }
  return acc
}, {})

export function normalizeProvider(value) {
  const v = String(value || '').trim().toLowerCase()
  return v === 'cloud_api' ? 'cloud_api' : 'manual'
}

export function normalizeDeliveryType(order) {
  const raw = String(order?.delivery_type || '').trim().toLowerCase()
  if (raw === 'office' || raw === 'stopdesk' || raw === 'stop_desk') return 'office'
  if (raw === 'home') return 'home'
  return order?.delivery_method === 'stopdesk' ? 'office' : 'home'
}

export function buildVariables(order, settings = {}) {
  const storeName = String(settings.storeName || 'Skinova').trim() || 'Skinova'
  const totalNum = Number(order?.total_price ?? order?.totalPrice) || 0
  const lat = order?.office_latitude != null ? Number(order.office_latitude) : null
  const lng = order?.office_longitude != null ? Number(order.office_longitude) : null
  let mapsLink = String(order?.office_maps_url || '').trim()
  if (!mapsLink && lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    mapsLink = `https://www.google.com/maps?q=${lat},${lng}`
  }
  return {
    customer_name: String(order?.customer_name || '').trim(),
    order_number: String(order?.order_number || '').trim(),
    tracking_number: String(order?.tracking_number || '').trim(),
    /* No thousands space: in RTL text the space flips "3 500" to "500 3". */
    total: totalNum > 0 ? `${formatNumber(totalNum).replace(/\u00A0/g, '')} ${CURRENCY}` : '',
    office_name: String(order?.office_name || order?.desk || '').trim(),
    office_address: String(order?.office_address || (normalizeDeliveryType(order) === 'office' ? order?.address : '') || '').trim(),
    maps_link: mapsLink,
    driver_name: String(order?.driver_name || '').trim(),
    driver_phone: String(order?.driver_phone || '').trim(),
    store_name: storeName,
  }
}

/* Fill {variables}, remove empty variable lines and drop empty lines. */
export function renderTemplate(templateText, variables = {}) {
  const rawLines = String(templateText || '').split(/\r?\n/)
  const out = []
  for (const rawLine of rawLines) {
    const raw = String(rawLine || '')
    let line = raw
    for (const [key, value] of Object.entries(variables || {})) {
      const val = value == null ? '' : String(value)
      line = line.replace(new RegExp(`\\{${key}\\}`, 'g'), val)
    }
    /* Remove any placeholder that has no value in the map. */
    line = line.replace(/\{[a-z_]+\}/gi, '')
    let text = line.replace(/[ \t]{2,}/g, ' ').trim()
    if (!text) continue
    /* A line that is only "label: {variable}" disappears when the variable is empty. */
    if (/^[^:]{1,80}:\s*$/.test(text)) {
      if (/^[^:]{1,80}:\s*\{[^}]+\}\s*$/.test(raw.trim())) continue
      text = text.replace(/:\s*$/, '').trim()
      if (!text) continue
    }
    /* Remove trailing separators left by an empty variable. */
    text = text.replace(/[\s—–\-،,;]+$/g, '').trim()
    if (!/[\p{L}\p{N}]/u.test(text)) continue
    out.push(text)
  }
  return out.join('\n')
}

export function missingFieldsForTemplate(order, templateKey) {
  const type = normalizeDeliveryType(order)
  const missing = []
  if (templateKey === 'office_pickup') {
    if (!String(order?.office_name || order?.desk || '').trim()) missing.push('office_name')
    if (!String(order?.office_address || (type === 'office' ? order?.address : '') || '').trim()) missing.push('office_address')
  }
  if (templateKey === 'home_delivery') {
    if (!String(order?.driver_name || '').trim()) missing.push('driver_name')
    if (!String(order?.driver_phone || '').trim()) missing.push('driver_phone')
  }
  if (['office_pickup', 'home_delivery', 'order_confirmed', 'order_shipped', 'delivery_failed', 'order_returned'].includes(templateKey)) {
    if (!String(order?.tracking_number || '').trim() && templateKey !== 'order_confirmed') missing.push('tracking_number')
  }
  return missing
}

export function defaultTemplateForOrder(order) {
  if (String(order?.status || '') === 'confirmed') return 'order_confirmed'
  if (String(order?.status || '') === 'failed') return 'delivery_failed'
  if (String(order?.status || '') === 'returned') return 'order_returned'
  return normalizeDeliveryType(order) === 'office' ? 'office_pickup' : 'home_delivery'
}
