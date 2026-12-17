import { NextResponse } from 'next/server'
import { validateOrder, sanitizeOrder } from '@/utils/validation'
import { sendTelegramNotification } from '@/services/telegram'
import { saveToGoogleSheets } from '@/services/googleSheets'
import { saveOrderToSupabase } from '@/lib/orders'

export async function POST(request) {
  try {
    const body = await request.json()
    console.log('[API Order] Incoming order:', JSON.stringify(body))

    const { valid, errors } = validateOrder(body)
    if (!valid) {
      console.warn('[API Order] Validation failed:', errors)
      return NextResponse.json(
        { success: false, message: 'Validation failed', errors },
        { status: 400 }
      )
    }

    const order = sanitizeOrder(body)
    console.log('[API Order] Sanitized order:', JSON.stringify(order))

    const results = await Promise.allSettled([
      saveOrderToSupabase(order),
      sendTelegramNotification(order),
      saveToGoogleSheets(order),
    ])

    const dbOk = results[0].status === 'fulfilled' && Boolean(results[0].value)
    const savedOrder = dbOk ? results[0].value : null
    const telegramOk = results[1].status === 'fulfilled' && results[1].value
    const sheetsOk = results[2].status === 'fulfilled' && results[2].value

    if (results[0].status === 'rejected') {
      console.warn('[API Order] Supabase save failed:', results[0].reason?.message || results[0].reason)
    }
    console.log('[API Order] Supabase:', dbOk ? 'OK' : 'SKIPPED/FAIL')
    console.log('[API Order] Telegram:', telegramOk ? 'OK' : 'FAIL')
    console.log('[API Order] Google Sheets:', sheetsOk ? 'OK' : 'FAIL')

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
