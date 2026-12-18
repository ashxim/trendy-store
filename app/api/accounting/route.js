import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/adminAuth'
import { isSupabaseConfigured } from '@/lib/supabase'
import { fetchAccounting } from '@/lib/accounting'

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchAccounting({
      preset: searchParams.get('preset') || 'this_month',
      from: searchParams.get('from'),
      to: searchParams.get('to'),
    })
    /* Orders array is not needed by the dashboard; keep payload small. */
    const { orders, ...rest } = data
    return NextResponse.json({ ...rest, orderCount: orders.length })
  } catch (error) {
    console.error('[API Accounting] GET error:', error.message)
    return NextResponse.json({ error: 'فشل حساب الأرباح.' }, { status: 500 })
  }
}
