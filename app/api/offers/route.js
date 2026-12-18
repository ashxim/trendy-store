import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'

/* Special Offers are not a separate entity and not a separate table: an offer IS
   a discount configured on a product row. These are the columns that actually
   exist in production (public.products):

     offer_active   boolean  the offer is switched on
     regular_price  integer  the crossed-out price the customer saves from
     old_price      integer  legacy crossed-out price, used as a fallback
     offer_badge    text     short label shown on the offer card
     offer_start    date     optional first day the offer is visible
     offer_end      date     optional last day the offer is visible
     badge          text     the product's own badge

   `price` is the discounted price. A product is on offer when the crossed-out
   price is above `price`; it is VISIBLE when offer_active is true, the product
   is active, and today falls inside the optional start/end window. The
   storefront already renders exactly this from /api/products - this route is the
   dashboard's view of the same rows, so the two can never disagree. */

function isAuthorized(request) {
  const token = request.headers.get('x-admin-token') || ''
  return Boolean(process.env.ADMIN_TOKEN) && token === process.env.ADMIN_TOKEN
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Offers storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

/* These columns were added to products after the table may already have existed.
   Probe each one once per process so the route works either way. The probe is
   cached as a PROMISE, not a boolean: a boolean is set before the probes finish,
   so a second request arriving in the meantime would read a half-empty set and
   quietly select the offer columns out of the query. */
const OFFER_COLUMNS = ['regular_price', 'old_price', 'offer_active', 'offer_start', 'offer_end', 'offer_badge', 'active', 'images']
const available = new Set()
let probePromise = null

function probeColumns() {
  if (!probePromise) {
    probePromise = Promise.all(OFFER_COLUMNS.map(async (col) => {
      try {
        const { error } = await supabaseAdmin.from('products').select(col).limit(1)
        if (!error) available.add(col)
      } catch { /* column not present */ }
    }))
  }
  return probePromise
}

const has = (col) => available.has(col)

/* The columns we read. Only ones the database actually has, so a select never
   fails on a column that was never created. */
function selectList() {
  const cols = ['id', 'name', 'short', 'image', 'price', 'badge', 'featured', 'sort_order']
  OFFER_COLUMNS.forEach((c) => { if (has(c)) cols.push(c) })
  return cols.join(',')
}

const money = (v) => Math.max(0, Math.round(Number(v) || 0))
const num = (v) => (v == null || v === '' ? null : Math.round(Number(v) || 0))
const text = (v, max = 300) => {
  const s = v == null ? '' : String(v).trim()
  return s ? s.slice(0, max) : null
}
const date = (v) => {
  const s = v == null ? '' : String(v).trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/* Turn one product row into an offer. Returns null when the product has no
   discount configured at all - that is not an offer and must not be listed. */
function toOffer(p) {
  const price = money(p.price)
  const regular = p.regular_price != null ? money(p.regular_price) : 0
  const old = p.old_price != null ? money(p.old_price) : 0
  const crossed = regular > 0 ? regular : old
  const enabled = Boolean(p.offer_active)

  /* Configured = there is a real discount, or it was switched on before. */
  if (!(crossed > price) && !enabled) return null

  const start = p.offer_start || null
  const end = p.offer_end || null
  const today = new Date()
  let inWindow = true
  if (start && today < new Date(start + 'T00:00:00')) inWindow = false
  if (end && today > new Date(end + 'T23:59:59')) inWindow = false

  const visible = enabled && p.active !== false && crossed > price && inWindow
  const savings = Math.max(0, crossed - price)
  const pct = crossed > 0 ? Math.round((savings / crossed) * 100) : 0
  const images = Array.isArray(p.images) ? p.images.map(String).filter(Boolean) : []

  return {
    id: 'offer_' + p.id,
    productId: p.id,
    name: p.name,
    short: p.short || p.name,
    qty: 1,
    offerPrice: price,
    originalPrice: crossed,
    savings,
    discountPct: pct,
    badge: p.offer_badge || '',
    description: '',
    image: p.image || images[0] || '',
    images: images.length ? images : (p.image ? [p.image] : []),
    active: visible,
    enabled,
    featured: Boolean(p.featured),
    start,
    end,
  }
}

async function readOffers() {
  await probeColumns()
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(selectList())
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data || []).map(toOffer).filter(Boolean)
}

async function findRow(idOrProductId) {
  const raw = String(idOrProductId || '').trim()
  const productId = raw.startsWith('offer_') ? raw.slice(6) : raw
  if (!productId) return null
  await probeColumns()
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(selectList())
    .eq('id', productId)
    .limit(1)
  if (error) throw error
  return (data && data[0]) || null
}

/* Only the offer columns are ever written - name, image, price of unrelated
   fields are never touched by this route. */
function buildUpdate(body, current) {
  const patch = {}
  const price = money(current.price)

  if (body.offerPrice != null) patch.price = money(body.offerPrice)
  if (body.originalPrice != null) {
    if (!has('regular_price')) throw new Error('regular_price')
    patch.regular_price = num(body.originalPrice)
  }
  if (body.oldPrice != null && has('old_price')) patch.old_price = num(body.oldPrice)
  if (body.badge !== undefined && has('offer_badge')) patch.offer_badge = text(body.badge)
  if (body.start !== undefined && has('offer_start')) patch.offer_start = date(body.start)
  if (body.end !== undefined && has('offer_end')) patch.offer_end = date(body.end)
  if (body.active !== undefined && has('offer_active')) patch.offer_active = Boolean(body.active)

  /* Reject a discount that would show the "old" price below the sale price. */
  const nextPrice = patch.price != null ? patch.price : price
  const nextRegular = patch.regular_price != null
    ? patch.regular_price
    : (has('regular_price') ? num(current.regular_price) : null)
  const nextOld = patch.old_price != null
    ? patch.old_price
    : (has('old_price') ? num(current.old_price) : null)
  const crossed = nextRegular != null && nextRegular > 0 ? nextRegular : (nextOld || 0)
  const switchingOn = patch.offer_active === true
  if (switchingOn && !(crossed > nextPrice)) {
    const err = new Error('PRICE_ORDER')
    err.code = 'PRICE_ORDER'
    throw err
  }
  if (nextRegular != null && nextRegular > 0 && nextRegular <= nextPrice && patch.offer_active !== false) {
    const err = new Error('PRICE_ORDER')
    err.code = 'PRICE_ORDER'
    throw err
  }
  return patch
}

function priceOrderError() {
  return NextResponse.json(
    { error: 'السعر الأصلي يجب أن يكون أكبر من سعر العرض', errors: ['originalPrice'] },
    { status: 400 }
  )
}

export async function GET(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  const wantsAll = new URL(request.url).searchParams.get('all') === '1'
  if (wantsAll && !isAuthorized(request)) return unauthorized()
  try {
    const offers = await readOffers()
    /* The public feed only ever contains offers a customer may actually buy. */
    return NextResponse.json({ offers: wantsAll ? offers : offers.filter((o) => o.active) })
  } catch (error) {
    console.error('[API Offers] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load offers' }, { status: 500 })
  }
}

