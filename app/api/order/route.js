import { NextResponse } from 'next/server'
import { validateOrder, sanitizeOrder } from '@/utils/validation'
import { notifyNewOrder, sendTelegramNotification } from '@/services/telegram'
import { saveToGoogleSheets } from '@/services/googleSheets'
import { saveOrderToSupabase } from '@/lib/orders'
import { getFeeForWilaya, getFees, isDeliveryConfigured } from '@/services/delivery'
import { repriceOrder } from '@/lib/pricing'
import { rateLimit, clientIp } from '@/lib/rateLimit'

export async function POST(request) {
  try {
    /* Basic spam protection: 10 orders per 10 minutes per IP. */
    const ip = clientIp(request)
    const limited = rateLimit(`order:${ip}`, { limit: 10, windowMs: 10 * 60 * 1000 })
    if (!limited.ok) {
      return NextResponse.json(
        { success: false, message: 'Too many orders. Please try again later.', retryAfter: limited.retryAfter },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } }
      )
    }

    let body
    try {
      body = await request.json()
    } catch (e) {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
    }
    console.log('[API Order] Incoming order for', body?.wilaya || 'unknown wilaya', 'items:', Array.isArray(body?.items) ? body.items.length : 0)

    const { valid, errors } = validateOrder(body)
    if (!valid) {
      console.warn('[API Order] Validation failed:', errors)
      return NextResponse.json(
        { success: false, message: 'Validation failed', errors },
        { status: 400 }
      )
    }

    let order = sanitizeOrder(body)

    // Block orders to wilayas that the delivery provider does not cover.
    if (order.wilayaId != null && isDeliveryConfigured()) {
      try {
        const fees = await getFees()
        if (fees.length && !fees.some((f) => f.wilaya_id === order.wilayaId)) {
          return NextResponse.json(
            { success: false, message: 'Delivery is not available for this wilaya' },
            { status: 400 }
          )
        }
      } catch (err) {
        console.warn('[API Order] Coverage check skipped:', err.message)
      }
    }

    // Never trust client prices: rebuild every line from the database.
    try {
      const repriced = await repriceOrder(order)
      order = repriced.order
    } catch (err) {
      if (err.code === 'ITEM_UNAVAILABLE') {
        return NextResponse.json(
          { success: false, message: 'أحد المنتجات في طلبك غير متوفر حاليًا. حدّث السلة وحاول مجددًا.', code: 'ITEM_UNAVAILABLE' },
          { status: 400 }
        )
      }
      console.warn('[API Order] Repricing skipped:', err.message)
    }

    // Confirmed delivery price from the Delivery Express fee table when possible.
    if (order.wilayaId != null) {
      try {
        const apiFee = await getFeeForWilaya(order.wilayaId, order.deliveryMethod)
        if (apiFee != null && apiFee !== order.deliveryPrice) {
          console.log('[API Order] Delivery fee from Delivery Express:', apiFee)
          order = { ...order, deliveryPrice: apiFee, totalPrice: order.productPrice + apiFee }
        }
      } catch (err) {
        console.warn('[API Order] Delivery fee lookup skipped:', err.message)
      }
    }

    /* Save first so the Telegram message can include the order id/number and
       inline buttons. Telegram is fail-safe: a Telegram failure never blocks
       or loses a saved order. */
    let savedOrder = null
    let saveError = null
    try {
      savedOrder = await saveOrderToSupabase(order)
    } catch (e) {
      saveError = e
      console.warn('[API Order] Supabase save failed:', e.message)
    }
    const [telegramRes, sheetsRes] = await Promise.allSettled([
      savedOrder
        ? notifyNewOrder(order, { orderId: savedOrder.id, orderNumber: savedOrder.orderNumber })
        : sendTelegramNotification(order),
      saveToGoogleSheets(order),
    ])

    const dbOk = Boolean(savedOrder)
    const telegramValue = telegramRes.status === 'fulfilled' ? telegramRes.value : false
    const telegramOk = Boolean(telegramValue && (telegramValue.ok !== false))
    const sheetsOk = sheetsRes.status === 'fulfilled' && Boolean(sheetsRes.value)

    if (saveError) console.warn('[API Order] DB save error:', saveError.message)
    if (telegramRes.status === 'rejected') console.warn('[API Order] Telegram error:', telegramRes.reason?.message)
    console.log('[API Order] Saved — Supabase:', dbOk ? 'OK' : 'SKIPPED/FAIL', '| Telegram:', telegramOk ? 'OK' : 'FAIL', '| Sheets:', sheetsOk ? 'OK' : 'FAIL')

    if (!dbOk && !telegramOk && !sheetsOk) {
      return NextResponse.json(
        { success: false, message: 'Order could not be saved or sent' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Order received successfully',
      orderId: savedOrder ? savedOrder.id : null,
      orderNumber: savedOrder ? savedOrder.orderNumber : null,
    })
  } catch (error) {
    console.error('[API Order] Error:', error.message)
    return NextResponse.json(
      { success: false, message: 'Something went wrong' },
      { status: 500 }
    )
  }
}
