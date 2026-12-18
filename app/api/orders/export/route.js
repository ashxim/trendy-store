import { NextResponse } from 'next/server'
import { isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'
import { fetchOrders, fetchOrdersByIds, normalizeFilters } from '@/lib/ordersQuery'
import { buildOrdersWorkbook, exportFileName } from '@/lib/ordersExcel'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Orders storage is not configured' }, { status: 503 })
  }
  try {
    const body = await request.json().catch(() => ({}))
    const hasIds = Array.isArray(body.ids) && body.ids.length > 0
    const orders = hasIds
      ? await fetchOrdersByIds(body.ids)
      : await fetchOrders(normalizeFilters(body.filters), { max: 20000 })

    const workbook = buildOrdersWorkbook(orders)
    const buffer = await workbook.xlsx.writeBuffer()
    const filename = exportFileName(new Date())
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Exported-Count': String(orders.length),
      },
    })
  } catch (error) {
    console.error('[API Orders Export] error:', error.message)
    return NextResponse.json({ error: 'Failed to export orders' }, { status: 500 })
  }
}
