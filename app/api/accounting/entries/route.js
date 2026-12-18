import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { isAdminRequest } from '@/lib/adminAuth'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const clean = (v, max = 200) => {
  const s = v == null ? '' : String(v).trim()
  return s ? s.slice(0, max) : ''
}

/* Manual ad spend + other expenses. GET lists both; POST adds; DELETE removes. */
export async function GET(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const [adRes, expRes] = await Promise.all([
      supabaseAdmin.from('ad_spend').select('*').order('date', { ascending: false }).limit(500),
      supabaseAdmin.from('expenses').select('*').order('date', { ascending: false }).limit(500),
    ])
    if (adRes.error || expRes.error) {
      return NextResponse.json({ error: adRes.error?.message || expRes.error?.message || 'Apply the accounting migration first.' }, { status: 409 })
    }
    return NextResponse.json({ adSpend: adRes.data || [], expenses: expRes.data || [] })
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const body = await request.json().catch(() => ({}))
    const type = body.type === 'expense' ? 'expense' : 'ad'
    const date = clean(body.date, 10)
    const amount = Math.round(Number(body.amount))
    if (!DATE_RE.test(date)) return NextResponse.json({ error: 'التاريخ مطلوب (YYYY-MM-DD).' }, { status: 400 })
    if (!Number.isFinite(amount) || amount < 0) return NextResponse.json({ error: 'المبلغ غير صحيح.' }, { status: 400 })

    if (type === 'ad') {
      const row = {
        date,
        source: clean(body.source, 60) || 'meta',
        campaign: clean(body.campaign, 160) || null,
        amount,
        note: clean(body.note, 300) || null,
      }
      const { data, error } = await supabaseAdmin.from('ad_spend').insert([row]).select().single()
      if (error) throw new Error(error.message)
      return NextResponse.json({ entry: data, type }, { status: 201 })
    }
    const label = clean(body.label, 200)
    if (!label) return NextResponse.json({ error: 'اكتب بيان المصروف.' }, { status: 400 })
    const { data, error } = await supabaseAdmin.from('expenses').insert([{ date, label, amount }]).select().single()
    if (error) throw new Error(error.message)
    return NextResponse.json({ entry: data, type }, { status: 201 })
  } catch (error) {
    console.error('[API Accounting Entries] POST error:', error.message)
    return NextResponse.json({ error: 'فشل حفظ القيد. تأكد من تطبيق ملف SQL الخاص بالمحاسبة.' }, { status: 500 })
  }
}

export async function DELETE(request) {
  if (!isAdminRequest(request)) return unauthorized()
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'Not configured' }, { status: 503 })
  try {
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') === 'expense' ? 'expense' : 'ad'
    const id = Number(searchParams.get('id'))
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const table = type === 'ad' ? 'ad_spend' : 'expenses'
    const { error } = await supabaseAdmin.from(table).delete().eq('id', id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error('[API Accounting Entries] DELETE error:', error.message)
    return NextResponse.json({ error: 'فشل حذف القيد.' }, { status: 500 })
  }
}
