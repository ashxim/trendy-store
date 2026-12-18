/* Validate an order before it is sent to the carrier. */

const PHONE_RE = /^(?:0[5-7]\d{8}|(?:\+?213)[5-7]\d{8})$/

export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '')
  if (digits.startsWith('213')) digits = '0' + digits.slice(3)
  return digits
}

export function defaultWeightKg() {
  const n = Number(process.env.DEFAULT_PARCEL_WEIGHT_KG)
  return Number.isFinite(n) && n > 0 ? n : 0.5
}

export function validateShipmentOrder(order) {
  const errors = []
  const add = (field, message) => errors.push({ field, message })

  if (!String(order?.customer_name || '').trim()) add('customer_name', 'اسم العميل مطلوب')
  const phone = normalizePhone(order?.phone_number)
  if (!PHONE_RE.test(String(order?.phone_number || '').trim())) add('phone_number', 'رقم الهاتف غير صحيح (مطلوب 10 أرقام يبدأ بـ 05/06/07)')
  const wilayaId = Number(order?.wilaya_id)
  if (!Number.isInteger(wilayaId) || wilayaId < 1 || wilayaId > 58) add('wilaya_id', 'رمز الولاية غير صحيح')
  if (!String(order?.wilaya || '').trim()) add('wilaya', 'الولاية مطلوبة')

  const method = order?.delivery_method === 'stopdesk' ? 'stopdesk' : 'home'
  if (!String(order?.commune || '').trim()) add('commune', 'البلدية مطلوبة')
  if (method === 'home' && !String(order?.address || '').trim()) add('address', 'العنوان مطلوب للتوصيل إلى المنزل')
  if (method === 'stopdesk' && !String(order?.desk || '').trim()) add('desk', 'مكتب الاستلام (Stopdesk) مطلوب')

  const cod = Number(order?.total_price) || 0
  if (!(cod > 0)) add('total_price', 'مبلغ الدفع عند الاستلام (COD) يجب أن يكون أكبر من 0')
  if (!String(order?.product_name || '').trim()) add('product_name', 'وصف المنتج مطلوب')
  if (!(defaultWeightKg() > 0)) add('weight', 'وزن الطرد غير صحيح (DEFAULT_PARCEL_WEIGHT_KG)')

  return {
    valid: errors.length === 0,
    errors,
    shipment: {
      phone,
      weightKg: defaultWeightKg(),
      codAmount: cod,
      deliveryMethod: method,
    },
  }
}
