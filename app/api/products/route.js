import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { slugify } from '@/lib/format'

function isAuthorized(request) {
  const token = request.headers.get('x-admin-token') || ''
  return Boolean(process.env.ADMIN_TOKEN) && token === process.env.ADMIN_TOKEN
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Products storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

/* Optional columns were added to schema.sql after the table may already exist.
   Detect each once per process (as a shared promise) so the API works with or
   without them. */
const OPTIONAL_COLUMNS = [
  'images', 'regular_price', 'offer_active', 'offer_start', 'offer_end', 'offer_badge', 'active',
  'slug', 'category_id', 'short_description', 'show_new', 'show_best_seller', 'stock',
  'meta_title', 'meta_description', 'cost_price', 'sell_by_unit', 'unit_price',
]
const available = new Set()
let probePromise = null

function detectColumns() {
  if (!probePromise) {
    probePromise = Promise.all(OPTIONAL_COLUMNS.map(async (col) => {
      try {
        const { error } = await supabaseAdmin.from('products').select(col).limit(1)
        if (!error) available.add(col)
      } catch { /* not available */ }
    }))
  }
  return probePromise
}

const has = (col) => available.has(col)

function cleanText(value, max = 500) {
  const s = value == null ? '' : String(value).trim()
  return s ? s.slice(0, max) : ''
}

function deriveId(body) {
  const raw = cleanText(body.id, 120).toLowerCase()
  if (raw) return raw
  const base = slugify(body.slug || body.name) || 'product'
  return `${base}-${Date.now().toString(36).slice(-4)}`
}

async function uniqueSlug(desired, excludeId = null) {
  const base = slugify(desired) || 'product'
  let slug = base
  for (let i = 2; i < 500; i++) {
    let query = supabaseAdmin.from('products').select('id').eq('slug', slug).limit(1)
    if (excludeId) query = query.neq('id', excludeId)
    const { data, error } = await query
    if (error) return slug
    if (!data || !data.length) return slug
    slug = `${base}-${i}`
  }
  return `${base}-${Date.now().toString(36)}`
}

function toDb(p) {
  const id = deriveId(p)
  const row = {
    id,
    name: cleanText(p.name, 200),
    short: cleanText(p.short, 200) || null,
    tagline: cleanText(p.tagline, 200) || null,
    price: Math.max(0, Number(p.price) || 0),
    old_price: p.oldPrice != null && p.oldPrice !== '' ? Math.max(0, Number(p.oldPrice) || 0) : null,
    image: cleanText(p.image, 1000) || null,
    badge: cleanText(p.badge, 80) || null,
    featured: Boolean(p.featured),
    rating: Number(p.rating) || 5,
    reviews: cleanText(p.reviews, 80) || null,
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    sort_order: Number(p.sortOrder) || 0,
  }
  if (has('images')) {
    const imgs = Array.isArray(p.images) ? p.images.map((s) => cleanText(s, 1000)).filter(Boolean) : []
    row.images = imgs
    if (!row.image && imgs.length) row.image = imgs[0]
  }
  if (has('regular_price') && p.regularPrice != null && p.regularPrice !== '') {
    row.regular_price = Math.max(0, Number(p.regularPrice) || 0)
  }
  if (has('offer_active')) row.offer_active = Boolean(p.offerActive)
  if (has('offer_start') && p.offerStart) row.offer_start = String(p.offerStart).slice(0, 10) || null
  if (has('offer_end') && p.offerEnd) row.offer_end = String(p.offerEnd).slice(0, 10) || null
  if (has('offer_badge') && p.offerBadge) row.offer_badge = cleanText(p.offerBadge, 100)
  if (has('active')) row.active = p.active !== false
  if (has('slug') && p.slug) row.slug = slugify(p.slug)
  if (has('category_id')) row.category_id = cleanText(p.categoryId, 120) || null
  if (has('short_description')) row.short_description = cleanText(p.shortDescription, 1000) || null
  if (has('show_new')) row.show_new = p.showNew !== false
  if (has('show_best_seller')) row.show_best_seller = Boolean(p.showBestSeller)
  if (has('stock')) {
    row.stock = p.stock === '' || p.stock == null ? null : Math.max(0, parseInt(p.stock, 10) || 0)
  }
  if (has('meta_title')) row.meta_title = cleanText(p.metaTitle, 200) || null
  if (has('meta_description')) row.meta_description = cleanText(p.metaDescription, 500) || null
  if (has('cost_price')) row.cost_price = Math.max(0, Math.round(Number(p.costPrice) || 0))
  if (has('sell_by_unit')) row.sell_by_unit = Boolean(p.sellByUnit)
  if (has('unit_price')) row.unit_price = p.unitPrice == null || p.unitPrice === '' ? null : Math.max(0, Math.round(Number(p.unitPrice) || 0))
  return row
}

function fromDb(p) {
  const images = Array.isArray(p.images) ? p.images.map(String).filter(Boolean) : []
  return {
    id: p.id,
    slug: p.slug || p.id,
    name: p.name,
    short: p.short || undefined,
    shortDescription: p.short_description || '',
    tagline: p.tagline || '',
    price: Number(p.price) || 0,
    costPrice: p.cost_price != null ? Number(p.cost_price) : 0,
    sellByUnit: Boolean(p.sell_by_unit),
    unitPrice: p.unit_price != null ? Number(p.unit_price) : null,
    regularPrice: p.regular_price != null ? Number(p.regular_price) : undefined,
    oldPrice: p.old_price != null ? Number(p.old_price) : undefined,
    image: p.image || images[0] || '',
    images: images.length ? images : (p.image ? [p.image] : []),
    badge: p.badge || '',
    featured: Boolean(p.featured),
    offerActive: Boolean(p.offer_active),
    offerStart: p.offer_start || undefined,
    offerEnd: p.offer_end || undefined,
    offerBadge: p.offer_badge || '',
    active: p.active !== false,
    slug: p.slug || p.id,
    categoryId: p.category_id || '',
    showNew: p.show_new !== false,
    showBestSeller: Boolean(p.show_best_seller) || Boolean(p.featured),
    stock: p.stock == null ? null : Number(p.stock),
    rating: Number(p.rating) || 5,
    reviews: p.reviews || '',
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    sortOrder: Number(p.sort_order) || 0,
  }
}

function validate(p, requireId = false) {
  const errors = []
  if (!p.name || !String(p.name).trim()) errors.push('name')
  if (!(Number(p.price) >= 0) || p.price === '' || p.price == null) errors.push('price')
  if (p.id && !/^[a-z0-9-]+$/.test(String(p.id))) errors.push('id')
  if (requireId && !p.id) errors.push('id')
  return errors
}

export async function GET(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    await detectColumns()
    const { searchParams } = new URL(request.url)
    const isAdmin = isAuthorized(request)
    /* Public callers only see active products. The dashboard sends the admin
       token and also gets inactive products. */
    const onlyActive = searchParams.get('active') === '1' || !isAdmin
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .order('featured', { ascending: false })
      .order('sort_order', { ascending: true })
    if (error) throw new Error(error.message)
    let list = (data || []).map(fromDb)
    if (onlyActive) list = list.filter((p) => p.active)
    /* Buying cost is private to the dashboard. */
    if (!isAdmin) list = list.map(({ costPrice, ...rest }) => rest)
    return NextResponse.json({ products: list })
  } catch (error) {
    console.error('[API Products] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load products' }, { status: 500 })
  }
}

