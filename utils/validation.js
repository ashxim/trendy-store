const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validateOrder(data) {
  const errors = []

  if (!data.customerName || data.customerName.trim().length < 2) {
    errors.push('customerName')
  }

  if (!data.phoneNumber || typeof data.phoneNumber !== 'string' || data.phoneNumber.replace(/\D/g, '').length < 8 || data.phoneNumber.replace(/\D/g, '').length > 15) {
    errors.push('phoneNumber')
  }

  if (data.customerName && String(data.customerName).trim().length > 80) {
    errors.push('customerName')
  }

  if (data.address && String(data.address).trim().length > 300) {
    errors.push('address')
  }

  if (data.notes && String(data.notes).length > 500) {
    errors.push('notes')
  }

  if (!data.wilaya || data.wilaya.trim().length === 0) {
    errors.push('wilaya')
  }

  if (data.wilayaId != null && Number.isNaN(Number(data.wilayaId))) {
    errors.push('wilayaId')
  }

  // commune and deliveryMethod are optional for backward compatibility with
  // cached pre-rework pages. When present they are validated; otherwise sane
  // defaults are applied in sanitizeOrder.
  if (data.commune !== undefined && data.commune !== null && data.commune.trim().length > 0 && data.commune.trim().length < 2) {
    errors.push('commune')
  }

  if (data.deliveryMethod !== undefined && data.deliveryMethod !== null && !['home', 'stopdesk'].includes(data.deliveryMethod)) {
    errors.push('deliveryMethod')
  }

  // desk is required only for modern stopdesk payloads (they always send a
  // deskId field, even empty). Legacy cached pages send stopdesk without any
  // desk fields; those orders are accepted and the desk defaults to the
  // wilaya name in sanitizeOrder so they still reach Telegram/Sheets.
  if (data.deliveryMethod === 'stopdesk' && data.deskId !== undefined && (!data.desk || data.desk.trim().length === 0)) {
    errors.push('desk')
  }

  if (!data.address || data.address.trim().length < 5) {
    errors.push('address')
  }

  if (!data.productName || String(data.productName).trim().length === 0) {
    errors.push('productName')
  }

  if (data.quantity !== undefined) {
    const qty = Number(data.quantity)
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      errors.push('quantity')
    }
  }

  // Multi-item: validate items array if present
  if (data.items && Array.isArray(data.items)) {
    if (data.items.length > 50) errors.push('items')
    data.items.forEach((item, idx) => {
      if (!item.name || String(item.name).trim().length === 0) {
        errors.push('items[' + idx + '].name')
      }
      if (item.quantity !== undefined) {
        const qty = Number(item.quantity)
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
          errors.push('items[' + idx + '].quantity')
        }
      }
      if (item.unitPrice !== undefined && (Number(item.unitPrice) < 0)) {
        errors.push('items[' + idx + '].unitPrice')
      }
    })
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

function cleanText(value, max = 300) {
  const s = value == null ? '' : String(value).trim()
  return s ? s.slice(0, max) : ''
}

function sanitizeTracking(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid']
  keys.forEach((key) => {
    const val = cleanText(src[key], 300)
    if (val) out[key] = val
  })
  return out
}

export function sanitizeOrder(data) {
  const method = ['home', 'stopdesk'].includes(data.deliveryMethod) ? data.deliveryMethod : 'home'
  const items = Array.isArray(data.items) ? data.items.map(item => ({
    name: cleanText(item.name, 300),
    quantity: Math.min(99, Math.max(1, parseInt(item.quantity, 10) || 1)),
    unitPrice: Math.max(0, Number(item.unitPrice) || 0),
    subtotal: Math.max(0, Number(item.subtotal) || 0),
    productId: cleanText(item.productId, 120) || null,
    offerId: UUID_RE.test(String(item.offerId || '')) ? String(item.offerId) : null,
    kind: item.kind === 'offer' ? 'offer' : 'product',
    byUnit: item.kind !== 'offer' && Boolean(item.byUnit),
  })) : []

  const offerId = UUID_RE.test(String(data.offerId || '')) ? String(data.offerId) : null
  const fallbackName = items[0] && items[0].name ? items[0].name : 'Skinova order'

  return {
    customerName: cleanText(data.customerName, 80),
    phoneNumber: cleanText(data.phoneNumber, 30),
    wilaya: cleanText(data.wilaya, 80),
    wilayaId: data.wilayaId != null ? Number(data.wilayaId) : null,
    commune: cleanText(data.commune || data.wilaya || '', 100),
    communeId: cleanText(data.communeId, 40),
    deliveryMethod: method,
    desk: cleanText(method === 'stopdesk' ? ((data.desk || '') || data.wilaya) : (data.desk || ''), 120),
    deskId: cleanText(data.deskId, 200),
    address: cleanText(data.address, 300),
    notes: cleanText(data.notes, 500),
    productName: cleanText(data.productName || fallbackName, 300),
    productPrice: Math.max(0, Number(data.productPrice) || 0),
    deliveryPrice: Math.max(0, Number(data.deliveryPrice) || 0),
    totalPrice: Math.max(0, Number(data.totalPrice) || 0),
    quantity: Math.min(99, Math.max(1, parseInt(data.quantity, 10) || 1)),
    orderDate: new Date().toISOString(),
    orderStatus: 'Pending',
    items,
    offerId,
    offerSlug: cleanText(data.offerSlug, 160) || null,
    source: cleanText(data.source, 60) || 'store',
    landingPath: cleanText(data.landingPath, 300) || null,
    whatsappOptIn: data.whatsappOptIn !== false,
    tracking: sanitizeTracking(data.tracking),
  }
}
