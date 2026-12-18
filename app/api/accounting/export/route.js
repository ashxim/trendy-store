import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/adminAuth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { fetchAccounting } from '@/lib/accounting'
import { buildAccountingWorkbook, accountingFileName } from '@/lib/accountingExcel'

export const maxDuration = 60

export async function POST(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const data = await fetchAccounting({ preset: body.preset, from: body.from, to: body.to })
    const workbook = buildAccountingWorkbook(data)
    const buffer = await workbook.xlsx.writeBuffer()
    const filename = accountingFileName(data.range)
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[API Accounting Export] error:', error.message)
    return NextResponse.json({ error: 'فشل تصدير تقرير المحاسبة.' }, { status: 500 })
  }
}
