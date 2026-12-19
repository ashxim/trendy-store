import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'

function pad(n, len = 2) {
  return String(n).padStart(len, '0')
}

export function makeOrderNumber() {
  const d = new Date()
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `SK-${stamp}-${rand}`
}

/* Save one order (and its line items) into Supabase.
   Returns { id, orderNumber } or throws. Callers treat it as best-effort so
   Telegram / Google Sheets still work before the migration is applied. */
export async function saveOrderToSupabase(order) {
  if (!isSupabaseConfigured()) return null

  const tracking = order.tracking || {}
  const row = {
    order_number: makeOrderNumber(),
    customer_name: order.customerName,
    phone_number: order.phoneNumber,
    wilaya: order.wilaya,
    wilaya_id: order.wilayaId != null ? Number(order.wilayaId) : null,
    commune: order.commune || null,
    commune_id: order.communeId || null,
    delivery_method: order.deliveryMethod || 'home',
    desk: order.desk || null,
    desk_id: order.deskId || null,
    address: order.address,
    notes: order.notes || null,
    product_name: order.productName,
    product_price: Math.max(0, Number(order.productPrice) || 0),
    product_cost_total: Math.max(0, Math.round(Number(order.productCostTotal) || 0)),
    delivery_price: Math.max(0, Number(order.deliveryPrice) || 0),
    total_price: Math.max(0, Number(order.totalPrice) || 0),
    quantity: Math.max(1, Number(order.quantity) || 1),
    status: 'new',
    status_history: [{ from: null, to: 'new', at: new Date().toISOString(), by: 'store', note: 'تم إنشاء الطلب من المتجر' }],
    order_date: order.orderDate || new Date().toISOString(),
    items: Array.isArray(order.items) ? order.items : [],
    offer_id: order.offerId || null,
    offer_slug: order.offerSlug || null,
    source: order.source || 'store',
    landing_path: order.landingPath || null,
    utm_source: tracking.utm_source || null,
    utm_medium: tracking.utm_medium || null,
    utm_campaign: tracking.utm_campaign || null,
    utm_content: tracking.utm_content || null,
    utm_term: tracking.utm_term || null,
    fbclid: tracking.fbclid || null,
    /* Delivery / WhatsApp columns from migration 20261218000005. */
    delivery_type: order.deliveryMethod === 'stopdesk' ? 'office' : 'home',
    office_code: order.deskId || order.desk || null,
    office_name: order.desk || null,
    office_address: order.address || null,
    office_maps_url: order.officeMapsUrl || null,
    whatsapp_opt_in: order.whatsappOptIn !== false,
  }

  let result = await supabaseAdmin
    .from('orders')
    .insert([row])
    .select('id, order_number')
    .single()
  /* Fail-safe before the notification migration is applied: save without the
     new columns so orders are never lost. */
  if (result.error && /column .* does not exist|schema cache|PGRST204/i.test(result.error.message || '')) {
    const legacy = { ...row }
    delete legacy.delivery_type
    delete legacy.office_code
    delete legacy.office_name
    delete legacy.office_address
    delete legacy.office_maps_url
    delete legacy.whatsapp_opt_in
    result = await supabaseAdmin
      .from('orders')
      .insert([legacy])
      .select('id, order_number')
      .single()
  }
  const { data, error } = result
  if (error) throw new Error(error.message)

  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{
        name: order.productName,
        quantity: order.quantity || 1,
        unitPrice: order.productPrice,
        subtotal: order.productPrice,
      }]

  const itemRows = items.map((it) => ({
    order_id: data.id,
    product_id: it.productId || null,
    offer_id: it.offerId || null,
    kind: it.kind === 'offer' ? 'offer' : 'product',
    name: String(it.name || ''),
    quantity: Math.max(1, Number(it.quantity) || 1),
    unit_price: Math.max(0, Number(it.unitPrice) || 0),
    unit_cost: Math.max(0, Math.round(Number(it.unitCost) || 0)),
    subtotal: Math.max(0, Number(it.subtotal) || 0),
    cost_subtotal: Math.max(0, Math.round(Number(it.costSubtotal) || (Number(it.unitCost) || 0) * (Number(it.quantity) || 1))),
  }))

  const { error: itemsError } = await supabaseAdmin.from('order_items').insert(itemRows)
  if (itemsError) {
    console.error('[Orders] order_items insert error:', itemsError.message)
  }

  return { id: data.id, orderNumber: data.order_number }
}
