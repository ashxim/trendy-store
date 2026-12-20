import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'

/* Rebuild item prices and totals from the database so a client can never
   choose its own price. Returns { order } or throws with code ITEM_UNAVAILABLE. */
export async function repriceOrder(order) {
  if (!isSupabaseConfigured()) return { order }
  const items = Array.isArray(order.items) ? order.items : []
  if (!items.length) return { order }

  const productIds = Array.from(new Set(items.filter((it) => it.kind !== 'offer' && it.productId).map((it) => it.productId)))
  const offerIds = Array.from(new Set(items.filter((it) => it.kind === 'offer' && it.offerId).map((it) => it.offerId)))

  const productMap = {}
  const offerMap = {}

  if (productIds.length) {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('id, name, price, active, stock, cost_price, sell_by_unit, unit_price')
      .in('id', productIds)
    if (error) throw new Error(error.message)
    ;(data || []).forEach((p) => { productMap[p.id] = p })
  }

  const offerItemCosts = {}
  if (offerIds.length) {
    const { data, error } = await supabaseAdmin
      .from('offers')
      .select('id, title, price, active')
      .in('id', offerIds)
    if (error) {
      /* offers table may not exist in an old database */
      console.warn('[Pricing] offers lookup skipped:', error.message)
    }
    ;(data || []).forEach((o) => { offerMap[o.id] = o })

    /* Offer (pack) cost = sum of product cost_price × quantity in the pack. */
    try {
      const { data: offerItems, error: oiError } = await supabaseAdmin
        .from('offer_items')
        .select('offer_id, product_id, quantity')
        .in('offer_id', offerIds)
      if (oiError) throw new Error(oiError.message)
      const packProductIds = Array.from(new Set((offerItems || []).map((it) => it.product_id).filter(Boolean)))
      const costMap = { ...productMap }
      const missing = packProductIds.filter((id) => !costMap[id])
      if (missing.length) {
        const { data: extraProducts, error: epError } = await supabaseAdmin
          .from('products')
          .select('id, cost_price')
          .in('id', missing)
        if (!epError) (extraProducts || []).forEach((p) => { costMap[p.id] = p })
      }
      ;(offerItems || []).forEach((it) => {
        const cost = Math.max(0, Math.round(Number(costMap[it.product_id]?.cost_price) || 0)) * Math.max(1, Number(it.quantity) || 1)
        offerItemCosts[it.offer_id] = (offerItemCosts[it.offer_id] || 0) + cost
      })
    } catch (e) {
      console.warn('[Pricing] offer cost lookup skipped:', e.message)
    }
  }

  function unavailable(label) {
    const err = new Error(label || 'ITEM_UNAVAILABLE')
    err.code = 'ITEM_UNAVAILABLE'
    return err
  }

  const priced = items.map((it) => {
    const qty = Math.min(99, Math.max(1, Number(it.quantity) || 1))
    if (it.kind === 'offer') {
      if (!it.offerId) throw unavailable('Offer is required')
      const offer = offerMap[it.offerId]
      if (!offer || offer.active === false) throw unavailable('Offer is not available')
      const unit = Math.max(0, Math.round(Number(offer.price) || 0))
      const unitCost = Math.max(0, Math.round(Number(offerItemCosts[offer.id]) || 0))
      return { ...it, name: offer.title || it.name, quantity: qty, unitPrice: unit, subtotal: unit * qty, unitCost, costSubtotal: unitCost * qty }
    }
    if (!it.productId) throw unavailable('Product is required')
    const product = productMap[it.productId]
    if (!product || product.active === false) throw unavailable('Product is not available')
    if (product.stock != null && Number(product.stock) <= 0) throw unavailable('Product is out of stock')
    let unit
    if (it.byUnit) {
      if (!product.sell_by_unit || !(Number(product.unit_price) > 0)) throw unavailable('Product is not available by unit')
      unit = Math.max(0, Math.round(Number(product.unit_price) || 0))
    } else {
      unit = Math.max(0, Math.round(Number(product.price) || 0))
    }
    const unitCost = Math.max(0, Math.round(Number(product.cost_price) || 0))
    return { ...it, name: product.name || it.name, quantity: qty, unitPrice: unit, subtotal: unit * qty, unitCost, costSubtotal: unitCost * qty }
  })

  const productPrice = priced.reduce((s, it) => s + (Number(it.subtotal) || 0), 0)
  const productCostTotal = priced.reduce((s, it) => s + (Number(it.costSubtotal) || 0), 0)
  const quantity = priced.reduce((s, it) => s + (Number(it.quantity) || 0), 0)
  const deliveryPrice = Math.max(0, Math.round(Number(order.deliveryPrice) || 0))
  const productName = priced.map((it) => `${it.name} ×${it.quantity}`).join(', ').slice(0, 500)

  return {
    order: {
      ...order,
      items: priced,
      productPrice,
      productCostTotal,
      productName: productName || order.productName,
      quantity: Math.min(999, Math.max(1, quantity)),
      deliveryPrice,
      totalPrice: productPrice + deliveryPrice,
    },
  }
}