export async function POST(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    await detectColumns()
    const body = await request.json()
    const id = deriveId(body)
    const errors = validate({ ...body, id })
    if (errors.length) {
      return NextResponse.json({ error: 'Validation failed', errors }, { status: 400 })
    }

    const { data: existing } = await supabaseAdmin.from('products').select('id').eq('id', id).limit(1)
    if (existing && existing.length) {
      return NextResponse.json({ error: 'A product with this id already exists', errors: ['id'] }, { status: 409 })
    }

    const row = toDb({ ...body, id })
    if (has('slug')) {
      const desired = body.slug ? slugify(body.slug) : (slugify(body.name) || id)
      row.slug = await uniqueSlug(desired)
    }
    const { data, error } = await supabaseAdmin.from('products').insert([row]).select()
    if (error) throw new Error(error.message)
    return NextResponse.json({ product: fromDb(data[0]) }, { status: 201 })
  } catch (error) {
    console.error('[API Products] POST error:', error.message)
    return NextResponse.json({ error: 'Failed to add product' }, { status: 500 })
  }
}

export async function PUT(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    await detectColumns()
    const body = await request.json()
    if (!body.id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }
    const errors = validate(body, true)
    if (errors.length) {
      return NextResponse.json({ error: 'Validation failed', errors }, { status: 400 })
    }
    const row = toDb(body)
    if (has('slug')) {
      const desired = body.slug ? slugify(body.slug) : (slugify(body.name) || String(body.id))
      row.slug = await uniqueSlug(desired, String(body.id))
    }
    const { data, error } = await supabaseAdmin.from('products').update(row).eq('id', body.id).select()
    if (error) throw new Error(error.message)
    if (!data || !data.length) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }
    return NextResponse.json({ product: fromDb(data[0]) })
  } catch (error) {
    console.error('[API Products] PUT error:', error.message)
    return NextResponse.json({ error: 'Failed to update product' }, { status: 500 })
  }
}

export async function DELETE(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }
    const { error } = await supabaseAdmin.from('products').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API Products] DELETE error:', error.message)
    return NextResponse.json({ error: 'Failed to delete product' }, { status: 500 })
  }
}
