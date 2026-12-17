import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'

function isAuthorized(request) {
  const token = request.headers.get('x-admin-token') || ''
  return Boolean(process.env.ADMIN_TOKEN) && token === process.env.ADMIN_TOKEN
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Orders storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

const STATUSES = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled']

export async function GET(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const { searchParams } = new URL(request.url)
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit'), 10) || 100))
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw new Error(error.message)
    return NextResponse.json({ orders: data || [] })
  } catch (error) {
    console.error('[API Orders] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 })
  }
}

export async function PATCH(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json()
    const id = String(body.id || '').trim()
    const status = String(body.status || '').trim()
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    if (!STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Invalid status', statuses: STATUSES }, { status: 400 })
    }
    const { data, error } = await supabaseAdmin
      .from('orders')
      .update({ status })
      .eq('id', id)
      .select('id, status')
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    return NextResponse.json({ order: data })
  } catch (error) {
    console.error('[API Orders] PATCH error:', error.message)
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 })
  }
}