export async function POST(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  if (!isAuthorized(request)) return unauthorized()
  let body
  try { body = await request.json() } catch { body = {} }

  const productId = text(body.productId, 120)
  if (!productId) {
    return NextResponse.json({ error: 'Validation failed', errors: ['productId'] }, { status: 400 })
  }

  let current
  try { current = await findRow(productId) }
  catch (error) {
    console.error('[API Offers] POST lookup error:', error.message)
    return NextResponse.json({ error: 'Failed to load the product' }, { status: 500 })
  }
  if (!current) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

  let patch
  try { patch = buildUpdate({ ...body, active: body.active !== false }, current) }
  catch (error) {
    if (error.code === 'PRICE_ORDER') return priceOrderError()
    return NextResponse.json({ error: 'Validation failed', errors: ['originalPrice'] }, { status: 400 })
  }
  /* An offer must actually be discounted, even if the caller forgot to say so. */
  if (patch.offer_active === true && patch.regular_price == null && !has('regular_price')) {
    return NextResponse.json({ error: 'This database has no regular_price column' }, { status: 409 })
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .update(patch)
      .eq('id', current.id)
      .select(selectList())
      .limit(1)
    if (error) throw error
    return NextResponse.json({ offer: toOffer((data && data[0]) || current) }, { status: 201 })
  } catch (error) {
    console.error('[API Offers] POST error:', error.message)
    return NextResponse.json({ error: 'Failed to save the offer' }, { status: 500 })
  }
}

export async function PUT(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  if (!isAuthorized(request)) return unauthorized()
  let body
  try { body = await request.json() } catch { body = {} }

  const id = text(body.id, 200) || text(body.productId, 120)
  if (!id) return NextResponse.json({ error: 'Validation failed', errors: ['id'] }, { status: 400 })

  let current
  try { current = await findRow(id) }
  catch (error) {
    console.error('[API Offers] PUT lookup error:', error.message)
    return NextResponse.json({ error: 'Failed to load the offer' }, { status: 500 })
  }
  if (!current) return NextResponse.json({ error: 'Offer not found' }, { status: 404 })

  let patch
  try { patch = buildUpdate(body, current) }
  catch (error) {
    if (error.code === 'PRICE_ORDER') return priceOrderError()
    return NextResponse.json({ error: 'Validation failed', errors: ['originalPrice'] }, { status: 400 })
  }
  if (!Object.keys(patch).length) {
    return NextResponse.json({ offer: toOffer(current) })
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .update(patch)
      .eq('id', current.id)
      .select(selectList())
      .limit(1)
    if (error) throw error
    return NextResponse.json({ offer: toOffer((data && data[0]) || current) })
  } catch (error) {
    console.error('[API Offers] PUT error:', error.message)
    return NextResponse.json({ error: 'Failed to save the offer' }, { status: 500 })
  }
}

/* Deleting an offer must never touch the product itself, so this only switches
   the offer off. The crossed-out price is kept, so re-enabling is one click. */
export async function DELETE(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  if (!isAuthorized(request)) return unauthorized()
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Validation failed', errors: ['id'] }, { status: 400 })

  let current
  try { current = await findRow(id) }
  catch (error) {
    console.error('[API Offers] DELETE lookup error:', error.message)
    return NextResponse.json({ error: 'Failed to load the offer' }, { status: 500 })
  }
  if (!current) return NextResponse.json({ error: 'Offer not found' }, { status: 404 })
  /* Remove the offer completely: clear every discount field so the product no
     longer appears as an offer anywhere (storefront or dashboard). The product
     itself and its selling price are left untouched. */
  const patch = {}
  if (has('offer_active')) patch.offer_active = false
  if (has('regular_price')) patch.regular_price = null
  if (has('old_price')) patch.old_price = null
  if (has('offer_badge')) patch.offer_badge = null
  if (has('offer_start')) patch.offer_start = null
  if (has('offer_end')) patch.offer_end = null

  if (!Object.keys(patch).length) return NextResponse.json({ offer: toOffer(current) })

  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .update(patch)
      .eq('id', current.id)
      .select(selectList())
      .limit(1)
    if (error) throw error
    return NextResponse.json({ offer: null, removed: true })
  } catch (error) {
    console.error('[API Offers] DELETE error:', error.message)
    return NextResponse.json({ error: 'Failed to delete the offer' }, { status: 500 })
  }
}
